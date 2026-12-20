"use client";

import type { AttackEvent, Layer, Range, SnapshotNotice } from "@ddos/shared";
import { useEffect, useRef, useState } from "react";
import { API_URL } from "@/lib/api";

const BUFFER_SIZE = 200;
/** How long an arc stays on the globe. */
export const ARC_MS = 2_000;
const RECONNECT_MS = 3_000;

type Entry = { event: AttackEvent; showAt: number; counted: boolean };

/**
 * Live attack events for one layer. `revision` changes when the snapshot for `range` should be
 * fetched again: on a notice, and after a reconnect, since notices may have been missed.
 */
export function useAttackStream(layer: Layer, range: Range) {
  const [events, setEvents] = useState<AttackEvent[]>([]);
  const [total, setTotal] = useState(0);
  const [revision, setRevision] = useState(0);
  const [reconnecting, setReconnecting] = useState(false);
  const rangeRef = useRef(range);

  useEffect(() => {
    rangeRef.current = range;
  }, [range]);

  useEffect(() => {
    let source: EventSource | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;
    let buffer: Entry[] = [];
    let visible: AttackEvent[] = [];
    let connectedBefore = false;

    function open(): void {
      clearTimeout(retry);
      source = new EventSource(`${API_URL}/api/stream?layer=${layer}`);
      source.addEventListener("hello", () => {
        setReconnecting(false);
        if (connectedBefore) setRevision((n) => n + 1);
        connectedBefore = true;
      });
      source.addEventListener("attacks", (message) => {
        const batch = JSON.parse((message as MessageEvent<string>).data) as AttackEvent[];
        const now = performance.now();
        const first = batch[0]?.ts ?? 0;
        // Replaying the spacing inside a batch stops its arcs from appearing all at once.
        const entries = batch.map((event) => ({
          event,
          showAt: now + (event.ts - first),
          counted: false,
        }));
        buffer = [...buffer, ...entries].slice(-BUFFER_SIZE);
      });
      source.addEventListener("snapshot", (message) => {
        const notice = JSON.parse((message as MessageEvent<string>).data) as SnapshotNotice;
        if (notice.range === rangeRef.current && notice.layer === layer) {
          setRevision((n) => n + 1);
        }
      });
      source.onerror = () => {
        setReconnecting(true);
        // EventSource retries dropped connections itself, but gives up on HTTP errors.
        if (source?.readyState === EventSource.CLOSED) retry = setTimeout(open, RECONNECT_MS);
      };
    }

    function close(): void {
      clearTimeout(retry);
      source?.close();
      buffer = [];
    }

    function render(): void {
      const now = performance.now();
      let added = 0;
      const next: AttackEvent[] = [];
      for (const entry of buffer) {
        if (now < entry.showAt || now >= entry.showAt + ARC_MS) continue;
        if (!entry.counted) added++;
        entry.counted = true;
        // The same objects are reused, so the globe does not restart their animations.
        next.push(entry.event);
      }
      const changed =
        next.length !== visible.length || next.some((event, i) => event !== visible[i]);
      if (changed) {
        visible = next;
        setEvents(next);
      }
      if (added > 0) setTotal((n) => n + added);
      frame = requestAnimationFrame(render);
    }

    function onVisibilityChange(): void {
      close();
      if (!document.hidden) open();
    }

    if (!document.hidden) open();
    frame = requestAnimationFrame(render);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      cancelAnimationFrame(frame);
      close();
      setEvents([]);
      setReconnecting(false);
    };
  }, [layer]);

  return { events, total, revision, reconnecting };
}
