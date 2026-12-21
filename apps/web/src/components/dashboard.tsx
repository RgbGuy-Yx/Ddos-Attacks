"use client";

import type { Layer, Range } from "@ddos/shared";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import dynamic from "next/dynamic";
import { useMemo, useRef, useState } from "react";
import { CountryList } from "@/components/country-list";
import { SidePanel } from "@/components/side-panel";
import { ToggleGroup } from "@/components/toggle-group";
import { TrendSparkline } from "@/components/trend-sparkline";
import { VectorChart } from "@/components/vector-chart";
import { useAttackStream } from "@/hooks/use-attack-stream";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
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
  const reducedMotion = useReducedMotion();
  const page = useRef<HTMLDivElement>(null);
  const counter = useRef<HTMLSpanElement>(null);
  const shown = useRef({ value: 0 });
  // Costs frames, so it is off until asked for.
  const [dayNight, setDayNight] = useState(false);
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

  const targets = useMemo(() => snapshot?.topTargets ?? [], [snapshot]);
  const vectors = useMemo(() => snapshot?.vectors ?? {}, [snapshot]);

  const ready = state.status === "ready";

  // Opening sequence: the map settles first, then the title, the controls and the panel.
  useGSAP(
    () => {
      if (reducedMotion) return;
      gsap
        .timeline({ defaults: { ease: "power3.out" } })
        .from("[data-intro=globe]", {
          autoAlpha: 0,
          scale: 1.06,
          duration: 1.8,
          ease: "expo.out",
          clearProps: "transform",
        })
        .from("[data-intro=title]", { autoAlpha: 0, y: 14, duration: 0.9 }, 0.3)
        .from("[data-intro=overlay]", { autoAlpha: 0, y: 8, duration: 0.7, stagger: 0.1 }, 0.6)
        .from("[data-intro=side]", { autoAlpha: 0, x: 28, duration: 1, ease: "power4.out" }, 0.5)
        .from("[data-intro=footer]", { autoAlpha: 0, duration: 0.8 }, 1.1);
    },
    { scope: page, dependencies: [reducedMotion] },
  );

  // The panel's sections rise in one after another whenever there is new data to show.
  useGSAP(
    () => {
      if (!ready || reducedMotion) return;
      gsap.from("[data-section]", {
        autoAlpha: 0,
        y: 10,
        duration: 0.55,
        stagger: 0.07,
        ease: "power2.out",
        clearProps: "transform,opacity,visibility",
      });
    },
    { scope: page, dependencies: [layer, range, ready, reducedMotion] },
  );

  // The headline figure counts up to its new value instead of jumping.
  useGSAP(
    () => {
      const target = shown.current;
      const write = () => {
        if (counter.current) counter.current.textContent = Math.round(target.value).toLocaleString();
      };
      if (reducedMotion) {
        target.value = total;
        write();
        return;
      }
      gsap.to(target, {
        value: total,
        duration: 0.8,
        ease: "power2.out",
        overwrite: true,
        onUpdate: write,
      });
    },
    { dependencies: [total, reducedMotion] },
  );

  // The filter note drops in when a country is chosen.
  useGSAP(
    () => {
      if (!selectedCountry || reducedMotion) return;
      gsap.from("[data-chip]", { autoAlpha: 0, y: -8, duration: 0.45, ease: "power3.out" });
    },
    { scope: page, dependencies: [selectedCountry, reducedMotion] },
  );

  const empty =
    snapshot !== null &&
    snapshot.pairs.length === 0 &&
    snapshot.topOrigins.length === 0 &&
    snapshot.topTargets.length === 0;

  return (
    <div ref={page} className="flex h-dvh flex-col">
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <main className="relative min-h-0 flex-1 overflow-hidden">
          <div data-intro="globe" className="absolute inset-0">
            <GlobeView
              events={arcs}
              places={places}
              targets={targets}
              vectors={vectors}
              dayNight={dayNight}
              selected={selectedCountry}
              onSelect={toggleCountry}
              lowDetail={isMobile}
            />
          </div>
          <div className="pointer-events-none absolute inset-x-6 top-5 flex flex-col items-start gap-1.5">
            <h1 data-intro="title" className="text-[17px] font-medium tracking-tight">Live DDoS attack map</h1>
            <button
              type="button"
              data-intro="overlay"
              onClick={() => setDayNight((on) => !on)}
              aria-pressed={dayNight}
              className="pointer-events-auto text-[13px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent aria-pressed:text-accent"
            >
              Day/night: {dayNight ? "on" : "off"}
            </button>
            {reconnecting && (
              <p role="status" className="text-[13px] text-accent">
                Reconnecting…
              </p>
            )}
            {selectedCountry && (
              <button
                type="button"
                data-chip
                onClick={clearCountry}
                aria-label={`Clear filter: ${countryName(selectedCountry)}`}
                className="pointer-events-auto text-[13px] text-accent transition-colors hover:text-accent-hover focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
              >
                Showing {countryName(selectedCountry)} · clear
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
                    className="border-b border-border-strong pb-px hover:text-foreground"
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
          <div>
            <p className="text-[44px] leading-none font-medium tracking-tight">
              {/* Written by the count-up above, so React never touches it again. */}
              <span ref={counter}>0</span>
            </p>
            <p className="mt-2 text-[13px] text-muted-foreground">
              attacks shown this session
              {snapshot && (
                <>
                  {" · "}updated{" "}
                  {new Date(snapshot.sourceUpdatedAt ?? snapshot.fetchedAt).toLocaleString([], {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </>
              )}
            </p>
          </div>
          {snapshot?.stale && (
            <p
              role="status"
              className="text-[13px] text-muted-foreground"
            >
              These figures may be out of date.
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
      <footer data-intro="footer" className="border-t border-border px-6 py-2.5 text-xs text-subtle">
        Live animation generated from aggregated Cloudflare Radar data (CC BY-NC 4.0). Arc frequency
        reflects real attack share.
      </footer>
    </div>
  );
}
