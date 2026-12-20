import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { SchedulerRegistry } from "@nestjs/schedule";
import type { Redis } from "ioredis";
import type { Env } from "../config/env";
import { GeoService } from "../geo/geo.service";
import { RadarClient } from "../radar/radar.client";
import type { RadarEndpoint } from "../radar/radar.endpoints";
import { RadarError } from "../radar/radar.errors";
import {
  COMBINATIONS,
  combinationId,
  POLLER_COOLDOWN_KEY,
  POLLER_LOCK_KEY,
  POLLER_STATUS_KEY,
  type Combination,
} from "../redis/redis.keys";
import { REDIS } from "../redis/redis.module";
import { normalize, normalizeTrend, normalizeVectors } from "../snapshot/normalizer";
import { SnapshotRepository } from "../snapshot/snapshot.repository";
import { snapshotHash } from "./hash";
import { acquireLock, releaseLock } from "./lock";
import { withRetry } from "./retry";

export type Trigger = "startup" | "schedule" | "admin";

export type PollerStatus = {
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastErrorAt: string | null;
  lastError: string | null;
  consecutiveFailures: number;
  lastDurationMs: number | null;
};

export const EMPTY_STATUS: PollerStatus = {
  lastRunAt: null,
  lastSuccessAt: null,
  lastErrorAt: null,
  lastError: null,
  consecutiveFailures: 0,
  lastDurationMs: null,
};

export type StartResult =
  { started: true; done: Promise<void> } | { started: false; reason: "locked" | "cooldown" };

const INTERVAL_NAME = "radar-poll";
const MAX_RUN_MS = 240_000;
const LOCK_TTL_MS = MAX_RUN_MS + 30_000;
const CONCURRENCY = 2;
const AUTH_MESSAGE = "invalid or missing Radar permission on the token";

type Endpoints = Record<"pairs" | "origins" | "targets" | "vectors" | "trend", RadarEndpoint>;

const ENDPOINTS: Record<Combination["layer"], Endpoints> = {
  l3: {
    pairs: "l3Pairs",
    origins: "l3Origins",
    targets: "l3Targets",
    vectors: "l3Vectors",
    trend: "l3Trend",
  },
  l7: {
    pairs: "l7Pairs",
    origins: "l7Origins",
    targets: "l7Targets",
    vectors: "l7Vectors",
    trend: "l7Trend",
  },
};

