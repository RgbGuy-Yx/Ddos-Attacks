import { parseRetryAfter } from "../radar/radar.client";
import { RadarError } from "../radar/radar.errors";
import { withRetry } from "./retry";

const options = () => ({
  deadline: 100_000,
  now: () => 0,
  random: () => 0,
  sleep: jest.fn().mockResolvedValue(undefined),
});

describe("withRetry", () => {
  it("backs off exponentially on 5xx and gives up after three attempts", async () => {
    const opts = options();
    const run = jest.fn().mockRejectedValue(new RadarError("http", "bad gateway", 502));
    await expect(withRetry(run, opts)).rejects.toThrow("bad gateway");
    expect(run).toHaveBeenCalledTimes(3);
    expect(opts.sleep.mock.calls.map(([ms]) => ms)).toEqual([1000, 2000]);
  });

  it("returns the value once a network error clears", async () => {
    const run = jest
      .fn()
      .mockRejectedValueOnce(new RadarError("network", "offline"))
      .mockResolvedValue("ok");
    await expect(withRetry(run, options())).resolves.toBe("ok");
  });

  it("waits for Retry-After on 429", async () => {
    const opts = options();
    const run = jest
      .fn()
      .mockRejectedValueOnce(new RadarError("rate_limit", "slow down", 429, 30_000))
      .mockResolvedValue("ok");
    await withRetry(run, opts);
    expect(opts.sleep).toHaveBeenCalledWith(30_000, undefined);
  });

  it("does not retry when Retry-After ends after the run window", async () => {
    const run = jest
      .fn()
      .mockRejectedValue(new RadarError("rate_limit", "slow down", 429, 200_000));
    await expect(withRetry(run, options())).rejects.toThrow("slow down");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it.each([401, 403])("does not retry HTTP %i", async (status) => {
    const run = jest.fn().mockRejectedValue(new RadarError("auth", "denied", status));
    await expect(withRetry(run, options())).rejects.toThrow("denied");
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe("parseRetryAfter", () => {
  it("reads seconds and HTTP dates", () => {
    expect(parseRetryAfter("5")).toBe(5000);
    expect(parseRetryAfter("Thu, 01 Jan 1970 00:00:10 GMT", 4000)).toBe(6000);
    expect(parseRetryAfter(null)).toBeUndefined();
  });
});
