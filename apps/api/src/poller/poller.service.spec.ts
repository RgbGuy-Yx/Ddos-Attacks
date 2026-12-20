import { Logger } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { SchedulerRegistry } from "@nestjs/schedule";
import type { Redis } from "ioredis";
import RedisMock from "ioredis-mock";
import type { Env } from "../config/env";
import { GeoService } from "../geo/geo.service";
import type { RadarClient } from "../radar/radar.client";
import { RadarError } from "../radar/radar.errors";
import {
  COMBINATIONS,
  POLLER_LOCK_KEY,
  SNAPSHOT_UPDATED_CHANNEL,
  snapshotKey,
} from "../redis/redis.keys";
import { SnapshotRepository } from "../snapshot/snapshot.repository";
import { PollerService } from "./poller.service";

const response = (value: string) => ({
  success: true,
  result: {
    top_0: [{ originCountryAlpha2: "US", targetCountryAlpha2: "DE", value }],
  },
});

const l3 = COMBINATIONS[0]!;
const flush = () => new Promise((resolve) => setImmediate(resolve));

describe("PollerService", () => {
  const redis: Redis = new RedisMock();
  const subscriber: Redis = new RedisMock();
  const messages: string[] = [];
  const fetch = jest.fn<Promise<unknown>, [string]>();
  const config = { get: () => 600_000 } as unknown as ConfigService<Env, true>;
  const poller = new PollerService(
    redis,
    new SnapshotRepository(redis),
    { fetch } as unknown as RadarClient,
    new GeoService(),
    config,
    new SchedulerRegistry(),
  );

  const poll = async () => {
    await poller.tick("admin");
    await flush();
  };
  const read = async (slot: "latest" | "previous") =>
    JSON.parse((await redis.get(snapshotKey(l3, slot))) ?? "null");

  beforeAll(async () => {
    jest.spyOn(Logger.prototype, "log").mockImplementation();
    jest.spyOn(Logger.prototype, "warn").mockImplementation();
    jest.spyOn(Logger.prototype, "error").mockImplementation();
    await subscriber.subscribe(SNAPSHOT_UPDATED_CHANNEL);
    subscriber.on("message", (_channel: string, message: string) => messages.push(message));
  });

  beforeEach(async () => {
    await redis.flushall();
    messages.length = 0;
    fetch.mockReset().mockResolvedValue(response("10"));
  });

  it("writes latest on the first run, then rotates and publishes on change", async () => {
    await poll();
    expect((await read("latest")).pairs[0].share).toBe(10);
    expect(await read("previous")).toBeNull();
    expect(messages).toHaveLength(COMBINATIONS.length);

    messages.length = 0;
    fetch.mockResolvedValue(response("20"));
    await poll();
    expect((await read("latest")).pairs[0].share).toBe(20);
    expect((await read("previous")).pairs[0].share).toBe(10);
    expect(messages).toHaveLength(COMBINATIONS.length);
    expect(JSON.parse(messages[0]!)).toHaveProperty("fetchedAt");
  });

  it("only refreshes fetchedAt and does not publish when data is unchanged", async () => {
    await poll();
    const first = await read("latest");
    messages.length = 0;
    await new Promise((resolve) => setTimeout(resolve, 5));
    await poll();

    const second = await read("latest");
    expect(second.fetchedAt > first.fetchedAt).toBe(true);
    expect(await read("previous")).toBeNull();
    expect(messages).toHaveLength(0);
  });

  it("keeps existing snapshots and counts failures when Radar throws", async () => {
    await poll();
    const before = await redis.get(snapshotKey(l3, "latest"));
    fetch.mockRejectedValue(new RadarError("auth", "denied", 401));

    await poll();
    await poll();

    expect(await redis.get(snapshotKey(l3, "latest"))).toBe(before);
    expect(await poller.getStatus()).toMatchObject({
      consecutiveFailures: 2,
      lastError: expect.stringContaining("invalid or missing Radar permission"),
    });
    expect(await redis.get(POLLER_LOCK_KEY)).toBeNull();
  });

  it("lets one failing combination leave the others intact", async () => {
    fetch.mockRejectedValueOnce(new RadarError("auth", "denied", 401));
    await poll();
    const stored = await Promise.all(
      COMBINATIONS.map((c) => redis.exists(snapshotKey(c, "latest"))),
    );
    expect(stored.filter(Boolean)).toHaveLength(COMBINATIONS.length - 1);
  });

  it("stores vectors and trend, and keeps them if a later request fails", async () => {
    const summary = { success: true, result: { summary_0: { "UDP Flood": "60.5" } } };
    const series = {
      success: true,
      result: { serie_0: { timestamps: ["2026-01-01T00:00:00Z"], values: ["0.5"] } },
    };
    fetch.mockImplementation((endpoint: string) => {
      if (endpoint.endsWith("Vectors")) return Promise.resolve(summary);
      if (endpoint.endsWith("Trend")) return Promise.resolve(series);
      return Promise.resolve(response("10"));
    });
    await poll();
    const expected = {
      vectors: { "UDP Flood": 60.5 },
      trend: [{ ts: "2026-01-01T00:00:00Z", value: 0.5 }],
    };
    expect(await read("latest")).toMatchObject(expected);

    // The generic response has the wrong shape for the extras.
    fetch.mockReset().mockResolvedValue(response("20"));
    await poll();
    const latest = await read("latest");
    expect(latest.pairs[0].share).toBe(20);
    expect(latest).toMatchObject(expected);
    expect((await poller.getStatus()).consecutiveFailures).toBe(0);
  });

  it("polls once per interval across instances", async () => {
    await poller.tick("schedule");
    const calls = fetch.mock.calls.length;
    await poller.tick("schedule");
    expect(fetch.mock.calls.length).toBe(calls);
  });

  it("skips while another instance holds the lock", async () => {
    await redis.set(POLLER_LOCK_KEY, "other");
    await poll();
    expect(fetch).not.toHaveBeenCalled();
  });
});
