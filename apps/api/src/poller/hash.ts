import { createHash } from "node:crypto";
import type { Snapshot } from "@ddos/shared";

type Content = Pick<Snapshot, "pairs" | "topOrigins" | "topTargets"> &
  Partial<Pick<Snapshot, "vectors" | "trend">>;

/** Hash of the attack data only, independent of row order and timestamps. */
export function snapshotHash({
  pairs,
  topOrigins,
  topTargets,
  vectors = {},
  trend = [],
}: Content): string {
  const content = [
    pairs.map((p) => `${p.from}>${p.to}=${p.share}`),
    topOrigins.map((l) => `${l.code}=${l.share}`),
    topTargets.map((l) => `${l.code}=${l.share}`),
    Object.entries(vectors).map(([name, share]) => `${name}=${share}`),
    trend.map((point) => `${point.ts}=${point.value}`),
  ].map((rows) => rows.sort());
  return createHash("sha256").update(JSON.stringify(content)).digest("hex");
}
