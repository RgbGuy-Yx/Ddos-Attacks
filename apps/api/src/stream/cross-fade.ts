import type { Distribution, WeightedPair } from "./distribution";
import { createPicker } from "./picker";

export const FADE_MS = 30_000;

const key = (pair: WeightedPair) => `${pair.from}>${pair.to}`;

/** Moves linearly from the old weights to the new ones. */
export class CrossFade {
  private from: Distribution = [];
  private to: Distribution = [];
  private pickFrom = createPicker(this.from);
  private pickTo = createPicker(this.to);
  private startedAt = 0;

  constructor(private readonly random: () => number = Math.random) {}

  get empty(): boolean {
    return this.to.length === 0;
  }

  update(next: Distribution, now: number): void {
    if (next.length === 0) return;
    // Starting from the current mix keeps an interrupted fade free of jumps.
    this.from = this.empty ? next : this.weights(now);
    this.to = next;
    this.pickFrom = createPicker(this.from, this.random);
    this.pickTo = createPicker(this.to, this.random);
    this.startedAt = now;
  }

  /** The blended distribution at `now`. */
  weights(now: number): Distribution {
    const progress = this.progress(now);
    if (progress >= 1) return this.to;
    const blended = new Map<string, WeightedPair>();
    for (const pair of this.from) {
      blended.set(key(pair), { ...pair, weight: pair.weight * (1 - progress) });
    }
    for (const pair of this.to) {
      const old = blended.get(key(pair))?.weight ?? 0;
      blended.set(key(pair), { ...pair, weight: old + pair.weight * progress });
    }
    return [...blended.values()].filter((pair) => pair.weight > 0);
  }

  /** Choosing a side by progress gives the same odds as sampling the blended weights. */
  pick(now: number): WeightedPair | undefined {
    return this.random() < this.progress(now) ? this.pickTo() : this.pickFrom();
  }

  private progress(now: number): number {
    return Math.min(Math.max((now - this.startedAt) / FADE_MS, 0), 1);
  }
}
