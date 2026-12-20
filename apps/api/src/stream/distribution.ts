import type { LatLng, Layer, Snapshot } from "@ddos/shared";

export type WeightedPair = {
  from: string;
  to: string;
  fromLatLng: LatLng;
  toLatLng: LatLng;
  intensity: number;
  /** Percent of attacks, as shown to the user. */
  share: number;
  /** Probability of being picked. The weights of a distribution add up to 1. */
  weight: number;
};

export type Distribution = readonly WeightedPair[];

type Candidate = Omit<WeightedPair, "intensity" | "weight"> & { share: number };

/** L7 falls back to origins x targets when Radar gives no pairs. */
function candidates(snapshot: Snapshot, layer: Layer): Candidate[] {
  if (snapshot.pairs.length > 0 || layer !== "l7") return snapshot.pairs;
  return snapshot.topOrigins.flatMap((origin) =>
    snapshot.topTargets
      .filter((target) => target.code !== origin.code)
      .map((target) => ({
        from: origin.code,
        to: target.code,
        fromLatLng: origin.latLng,
        toLatLng: target.latLng,
        share: origin.share * target.share,
      })),
  );
}

export function toDistribution(snapshot: Snapshot, layer: Layer): Distribution {
  const rows = candidates(snapshot, layer).filter((row) => row.share > 0);
  const total = rows.reduce((sum, row) => sum + row.share, 0);
  const max = Math.max(...rows.map((row) => row.share));
  // Built L7 pairs have products of shares, so only their relative size means anything.
  const scale = snapshot.pairs.length > 0 ? 1 : 100 / total;
  return rows.map(({ from, to, fromLatLng, toLatLng, share }) => ({
    from,
    to,
    fromLatLng,
    toLatLng,
    intensity: 0.2 + 0.8 * (share / max),
    share: share * scale,
    weight: share / total,
  }));
}
