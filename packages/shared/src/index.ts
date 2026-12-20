export type Layer = "l3" | "l7";
export type Range = "1h" | "1d" | "7d";

export type LatLng = [number, number];

export type AttackPair = {
  from: string;
  to: string;
  share: number;
  fromLatLng: LatLng;
  toLatLng: LatLng;
};

export type LocationShare = {
  code: string;
  name: string;
  share: number;
  latLng: LatLng;
};

export type Snapshot = {
  layer: Layer;
  range: Range;
  fetchedAt: string;
  sourceUpdatedAt: string | null;
  pairs: AttackPair[];
  topOrigins: LocationShare[];
  topTargets: LocationShare[];
  stale: boolean;
};

export type AttackEvent = {
  id: string;
  layer: Layer;
  from: string;
  to: string;
  fromLatLng: LatLng;
  toLatLng: LatLng;
  /** Share relative to the strongest pair, from 0.2 to 1. */
  intensity: number;
  ts: number;
};

/** Payload of the `snapshot` stream message: the client should refetch this snapshot. */
export type SnapshotNotice = {
  layer: Layer;
  range: Range;
  fetchedAt: string;
};
