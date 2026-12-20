import { randomUUID } from "node:crypto";
import type { AttackEvent, LatLng, Layer, Snapshot } from "@ddos/shared";
import { CrossFade } from "./cross-fade";
import { toDistribution } from "./distribution";

const JITTER_DEGREES = 1;

/** Turns one layer's snapshot weights into randomly timed synthetic events. */
export class Synthesizer {
  private readonly fade = new CrossFade();
  private nextAt: number | undefined;
  private signature = "";

  constructor(
    private readonly layer: Layer,
    private readonly eventsPerSec: number,
  ) {}

  update(snapshot: Snapshot, now = Date.now()): void {
    const next = toDistribution(snapshot, this.layer);
    // An unchanged poll must not restart a fade.
    const signature = JSON.stringify(next);
    if (signature === this.signature) return;
    this.signature = signature;
    this.fade.update(next, now);
  }

  /** Returns the events that became due since the previous call. */
  drain(now = Date.now()): AttackEvent[] {
    if (this.fade.empty) return [];
    this.nextAt ??= now;
    const events: AttackEvent[] = [];
    for (; this.nextAt <= now; this.nextAt += this.delay()) {
      const pair = this.fade.pick(this.nextAt);
      if (!pair) break;
      const { from, to, fromLatLng, toLatLng, intensity, share } = pair;
      events.push({
        id: randomUUID(),
        layer: this.layer,
        from,
        to,
        fromLatLng: jitter(fromLatLng),
        toLatLng: jitter(toLatLng),
        intensity,
        share,
        ts: Math.round(this.nextAt),
      });
    }
    return events;
  }

  /** Exponential gaps make the arrivals a Poisson process. */
  private delay(): number {
    return (-Math.log(1 - Math.random()) / this.eventsPerSec) * 1000;
  }
}

function jitter([lat, lng]: LatLng): LatLng {
  const offset = () => (Math.random() * 2 - 1) * JITTER_DEGREES;
  return [Math.min(Math.max(lat + offset(), -90), 90), lng + offset()];
}
