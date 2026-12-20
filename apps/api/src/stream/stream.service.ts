import { Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AttackEvent, Layer, SnapshotNotice } from "@ddos/shared";
import { interval, map, merge, Observable, of, Subject, takeUntil, type Subscription } from "rxjs";
import type { Env } from "../config/env";
import { COMBINATIONS, combinationId } from "../redis/redis.keys";
import { SnapshotRepository } from "../snapshot/snapshot.repository";
import { isStale } from "../snapshot/stale";
import { Synthesizer } from "./synthesizer";

export type StreamMessage = { type: string; data: string | object };

const BATCH_MS = 500;
const HEARTBEAT_MS = 15_000;
const LAYERS: readonly Layer[] = ["l3", "l7"];

/** Everything here lives in memory: events never pass through Redis. */
@Injectable()
export class StreamService implements OnModuleInit, OnModuleDestroy {
  private readonly events: Record<Layer, Subject<AttackEvent[]>> = {
    l3: new Subject(),
    l7: new Subject(),
  };
  private readonly notices = new Subject<SnapshotNotice>();
  private readonly shutdown = new Subject<void>();
  private readonly timers: NodeJS.Timeout[] = [];
  private readonly announcedStale = new Set<string>();
  private updates: Subscription | undefined;

  constructor(
    private readonly repository: SnapshotRepository,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onModuleInit(): void {
    const eventsPerSec = this.config.get("EVENTS_PER_SEC", { infer: true });
    const synthesizers = {
      l3: new Synthesizer("l3", eventsPerSec),
      l7: new Synthesizer("l7", eventsPerSec),
    };

    this.updates = this.repository.updates$.subscribe((snapshot) => {
      const { layer, range, fetchedAt } = snapshot;
      if (range === "1d") synthesizers[layer].update(snapshot);
      this.announcedStale.delete(combinationId({ layer, range: range === "7d" ? "7d" : "1d" }));
      this.notices.next({ layer, range, fetchedAt });
    });
    // Snapshots may have been loaded before the subscription above.
    for (const layer of LAYERS) {
      const snapshot = this.repository.peek({ layer, range: "1d" });
      if (snapshot) synthesizers[layer].update(snapshot);
    }

    this.timers.push(
      setInterval(() => {
        for (const layer of LAYERS) {
          const batch = synthesizers[layer].drain();
          if (batch.length > 0) this.events[layer].next(batch);
        }
      }, BATCH_MS),
      setInterval(() => this.announceStale(), HEARTBEAT_MS),
    );
  }

  onModuleDestroy(): void {
    this.timers.forEach(clearInterval);
    this.updates?.unsubscribe();
    // Open streams would otherwise keep the server from closing.
    this.shutdown.next();
  }

  stream(layer: Layer): Observable<StreamMessage> {
    return merge(
      of({ type: "hello", data: { layer } }),
      this.events[layer].pipe(map((data) => ({ type: "attacks", data }))),
      this.notices.pipe(map((data) => ({ type: "snapshot", data }))),
      interval(HEARTBEAT_MS).pipe(map(() => ({ type: "heartbeat", data: {} }))),
    ).pipe(takeUntil(this.shutdown));
  }

  /** A failing poller sends no updates, so say once when a snapshot goes stale. */
  private announceStale(): void {
    const staleAfterMs = this.config.get("STALE_AFTER_MS", { infer: true });
    for (const combination of COMBINATIONS) {
      const id = combinationId(combination);
      const snapshot = this.repository.peek(combination);
      if (!snapshot || this.announcedStale.has(id)) continue;
      if (!isStale(snapshot.fetchedAt, staleAfterMs)) continue;
      this.announcedStale.add(id);
      this.notices.next({ ...combination, fetchedAt: snapshot.fetchedAt });
    }
  }
}
