import { Controller, Get, Inject } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Redis } from "ioredis";
import type { Env } from "./config/env";
import { EMPTY_STATUS, PollerService, type PollerStatus } from "./poller/poller.service";
import { COMBINATIONS, combinationId } from "./redis/redis.keys";
import { REDIS } from "./redis/redis.module";
import { SnapshotRepository } from "./snapshot/snapshot.repository";
import { isStale } from "./snapshot/stale";

type Health = {
  ok: boolean;
  redis: "up" | "down";
  poller: PollerStatus;
  snapshots: Record<string, { fetchedAt: string | null; stale: boolean }>;
};

@Controller("health")
export class HealthController {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    private readonly poller: PollerService,
    private readonly repository: SnapshotRepository,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Get()
  async check(): Promise<Health> {
    const staleAfterMs = this.config.get("STALE_AFTER_MS", { infer: true });
    try {
      // The connection state, not a PING: health checks must not cost Redis commands.
      if (this.redis.status !== "ready") throw new Error("Redis is down");
      const snapshots = await Promise.all(
        COMBINATIONS.map(async (combination) => {
          const fetchedAt = (await this.repository.getLatest(combination))?.fetchedAt ?? null;
          const stale = !fetchedAt || isStale(fetchedAt, staleAfterMs);
          return [combinationId(combination), { fetchedAt, stale }] as const;
        }),
      );
      return {
        ok: true,
        redis: "up",
        poller: await this.poller.getStatus(),
        snapshots: Object.fromEntries(snapshots),
      };
    } catch {
      return { ok: false, redis: "down", poller: EMPTY_STATUS, snapshots: {} };
    }
  }
}
