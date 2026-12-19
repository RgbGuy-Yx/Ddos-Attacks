import type { Redis } from "ioredis";
import RedisMock from "ioredis-mock";
import { acquireLock, releaseLock } from "./lock";

describe("poller lock", () => {
  const redis: Redis = new RedisMock();
  beforeEach(() => redis.flushall());

  it("is held by one owner at a time", async () => {
    expect(await acquireLock(redis, "k", 1000)).not.toBeNull();
    expect(await acquireLock(redis, "k", 1000)).toBeNull();
  });

  it("is released only by its owner", async () => {
    const token = (await acquireLock(redis, "k", 1000))!;
    expect(await releaseLock(redis, "k", "someone-else")).toBe(false);
    expect(await redis.get("k")).toBe(token);
    expect(await releaseLock(redis, "k", token)).toBe(true);
    expect(await redis.get("k")).toBeNull();
  });
});
