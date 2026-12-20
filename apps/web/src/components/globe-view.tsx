"use client";

// The Aceternity UI globe (https://ui.aceternity.com/components/github-globe), fed with live
// attack events and extended with country hover and selection.

import type { AttackEvent, LatLng, LocationShare } from "@ddos/shared";
import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import { Color, type MeshPhongMaterial, type Vector3 } from "three";
import ThreeGlobe from "three-globe";
import { ARC_MS } from "@/hooks/use-attack-stream";
import { countryName } from "@/lib/countries";

type Props = {
  events: AttackEvent[];
  places: LocationShare[];
  selected: string | null;
  onSelect: (code: string) => void;
  lowDetail: boolean;
};

type Ring = [number, number][]; // [lng, lat]
type Outline = {
  properties: { code: string };
  geometry:
    { type: "Polygon"; coordinates: Ring[] } | { type: "MultiPolygon"; coordinates: Ring[][] };
};

const RING_MS = 900;
const CAMERA_DISTANCE = 300;
/** How close, in degrees, a pointer must be to a country too small to have an outline. */
const SMALL_RADIUS = 2;
const ARC_COLORS = ["#06b6d4", "#3b82f6", "#6366f1"];
const HEX_COLOR = "rgba(255,255,255,0.7)";
const SELECTED_COLOR = "#38bdf8";

const event = (datum: object) => datum as AttackEvent;
const ringRadius = (datum: object) => 1.5 + event(datum).intensity * 3;
const arcColor = (datum: object) =>
  ARC_COLORS[Math.min(ARC_COLORS.length - 1, Math.floor(event(datum).intensity * 3))]!;

/** Even-odd rule, so that holes in a polygon are excluded. */
function contains(rings: Ring[], lat: number, lng: number): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [x1, y1] = ring[i]!;
      const [x2, y2] = ring[j]!;
      if (y1 > lat !== y2 > lat && lng < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) {
        inside = !inside;
      }
    }
  }
  return inside;
}

function countryAt(
  lat: number,
  lng: number,
  outlines: Outline[],
  small: LocationShare[],
): string | null {
  const near = ([placeLat, placeLng]: LatLng) =>
    Math.hypot(placeLat - lat, (placeLng - lng) * Math.cos((lat * Math.PI) / 180)) < SMALL_RADIUS;
  const place = small.find((p) => near(p.latLng));
  if (place) return place.code;
  const outline = outlines.find(({ geometry }) =>
    geometry.type === "Polygon"
      ? contains(geometry.coordinates, lat, lng)
      : geometry.coordinates.some((polygon) => contains(polygon, lat, lng)),
  );
  return outline?.properties.code ?? null;
}

/** Backs the camera off on tall screens so the globe is not cut off at the sides. */
function FitCamera() {
  const camera = useThree((state) => state.camera);
  const aspect = useThree((state) => state.size.width / state.size.height);
  const distance = CAMERA_DISTANCE / Math.min(1, aspect);

  useEffect(() => {
    camera.position.setLength(distance);
  }, [camera, distance]);

  return null;
}

type WorldProps = Omit<Props, "lowDetail"> & {
  outlines: Outline[];
  onHover: (hover: { code: string; x: number; y: number } | null) => void;
};

