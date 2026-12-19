import { createHash } from "node:crypto";
import type { Snapshot } from "@ddos/shared";

type Content = Pick<Snapshot, "pairs" | "topOrigins" | "topTargets">;

/** Hash of the attack data only, independent of row order and timestamps. */
export function snapshotHash({ pairs, topOrigins, topTargets }: Content): string {
  const content = [
    pairs.map((p) => `${p.from}>${p.to}=${p.share}`),
    topOrigins.map((l) => `${l.code}=${l.share}`),
    topTargets.map((l) => `${l.code}=${l.share}`),
  ].map((rows) => rows.sort());
  return createHash("sha256").update(JSON.stringify(content)).digest("hex");
}
