"use client";

import type { AttackPair } from "@ddos/shared";
import { useEffect, useRef, useState } from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";

type Props = { pairs: AttackPair[] };

export default function GlobeView({ pairs }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const globeRef = useRef<GlobeMethods | undefined>(undefined);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const maxShare = Math.max(...pairs.map((pair) => pair.share), 1e-9);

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

  /** Share relative to the largest pair, so the strongest arc is always fully visible. */
  const weight = (arc: object) => (arc as AttackPair).share / maxShare;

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
          arcsData={pairs}
          arcStartLat={(arc: object) => (arc as AttackPair).fromLatLng[0]}
          arcStartLng={(arc: object) => (arc as AttackPair).fromLatLng[1]}
          arcEndLat={(arc: object) => (arc as AttackPair).toLatLng[0]}
          arcEndLng={(arc: object) => (arc as AttackPair).toLatLng[1]}
          arcStroke={(arc: object) => 0.2 + weight(arc) * 1.0}
          arcColor={(arc: object) => {
            const alpha = 0.35 + weight(arc) * 0.6;
            return [`rgba(251,146,60,${alpha})`, `rgba(239,68,68,${alpha})`];
          }}
          arcDashLength={0.6}
          arcDashGap={0.25}
          arcDashAnimateTime={4000}
          arcLabel={(arc: object) => {
            const { from, to, share } = arc as AttackPair;
            return `${from} → ${to}: ${share.toFixed(2)}%`;
          }}
        />
      )}
    </div>
  );
}
