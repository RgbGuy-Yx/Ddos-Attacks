/** Colors per attack vector (L3) or mitigation product (L7), shared by the arcs and the legend. */

// Muted, so the arcs read as data and not decoration.
const PALETTE = ["#7fb4d4", "#8fc4a3", "#d98f8f", "#a9b4c4", "#c4a574", "#6f95c0"];
/** Used for vectors outside the top few, and whenever no vector data is available. */
export const FALLBACK_COLOR = "#d9625a";

export type VectorEntry = { name: string; share: number; color: string };

/** Turns codes such as BOT_MANAGEMENT into readable labels. */
export const readable = (name: string) =>
  name.includes("_") || name === name.toUpperCase()
    ? name
        .split("_")
        .map((w) => (w.length <= 4 ? w : w[0] + w.slice(1).toLowerCase()))
        .join(" ")
    : name;

/** The largest vectors, each with its own color; the rest share the fallback color. */
export function vectorEntries(vectors: Record<string, number>): VectorEntry[] {
  const all = Object.entries(vectors).filter(([, share]) => share > 0);
  const named = all
    .filter(([name]) => name.toLowerCase() !== "other")
    .sort((a, b) => b[1] - a[1]);
  const top: VectorEntry[] = named.slice(0, PALETTE.length).map(([name, share], i) => ({
    name,
    share,
    color: PALETTE[i]!,
  }));
  const rest = all
    .filter(([name]) => !top.some((entry) => entry.name === name))
    .reduce((sum, [, share]) => sum + share, 0);
  return rest > 0 ? [...top, { name: "Other", share: rest, color: FALLBACK_COLOR }] : top;
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 2 ** 32;
}

/**
 * The same id always gets the same vector, weighted by each vector's share, so the colors on
 * the globe follow the distribution in the panel.
 */
export function colorFor(id: string, entries: VectorEntry[]): string {
  const total = entries.reduce((sum, entry) => sum + entry.share, 0);
  if (total <= 0) return FALLBACK_COLOR;
  let point = hash(id) * total;
  for (const entry of entries) {
    point -= entry.share;
    if (point < 0) return entry.color;
  }
  return FALLBACK_COLOR;
}

export function rgba(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}
