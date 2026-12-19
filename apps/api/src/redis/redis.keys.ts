import type { Layer, Range } from "@ddos/shared";

export type PolledRange = Exclude<Range, "1h">;
export type Combination = { layer: Layer; range: PolledRange };
export type SnapshotSlot = "latest" | "previous" | "hash";

export const COMBINATIONS: readonly Combination[] = [
  { layer: "l3", range: "1d" },
  { layer: "l3", range: "7d" },
  { layer: "l7", range: "1d" },
  { layer: "l7", range: "7d" },
];

export const combinationId = ({ layer, range }: Combination): string => `${layer}:${range}`;

export const snapshotKey = (combination: Combination, slot: SnapshotSlot): string =>
  `snapshot:${combinationId(combination)}:${slot}`;

export const POLLER_STATUS_KEY = "poller:status";
export const POLLER_LOCK_KEY = "poller:lock";
/** Held for most of an interval so that only one instance polls per interval. */
export const POLLER_COOLDOWN_KEY = "poller:cooldown";
export const SNAPSHOT_UPDATED_CHANNEL = "snapshot.updated";
