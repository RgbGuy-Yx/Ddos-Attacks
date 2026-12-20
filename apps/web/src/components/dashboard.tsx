"use client";

import type { Layer, Range } from "@ddos/shared";
import dynamic from "next/dynamic";
import { useMemo } from "react";
import { CountryList } from "@/components/country-list";
import { SidePanel } from "@/components/side-panel";
import { ToggleGroup } from "@/components/toggle-group";
import { TrendSparkline } from "@/components/trend-sparkline";
import { VectorChart } from "@/components/vector-chart";
import { useAttackStream } from "@/hooks/use-attack-stream";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { useSnapshot } from "@/hooks/use-snapshot";
import { countryName } from "@/lib/countries";
import { useUiStore } from "@/stores/ui-store";

const GlobeView = dynamic(() => import("@/components/globe-view"), { ssr: false });

const LAYERS: { value: Layer; label: string }[] = [
  { value: "l3", label: "L3 network" },
  { value: "l7", label: "L7 application" },
];

const RANGES: { value: Range; label: string }[] = [
  { value: "1d", label: "1d" },
  { value: "7d", label: "7d" },
];

const MAX_ARCS = 200;
const MAX_ARCS_MOBILE = 100;

export function Dashboard() {
  const { layer, range, selectedCountry, setLayer, setRange, toggleCountry, clearCountry } =
    useUiStore();
  const isMobile = useIsMobile();
  const { events, total, revision, reconnecting } = useAttackStream(layer, range);
  const { state, retry } = useSnapshot(layer, range, revision);
  const snapshot = state.status === "ready" ? state.snapshot : null;

  const arcs = useMemo(() => {
    const shown = selectedCountry
      ? events.filter((e) => e.from === selectedCountry || e.to === selectedCountry)
      : events;
    return shown.slice(-(isMobile ? MAX_ARCS_MOBILE : MAX_ARCS));
  }, [events, selectedCountry, isMobile]);

  // Every country in the snapshot, so that ones too small to outline can still be clicked.
  const places = useMemo(
    () => [...(snapshot?.topOrigins ?? []), ...(snapshot?.topTargets ?? [])],
    [snapshot],
  );

  const empty =
    snapshot !== null &&
    snapshot.pairs.length === 0 &&
    snapshot.topOrigins.length === 0 &&
    snapshot.topTargets.length === 0;

  return (
    <div className="flex h-dvh flex-col">
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <main className="relative min-h-0 flex-1 overflow-hidden">
          <GlobeView
            events={arcs}
            places={places}
            selected={selectedCountry}
            onSelect={toggleCountry}
            lowDetail={isMobile}
          />
          <div className="pointer-events-none absolute inset-x-4 top-4 flex flex-col items-start gap-2">
            <h1 className="text-lg font-semibold">Live DDoS Attack Map</h1>
            {reconnecting && (
              <p role="status" className="rounded-full bg-card px-3 py-1 text-sm text-amber-300">
                Reconnecting…
              </p>
            )}
            {selectedCountry && (
              <button
                type="button"
                onClick={clearCountry}
                aria-label={`Clear filter: ${countryName(selectedCountry)}`}
                className="pointer-events-auto rounded-full border border-sky-500 bg-card px-3 py-1 text-sm focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                {countryName(selectedCountry)} · Clear filter <span aria-hidden>✕</span>
              </button>
            )}
          </div>
          {state.status !== "ready" && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/80 p-4 text-center">
              {state.status === "error" ? (
                <div role="alert" className="space-y-2">
                  <p className="text-red-400">Could not load data. {state.message}.</p>
                  <button
                    type="button"
                    onClick={retry}
                    className="rounded-md border border-border px-3 py-1"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <p role="status" className="animate-pulse text-muted-foreground">
                  {state.status === "warming_up"
                    ? "Warming up: waiting for the first dataset…"
                    : "Loading attack data…"}
                </p>
              )}
            </div>
          )}
          {empty && (
            <p
              role="status"
              className="absolute inset-x-4 bottom-4 text-center text-muted-foreground"
            >
              No attack data for this selection yet.
            </p>
          )}
        </main>
        <SidePanel
          header={
            <ToggleGroup label="Attack layer" value={layer} options={LAYERS} onChange={setLayer} />
          }
        >
          <ToggleGroup
            label="Statistics range"
            value={range}
            options={RANGES}
            onChange={setRange}
          />
          <div className="space-y-1 text-sm text-muted-foreground">
            <p>
              Attacks visualized this session:{" "}
              <span className="text-foreground tabular-nums">{total.toLocaleString()}</span>
            </p>
            {snapshot && (
              <p>
                Last updated{" "}
                {new Date(snapshot.sourceUpdatedAt ?? snapshot.fetchedAt).toLocaleString()}
              </p>
            )}
          </div>
          {snapshot?.stale && (
            <p
              role="status"
              className="inline-block rounded-full border border-amber-400/50 px-3 py-1 text-xs text-amber-300"
            >
              Data may be outdated
            </p>
          )}
          {snapshot && (
            <>
              <CountryList
                title="Top origins"
                items={snapshot.topOrigins}
                selected={selectedCountry}
                onSelect={toggleCountry}
              />
              <CountryList
                title="Top targets"
                items={snapshot.topTargets}
                selected={selectedCountry}
                onSelect={toggleCountry}
              />
              <VectorChart
                title={layer === "l3" ? "Attack vectors" : "Mitigation product"}
                vectors={snapshot.vectors ?? {}}
              />
              <TrendSparkline trend={snapshot.trend ?? []} />
            </>
          )}
        </SidePanel>
      </div>
      <footer className="border-t border-border px-4 py-2 text-center text-xs text-muted-foreground">
        Live animation generated from aggregated Cloudflare Radar data (CC BY-NC 4.0). Arc frequency
        reflects real attack share.
      </footer>
    </div>
  );
}
