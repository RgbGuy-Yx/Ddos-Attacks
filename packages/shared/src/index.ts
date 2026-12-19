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
