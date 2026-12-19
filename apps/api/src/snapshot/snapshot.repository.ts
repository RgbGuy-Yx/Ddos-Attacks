import { Inject, Injectable } from "@nestjs/common";
import type { Snapshot } from "@ddos/shared";
import type { Redis } from "ioredis";
import { REDIS } from "../redis/redis.module";
import {
  COMBINATIONS,
  SNAPSHOT_UPDATED_CHANNEL,
  snapshotKey,
  type Combination,
} from "../redis/redis.keys";

@Injectable()
export class SnapshotRepository {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async getLatest(combination: Combination): Promise<Snapshot | null> {
    const json = await this.redis.get(snapshotKey(combination, "latest"));
    return json ? (JSON.parse(json) as Snapshot) : null;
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
    return true;
  }
}
