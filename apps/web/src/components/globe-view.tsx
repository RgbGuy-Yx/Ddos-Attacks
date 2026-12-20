"use client";

import type { AttackEvent } from "@ddos/shared";
import { useEffect, useRef, useState } from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";
import { ARC_MS } from "@/hooks/use-attack-stream";

type Props = { events: AttackEvent[] };

const RING_MS = 900;
const event = (datum: object) => datum as AttackEvent;
const ringRadius = (datum: object) => 1.5 + event(datum).intensity * 3;

export default function GlobeView({ events }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const startRotation = () => {
    const controls = globeRef.current?.controls();
    if (!controls) return;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.4;
  };

  return (
    <div ref={containerRef} className="absolute inset-0">
      {size.width > 0 && (
        <Globe
          ref={globeRef}
          width={size.width}
          height={size.height}
          onGlobeReady={startRotation}
          backgroundColor="rgba(0,0,0,0)"
          globeImageUrl="/earth-night.jpg"
          atmosphereColor="#3b82f6"
          atmosphereAltitude={0.18}
          arcsData={events}
          arcsTransitionDuration={0}
          arcStartLat={(d: object) => event(d).fromLatLng[0]}
          arcStartLng={(d: object) => event(d).fromLatLng[1]}
          arcEndLat={(d: object) => event(d).toLatLng[0]}
          arcEndLng={(d: object) => event(d).toLatLng[1]}
          arcStroke={(d: object) => 0.2 + event(d).intensity * 0.8}
          arcColor={(d: object) => {
            const alpha = 0.35 + event(d).intensity * 0.6;
            return [`rgba(251,146,60,${alpha})`, `rgba(239,68,68,${alpha})`];
          }}
          // One dash that crosses the arc once during its lifetime.
          arcDashLength={0.6}
          arcDashGap={2}
          arcDashInitialGap={1}
          arcDashAnimateTime={ARC_MS}
          arcLabel={(d: object) => `${event(d).from} → ${event(d).to}`}
          ringsData={events}
          ringLat={(d: object) => event(d).toLatLng[0]}
          ringLng={(d: object) => event(d).toLatLng[1]}
          ringColor={() => (t: number) => `rgba(239,68,68,${1 - t})`}
          ringMaxRadius={ringRadius}
          ringPropagationSpeed={(d: object) => (ringRadius(d) * 1000) / RING_MS}
          ringRepeatPeriod={0}
        />
      )}
    </div>
  );
}
