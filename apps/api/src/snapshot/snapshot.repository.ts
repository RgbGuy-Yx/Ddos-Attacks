import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from "@nestjs/common";
import type { Snapshot } from "@ddos/shared";
import type { Redis } from "ioredis";
import { Subject } from "rxjs";
import { REDIS } from "../redis/redis.module";
import {
  COMBINATIONS,
  combinationId,
  SNAPSHOT_UPDATED_CHANNEL,
  snapshotKey,
  type Combination,
} from "../redis/redis.keys";

/**
 * Reads are served from memory, so Redis usage does not grow with viewers. Redis is read at
 * startup, after a reconnect and when `snapshot.updated` arrives.
 */
@Injectable()
export class SnapshotRepository implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SnapshotRepository.name);
  private readonly cache = new Map<string, Snapshot>();
  private subscriber: Redis | undefined;
  /** Emits whenever a cached snapshot gets a new `fetchedAt`. */
  readonly updates$ = new Subject<Snapshot>();

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  onModuleInit(): void {
    // A subscribed connection cannot run other commands, so it needs its own.
    this.subscriber = this.redis.duplicate({
      maxRetriesPerRequest: null,
      commandTimeout: undefined,
    });
    // The main connection already logs state changes.
    this.subscriber.on("error", () => undefined);
    this.subscriber.on("message", (_channel: string, message: string) => {
      void this.reload(message);
    });
    this.subscriber.subscribe(SNAPSHOT_UPDATED_CHANNEL).catch((error: unknown) => {
      this.logger.error(`Could not subscribe: ${String(error)}`);
    });

    // Updates published while disconnected are lost, so reload after every connect.
    this.redis.on("ready", () => void this.load(COMBINATIONS));
    if (this.redis.status === "ready") void this.load(COMBINATIONS);
  }

  onModuleDestroy(): void {
    this.subscriber?.disconnect();
  }

  peek(combination: Combination): Snapshot | null {
    return this.cache.get(combinationId(combination)) ?? null;
  }

  async getLatest(combination: Combination): Promise<Snapshot | null> {
    return this.peek(combination);
  }

  async hasAllLatest(): Promise<boolean> {
    const keys = COMBINATIONS.map((c) => snapshotKey(c, "latest"));
    return (await this.redis.exists(...keys)) === keys.length;
  }

  /**
   * Stores a freshly polled snapshot. Unchanged data only refreshes `fetchedAt`; changed data
   * rotates latest into previous and publishes an update. Returns whether the data changed.
   */
  async save(combination: Combination, snapshot: Snapshot, hash: string): Promise<boolean> {
    const latestKey = snapshotKey(combination, "latest");
    const hashKey = snapshotKey(combination, "hash");
    const [latest, previousHash] = await this.redis.mget(latestKey, hashKey);

    if (latest && previousHash === hash) {
      const refreshed = { ...(JSON.parse(latest) as Snapshot), fetchedAt: snapshot.fetchedAt };
      await this.redis.set(latestKey, JSON.stringify(refreshed));
      this.remember(refreshed);
      return false;
    }

    const transaction = this.redis.multi();
    if (latest) transaction.set(snapshotKey(combination, "previous"), latest);
    const { layer, range, fetchedAt } = snapshot;
    const results = await transaction
      .set(latestKey, JSON.stringify(snapshot))
      .set(hashKey, hash)
      .publish(SNAPSHOT_UPDATED_CHANNEL, JSON.stringify({ layer, range, fetchedAt }))
      .exec();
    const failure = results?.find(([error]) => error)?.[0];
    if (!results || failure) throw failure ?? new Error("Redis transaction was aborted");
    this.remember(snapshot);
    return true;
  }

  private remember(snapshot: Snapshot): void {
    const id = combinationId(snapshot as Combination);
    const cached = this.cache.get(id);
    // Never go back in time, and stay quiet when there is nothing new.
    if (cached && cached.fetchedAt >= snapshot.fetchedAt) return;
    // Snapshots stored by an earlier version lack the newer fields.
    const complete = { ...snapshot, vectors: snapshot.vectors ?? {}, trend: snapshot.trend ?? [] };
    this.cache.set(id, complete);
    this.updates$.next(complete);
  }

  private async reload(message: string): Promise<void> {
    try {
      const { layer, range } = JSON.parse(message) as Combination;
      await this.load([{ layer, range }]);
    } catch {
      this.logger.warn("Ignored a malformed snapshot.updated message");
    }
  }

  private async load(combinations: readonly Combination[]): Promise<void> {
    try {
      const values = await this.redis.mget(...combinations.map((c) => snapshotKey(c, "latest")));
      for (const json of values) if (json) this.remember(JSON.parse(json) as Snapshot);
    } catch (error) {
      this.logger.error(`Could not load snapshots: ${String(error)}`);
    }
  }
}
