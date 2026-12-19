import { isStale } from "./stale";

describe("isStale", () => {
  const fetchedAt = "2026-01-01T00:00:00.000Z";
  const at = (ms: number) => Date.parse(fetchedAt) + ms;

  it("turns stale only after the threshold", () => {
    expect(isStale(fetchedAt, 1000, at(1000))).toBe(false);
    expect(isStale(fetchedAt, 1000, at(1001))).toBe(true);
  });

  it("treats an unreadable timestamp as stale", () => {
    expect(isStale("nonsense", 1000)).toBe(true);
  });
});
