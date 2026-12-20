"use client";

import type { Layer, Range } from "@ddos/shared";
import dynamic from "next/dynamic";
import { useState } from "react";
import { ShareList } from "@/components/share-list";
import { useAttackStream } from "@/hooks/use-attack-stream";
import { useSnapshot } from "@/hooks/use-snapshot";

const GlobeView = dynamic(() => import("@/components/globe-view"), { ssr: false });

const LAYERS: { value: Layer; label: string }[] = [
  { value: "l3", label: "L3 network" },
  { value: "l7", label: "L7 application" },
];

const RANGES: { value: Range; label: string }[] = [
  { value: "1d", label: "Last 24 hours" },
  { value: "7d", label: "Last 7 days" },
];

export function Dashboard() {
  const [layer, setLayer] = useState<Layer>("l3");
  const [range, setRange] = useState<Range>("1d");
  const { events, total, revision, reconnecting } = useAttackStream(layer, range);
  const { state, retry } = useSnapshot(layer, range, revision);
  const snapshot = state.status === "ready" ? state.snapshot : null;

  return (
    <div className="flex h-dvh flex-col">
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <main className="relative min-h-64 flex-1 overflow-hidden">
          <GlobeView events={events} />
          <h1 className="pointer-events-none absolute top-4 left-4 text-lg font-semibold">
            Live DDoS Attack Map
          </h1>
        </main>
        <aside
          aria-live="polite"
          className="w-full shrink-0 space-y-3 overflow-y-auto border-border p-4 md:w-72 md:border-l"
        >
          <div role="group" aria-label="Attack layer" className="flex gap-2 text-sm">
            {LAYERS.map(({ value, label }) => (
              <button
                key={value}
                onClick={() => setLayer(value)}
                aria-pressed={layer === value}
                className="rounded-md border border-border px-3 py-1 aria-pressed:bg-card aria-pressed:font-semibold"
              >
                {label}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Time range" className="flex gap-2 text-sm">
            {RANGES.map(({ value, label }) => (
              <button
                key={value}
                onClick={() => setRange(value)}
                aria-pressed={range === value}
                className="rounded-md border border-border px-3 py-1 aria-pressed:bg-card aria-pressed:font-semibold"
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Attacks visualized this session:{" "}
            <span className="text-foreground tabular-nums">{total.toLocaleString()}</span>
          </p>
          {reconnecting && <p className="text-sm text-amber-300">Reconnecting…</p>}
          {state.status === "warming_up" && (
            <p className="text-sm text-muted-foreground">Loading first dataset…</p>
          )}
          {snapshot?.stale && (
            <p className="inline-block rounded-full border border-amber-400/50 px-3 py-1 text-xs text-amber-300">
              Data may be outdated
            </p>
          )}
          {state.status === "loading" && (
            <p className="text-sm text-muted-foreground">Loading attack data…</p>
          )}
          {state.status === "error" && (
            <div role="alert" className="space-y-2 text-sm">
              <p className="text-red-400">Could not load data. {state.message}.</p>
              <button onClick={retry} className="rounded-md border border-border px-3 py-1">
                Retry
              </button>
            </div>
          )}
          {snapshot && (
            <>
              <ShareList title="Top origins" items={snapshot.topOrigins} />
              <ShareList title="Top targets" items={snapshot.topTargets} />
              <p className="text-xs text-muted-foreground">
                Last updated{" "}
                {new Date(snapshot.sourceUpdatedAt ?? snapshot.fetchedAt).toLocaleString()}
              </p>
            </>
          )}
        </aside>
      </div>
      <footer className="border-t border-border px-4 py-2 text-center text-xs text-muted-foreground">
        Visualization based on aggregated Cloudflare Radar data. Arcs are simulated from attack
        shares over the last 24 hours, not individual attacks.
      </footer>
    </div>
  );
}