function World({ events, places, selected, onSelect, outlines, onHover }: WorldProps) {
  const [globe] = useState(() => new ThreeGlobe());

  const small = useMemo(() => {
    const outlined = new Set(outlines.map((o) => o.properties.code));
    const missing = places.filter((place) => outlines.length > 0 && !outlined.has(place.code));
    return [...new Map(missing.map((place) => [place.code, place])).values()];
  }, [places, outlines]);

  useEffect(() => {
    const material = globe.globeMaterial() as MeshPhongMaterial;
    material.color = new Color("#062056");
    material.emissive = new Color("#062056");
    material.emissiveIntensity = 0.1;
    material.shininess = 0.9;

    globe
      .showAtmosphere(true)
      .atmosphereColor("#ffffff")
      .atmosphereAltitude(0.1)
      .hexPolygonResolution(3)
      .hexPolygonMargin(0.7)
      .arcsTransitionDuration(0)
      .arcStartLat((d) => event(d).fromLatLng[0])
      .arcStartLng((d) => event(d).fromLatLng[1])
      .arcEndLat((d) => event(d).toLatLng[0])
      .arcEndLng((d) => event(d).toLatLng[1])
      .arcColor(arcColor)
      .arcStroke((d: object) => 0.25 + event(d).intensity * 0.3)
      // One dash that crosses the arc once during its lifetime.
      .arcDashLength(0.9)
      .arcDashGap(2)
      .arcDashInitialGap(1)
      .arcDashAnimateTime(ARC_MS)
      .ringLat((d) => event(d).toLatLng[0])
      .ringLng((d) => event(d).toLatLng[1])
      .ringColor((d: object) => () => arcColor(d))
      .ringMaxRadius(ringRadius)
      .ringPropagationSpeed((d: object) => (ringRadius(d) * 1000) / RING_MS)
      .ringRepeatPeriod(0);
  }, [globe]);

  // Kept apart from the arcs: rebuilding the hexagons on every batch of events is too slow.
  useEffect(() => {
    globe
      .hexPolygonsData(outlines)
      .hexPolygonColor((d) =>
        (d as Outline).properties.code === selected ? SELECTED_COLOR : HEX_COLOR,
      );
  }, [globe, outlines, selected]);

  useEffect(() => {
    globe
      .pointsData(small)
      .pointLat((d) => (d as LocationShare).latLng[0])
      .pointLng((d) => (d as LocationShare).latLng[1])
      .pointRadius(0.9)
      .pointAltitude(0.012)
      .pointColor((d) => ((d as LocationShare).code === selected ? SELECTED_COLOR : "#94a3b8"));
  }, [globe, small, selected]);

  useEffect(() => {
    globe.arcsData(events).ringsData(events);
  }, [globe, events]);

  const codeAt = (point: Vector3) => {
    const { lat, lng } = globe.toGeoCoords(point);
    return countryAt(lat, lng, outlines, small);
  };

  return (
    <>
      <primitive object={globe} />
      {/* Takes the pointer events, so the globe's own meshes are never raycast. */}
      <mesh
        visible={false}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          // A drag that rotates the globe ends in a click too.
          if (e.delta > 5) return;
          const code = codeAt(e.point);
          if (code) onSelect(code);
        }}
        onPointerMove={(e) => {
          const code = codeAt(e.point);
          onHover(code ? { code, x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY } : null);
        }}
        onPointerOut={() => onHover(null)}
      >
        <sphereGeometry args={[globe.getGlobeRadius(), 48, 48]} />
      </mesh>
    </>
  );
}

export default function GlobeView({ lowDetail, ...props }: Props) {
  const [outlines, setOutlines] = useState<Outline[]>([]);
  const [hover, setHover] = useState<{ code: string; x: number; y: number } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/countries.json", { signal: controller.signal })
      .then((response) => response.json())
      .then((body: { features: Outline[] }) => setOutlines(body.features))
      // Without outlines the panel can still filter by country.
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  return (
    <div className={`absolute inset-0 ${hover ? "cursor-pointer" : ""}`}>
      <Canvas
        camera={{ fov: 50, near: 1, far: 2000, position: [0, 0, CAMERA_DISTANCE] }}
        dpr={lowDetail ? 1 : [1, 2]}
        gl={{ antialias: !lowDetail, alpha: true }}
      >
        <FitCamera />
        <ambientLight color="#38bdf8" intensity={0.6} />
        <directionalLight color="#ffffff" position={[-400, 100, 400]} />
        <directionalLight color="#ffffff" position={[-200, 500, 200]} />
        <pointLight color="#ffffff" position={[-200, 500, 200]} intensity={0.8} />
        <World {...props} outlines={outlines} onHover={setHover} />
        <OrbitControls
          enablePan={false}
          enableZoom={false}
          // A filtered globe holds still so the arcs can be followed.
          autoRotate={!props.selected}
          autoRotateSpeed={0.5}
          minPolarAngle={Math.PI / 3.5}
          maxPolarAngle={Math.PI - Math.PI / 3}
        />
      </Canvas>
      {hover && (
        <p
          className="pointer-events-none absolute rounded-md bg-card px-2 py-1 text-xs"
          style={{ left: hover.x + 12, top: hover.y + 12 }}
        >
          {countryName(hover.code)}
        </p>
      )}
    </div>
  );
}
