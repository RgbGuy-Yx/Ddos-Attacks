import { snapshotHash } from "./hash";

const place = (code: string, share: number) => ({
  code,
  name: code,
  share,
  latLng: [0, 0] as [number, number],
});

const content = (origins: ReturnType<typeof place>[]) => ({
  pairs: [],
  topOrigins: origins,
  topTargets: [],
});

describe("snapshotHash", () => {
  it("ignores row order", () => {
    expect(snapshotHash(content([place("US", 1), place("DE", 2)]))).toBe(
      snapshotHash(content([place("DE", 2), place("US", 1)])),
    );
  });

  it("changes when a share changes", () => {
    expect(snapshotHash(content([place("US", 1)]))).not.toBe(
      snapshotHash(content([place("US", 2)])),
    );
  });
});