@Injectable()
export class PollerService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PollerService.name);
  private readonly shutdown = new AbortController();
  private current: Promise<void> = Promise.resolve();
  private status: PollerStatus | undefined;

  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly repository: SnapshotRepository,
    private readonly radar: RadarClient,
    private readonly geo: GeoService,
    private readonly config: ConfigService<Env, true>,
    private readonly scheduler: SchedulerRegistry,
  ) {}

  onApplicationBootstrap(): void {
    const intervalMs = this.config.get("POLL_INTERVAL_MS", { infer: true });
    const timer = setInterval(() => void this.tick("schedule"), intervalMs);
    this.scheduler.addInterval(INTERVAL_NAME, timer);
    // Not awaited: the API should listen while the first poll is still running.
    void this.pollIfEmpty();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.scheduler.doesExist("interval", INTERVAL_NAME)) {
      this.scheduler.deleteInterval(INTERVAL_NAME);
    }
    this.shutdown.abort();
    await this.current;
  }

  async getStatus(): Promise<PollerStatus> {
    if (!this.status) {
      const json = await this.redis.get(POLLER_STATUS_KEY);
      this.status = json ? (JSON.parse(json) as PollerStatus) : EMPTY_STATUS;
    }
    return this.status;
  }

  /** Claims the run and returns without waiting for it to finish. */
  async start(trigger: Trigger): Promise<StartResult> {
    const token = await acquireLock(this.redis, POLLER_LOCK_KEY, LOCK_TTL_MS);
    if (!token) return { started: false, reason: "locked" };

    const cooldownMs = Math.floor(this.config.get("POLL_INTERVAL_MS", { infer: true }) * 0.9);
    // Only scheduled runs respect the cooldown; startup and admin runs restart it.
    const claimed =
      trigger === "schedule"
        ? await this.redis.set(POLLER_COOLDOWN_KEY, trigger, "PX", cooldownMs, "NX")
        : await this.redis.set(POLLER_COOLDOWN_KEY, trigger, "PX", cooldownMs);
    if (claimed !== "OK") {
      await releaseLock(this.redis, POLLER_LOCK_KEY, token);
      return { started: false, reason: "cooldown" };
    }

    this.current = this.run(trigger)
      .catch((error: unknown) => this.logger.error(`Poll run failed: ${describe(error)}`))
      .finally(async () => {
        await releaseLock(this.redis, POLLER_LOCK_KEY, token).catch(() => undefined);
      });
    return { started: true, done: this.current };
  }

  async tick(trigger: Trigger): Promise<void> {
    try {
      const result = await this.start(trigger);
      if (result.started) await result.done;
      else this.logger.log({ msg: "poll skipped", trigger, reason: result.reason });
    } catch (error) {
      this.logger.error(`Could not start a poll: ${describe(error)}`);
    }
  }

  private async pollIfEmpty(): Promise<void> {
    try {
      if (await this.repository.hasAllLatest()) return;
    } catch (error) {
      this.logger.error(`Could not check for snapshots: ${describe(error)}`);
      return;
    }
    await this.tick("startup");
  }

  private async run(trigger: Trigger): Promise<void> {
    const startedAt = Date.now();
    const intervalMs = this.config.get("POLL_INTERVAL_MS", { infer: true });
    const deadline = startedAt + Math.min(MAX_RUN_MS, intervalMs);

    const queue = [...COMBINATIONS];
    const errors: string[] = [];
    const worker = async (): Promise<void> => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        const [result] = await Promise.allSettled([this.poll(next, deadline)]);
        if (result.status === "rejected") {
          errors.push(`${combinationId(next)}: ${describe(result.reason)}`);
        }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));

    const previous = await this.getStatus();
    const now = new Date().toISOString();
    const failed = errors.length > 0;
    const status: PollerStatus = {
      lastRunAt: new Date(startedAt).toISOString(),
      lastSuccessAt: failed ? previous.lastSuccessAt : now,
      lastErrorAt: failed ? now : previous.lastErrorAt,
      lastError: failed ? errors.join("; ") : previous.lastError,
      consecutiveFailures: failed ? previous.consecutiveFailures + 1 : 0,
      lastDurationMs: Date.now() - startedAt,
    };
    this.status = status;
    await this.redis.set(POLLER_STATUS_KEY, JSON.stringify(status));
    this.logger.log({ msg: "poll run finished", trigger, failed: errors.length });
  }

  private async poll(combination: Combination, deadline: number): Promise<void> {
    const { layer, range } = combination;
    const id = combinationId(combination);
    const startedAt = Date.now();
    let attempts = 0;
    const request = (endpoint: RadarEndpoint) =>
      withRetry(
        () => {
          attempts++;
          return this.radar.fetch(endpoint, range);
        },
        { deadline, signal: this.shutdown.signal },
      );
    const context = () => ({ combination: id, durationMs: Date.now() - startedAt, attempts });

    try {
      const endpoints = ENDPOINTS[layer];
      // Sequential, so that at most CONCURRENCY requests are in flight.
      const raw = {
        pairs: await request(endpoints.pairs),
        origins: await request(endpoints.origins),
        targets: await request(endpoints.targets),
      };
      const { incompletePairs, ...core } = normalize(raw, this.geo);
      // Extras for the panel: a failure keeps the last values and does not fail the poll.
      const previous = this.repository.peek(combination);
      const extra = async <T>(
        endpoint: RadarEndpoint,
        parse: (body: unknown) => T,
        fallback: T,
      ): Promise<T> => {
        try {
          return parse(await request(endpoint));
        } catch (error) {
          this.logger.warn({ msg: "extra data failed", endpoint, error: describe(error) });
          return fallback;
        }
      };
      const data = {
        ...core,
        vectors: await extra(endpoints.vectors, normalizeVectors, previous?.vectors ?? {}),
        trend: await extra(endpoints.trend, normalizeTrend, previous?.trend ?? []),
      };
      if (incompletePairs > 0) {
        this.logger.warn({ msg: "pair rows lack a country", combination: id, incompletePairs });
      }
      const fetchedAt = new Date().toISOString();
      const snapshot = { layer, range, fetchedAt, ...data, stale: false };
      const changed = await this.repository.save(combination, snapshot, snapshotHash(data));
      this.logger.log({ msg: "poll", ...context(), changed });
    } catch (error) {
      const auth = error instanceof RadarError && error.kind === "auth";
      this.logger.error({
        msg: auth ? AUTH_MESSAGE : "poll failed",
        ...context(),
        error: describe(error),
      });
      throw auth ? new Error(AUTH_MESSAGE) : error;
    }
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
