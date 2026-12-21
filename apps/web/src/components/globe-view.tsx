"use client";

// The live globe: a dark navy sphere dotted with the continents, glowing arcs coloured by
// attack type, impact rings where they land, and a low heat layer on the targets.

import type { AttackEvent, LatLng, LocationShare } from "@ddos/shared";
import { OrbitControls } from "@react-three/drei";
import { useGSAP } from "@gsap/react";
import { Canvas, useThree, type ThreeEvent } from "@react-three/fiber";
import gsap from "gsap";
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Color, Quaternion, Vector3, type MeshPhongMaterial } from "three";
import ThreeGlobe from "three-globe";
import { Bloom } from "@/components/globe-effects";
import { Terminator, type Land, type Ring } from "@/components/globe-terminator";
import { ARC_MS } from "@/hooks/use-attack-stream";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { colorFor, rgba, vectorEntries, FALLBACK_COLOR } from "@/lib/attack-vectors";
import { countryName } from "@/lib/countries";

type Props = {
  events: AttackEvent[];
  places: LocationShare[];
  /** Where the attacks land; drives the heat layer. */
  targets: LocationShare[];
  vectors: Record<string, number>;
  selected: string | null;
  onSelect: (code: string) => void;
  dayNight: boolean;
  lowDetail: boolean;
};

type Outline = Land & { properties: { code: string } };

const RING_MS = 1_000;
const CAMERA_DISTANCE = 300;
/** How much closer the camera sits over a selected country. */
const ZOOM_IN = 0.78;
const RESUME_ROTATION_MS = 3_000;
/** How close, in degrees, a pointer must be to a country too small to have an outline. */
const SMALL_RADIUS = 2;
const ACCENT = "#e3c08d";
const LAND_COLOR = "rgba(236, 233, 226, 0.26)";
const LAND_SELECTED = "rgba(227, 192, 141, 0.95)";
const MAX_HEAT_ALTITUDE = 0.06;

const event = (datum: object) => datum as AttackEvent;
const ringRadius = (datum: object) => 2 + event(datum).intensity * 3;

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

/** Centre of the bounding box of a country's largest piece, for countries with no data point. */
function centreOf({ geometry }: Outline): LatLng {
  const polygons = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  const largest = polygons.reduce((a, b) => ((b[0]?.length ?? 0) > (a[0]?.length ?? 0) ? b : a));
  const ring = largest[0] ?? [];
  const lngs = ring.map(([lng]) => lng);
  const lats = ring.map(([, lat]) => lat);
  return [(Math.min(...lats) + Math.max(...lats)) / 2, (Math.min(...lngs) + Math.max(...lngs)) / 2];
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

type RigProps = {
  globe: ThreeGlobe;
  selected: string | null;
  /** Where to fly when a country is selected. */
  focus: LatLng | null;
  reducedMotion: boolean;
};

/**
 * Orbit controls with the slow spin: it stops while the user drags, resumes after a few idle
 * seconds, and stays off while a country is selected. Selecting a country swings the camera
 * over it and eases in close; clearing the selection eases back out.
 */
function Rig({ globe, selected, focus, reducedMotion }: RigProps) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((state) => state.camera);
  const aspect = useThree((state) => state.size.width / state.size.height);
  const home = CAMERA_DISTANCE / Math.min(1, aspect);
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dragging = useRef(false);
  const flight = useRef<gsap.core.Tween | null>(null);
  const spin = !selected && !reducedMotion;
  const spinRef = useRef(spin);
  // Compared by value: a refreshed snapshot hands over a new array for the same place.
  const [focusLat, focusLng] = focus ?? [];

  useEffect(() => {
    spinRef.current = spin;
    if (controls.current) controls.current.autoRotate = spin && !dragging.current;
  }, [spin]);

  useEffect(() => () => clearTimeout(idle.current), []);

  useGSAP(
    () => {
      if (reducedMotion) return;
      const from = camera.position.clone();
      const startDistance = from.length();
      const hasFocus = focusLat !== undefined && focusLng !== undefined;
      const aim = hasFocus
        ? (({ x, y, z }) => new Vector3(x, y, z).normalize())(globe.getCoords(focusLat, focusLng))
        : from.clone().normalize();
      const turn = new Quaternion().setFromUnitVectors(from.clone().normalize(), aim);
      const endDistance = home * (hasFocus ? ZOOM_IN : 1);
      if (!hasFocus && Math.abs(startDistance - endDistance) < 1) return;

      const step = new Quaternion();
      const progress = { t: 0 };
      if (controls.current) controls.current.autoRotate = false;
      flight.current = gsap.to(progress, {
        t: 1,
        duration: hasFocus ? 1.6 : 1.1,
        ease: "power3.inOut",
        onUpdate: () => {
          step.identity().slerp(turn, progress.t);
          // A slight pull-back in the middle of the flight sells the distance travelled.
          const lift = hasFocus ? 1 + 0.1 * Math.sin(Math.PI * progress.t) : 1;
          const distance = gsap.utils.interpolate(startDistance, endDistance, progress.t);
          camera.position.copy(from).applyQuaternion(step).setLength(distance * lift);
        },
      });
      return () => {
        flight.current?.kill();
      };
    },
    { dependencies: [focusLat, focusLng, reducedMotion, home, camera, globe] },
  );

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enablePan={false}
      enableZoom={false}
      autoRotate={spin}
      autoRotateSpeed={0.45}
      minPolarAngle={Math.PI / 3.5}
      maxPolarAngle={Math.PI - Math.PI / 3}
      onStart={() => {
        dragging.current = true;
        flight.current?.kill();
        clearTimeout(idle.current);
        if (controls.current) controls.current.autoRotate = false;
      }}
      onEnd={() => {
        dragging.current = false;
        clearTimeout(idle.current);
        idle.current = setTimeout(() => {
          if (controls.current && spinRef.current) controls.current.autoRotate = true;
        }, RESUME_ROTATION_MS);
      }}
    />
  );
}

type WorldProps = Omit<Props, "lowDetail" | "dayNight"> & {
  globe: ThreeGlobe;
  outlines: Outline[];
  reducedMotion: boolean;
  onHover: (hover: { code: string; x: number; y: number } | null) => void;
};

function World({
  globe,
  events,
  places,
  targets,
  vectors,
  selected,
  onSelect,
  outlines,
  reducedMotion,
  onHover,
}: WorldProps) {
  const entries = useMemo(() => vectorEntries(vectors), [vectors]);
  // Read by the accessors, so a new snapshot recolours the next arcs without rebuilding.
  const entriesRef = useRef(entries);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);

  const small = useMemo(() => {
    const outlined = new Set(outlines.map((o) => o.properties.code));
    const missing = places.filter((place) => outlines.length > 0 && !outlined.has(place.code));
    return [...new Map(missing.map((place) => [place.code, place])).values()];
  }, [places, outlines]);

  useEffect(() => {
    const material = globe.globeMaterial() as MeshPhongMaterial;
    material.color = new Color("#0d0f12");
    material.emissive = new Color("#0d0f12");
    material.emissiveIntensity = 0.35;
    material.shininess = 0.6;

    const colorOf = (d: object) => colorFor(event(d).id, entriesRef.current);

    globe
      .showAtmosphere(true)
      .atmosphereColor("#8a9bb5")
      .atmosphereAltitude(0.14)
      .hexPolygonResolution(3)
      .hexPolygonMargin(0.6)
      .hexPolygonAltitude(0.002)
      .arcsTransitionDuration(0)
      .arcStartLat((d) => event(d).fromLatLng[0])
      .arcStartLng((d) => event(d).fromLatLng[1])
      .arcEndLat((d) => event(d).toLatLng[0])
      .arcEndLng((d) => event(d).toLatLng[1])
      // Dim at the origin, bright at the target; brighter for stronger flows.
      .arcColor((d: object) => {
        const color = colorOf(d);
        return [rgba(color, 0.04), rgba(color, 0.55 + event(d).intensity * 0.45)];
      })
      .arcStroke((d: object) => 0.22 + event(d).intensity * 0.5)
      .ringLat((d) => event(d).toLatLng[0])
      .ringLng((d) => event(d).toLatLng[1])
      .ringColor((d: object) => (t: number) => rgba(colorOf(d), 0.9 * (1 - t)))
      .ringMaxRadius(ringRadius)
      .ringPropagationSpeed((d: object) => (ringRadius(d) * 1000) / RING_MS)
      .ringRepeatPeriod(0);
  }, [globe]);

  // A short bright head that fades into a tail, crossing the arc once during its lifetime.
  // With reduced motion the arc is drawn whole and simply fades out.
  useEffect(() => {
    const head = reducedMotion ? 1 : 0.5;
    globe
      .arcDashLength(head)
      .arcDashGap(reducedMotion ? 0 : 2)
      .arcDashInitialGap(reducedMotion ? 0 : head)
      .arcDashAnimateTime(reducedMotion ? 0 : ARC_MS);
  }, [globe, reducedMotion]);

  // Kept apart from the arcs: rebuilding the hexagons on every batch of events is too slow.
  useEffect(() => {
    globe
      .hexPolygonsData(outlines)
      .hexPolygonColor((d) =>
        (d as Outline).properties.code === selected ? LAND_SELECTED : LAND_COLOR,
      );
  }, [globe, outlines, selected]);

  useEffect(() => {
    globe
      .pointsData(small)
      .pointLat((d) => (d as LocationShare).latLng[0])
      .pointLng((d) => (d as LocationShare).latLng[1])
      .pointRadius(0.9)
      .pointAltitude(0.012)
      .pointColor((d) => ((d as LocationShare).code === selected ? ACCENT : "#64748b"));
  }, [globe, small, selected]);

  // Heat on the targets: low enough to stay under the arcs.
  useEffect(() => {
    const heat = (sum: number, alpha: number) =>
      rgba(FALLBACK_COLOR, Math.min(0.9, alpha + Math.min(0.5, sum / 40)));
    globe
      .hexBinPointsData(targets)
      .hexBinPointLat((d) => (d as LocationShare).latLng[0])
      .hexBinPointLng((d) => (d as LocationShare).latLng[1])
      .hexBinPointWeight((d) => (d as LocationShare).share)
      .hexBinResolution(3)
      .hexMargin(0.3)
      .hexBinMerge(true)
      .hexAltitude(({ sumWeight }) => Math.min(MAX_HEAT_ALTITUDE, 0.006 + sumWeight / 600))
      .hexTopColor(({ sumWeight }) => heat(sumWeight, 0.3))
      .hexSideColor(({ sumWeight }) => heat(sumWeight, 0.12));
  }, [globe, targets]);

  useEffect(() => {
    globe.arcsData(events);
  }, [globe, events]);

  // Impact rings start when an arc lands, not when it is launched.
  const seen = useRef(new Set<string>());
  const live = useRef<AttackEvent[]>([]);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    if (reducedMotion) return;
    for (const datum of events) {
      if (seen.current.has(datum.id)) continue;
      seen.current.add(datum.id);
      const land = setTimeout(() => {
        timers.current.delete(land);
        live.current = [...live.current, datum];
        globe.ringsData(live.current);
        const end = setTimeout(() => {
          timers.current.delete(end);
          live.current = live.current.filter((ring) => ring !== datum);
          globe.ringsData(live.current);
        }, RING_MS + 150);
        timers.current.add(end);
      }, ARC_MS);
      timers.current.add(land);
    }
    if (seen.current.size > 2_000) seen.current = new Set(events.map((e) => e.id));
  }, [globe, events, reducedMotion]);

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending) clearTimeout(timer);
      pending.clear();
      seen.current.clear();
      live.current = [];
      globe.ringsData([]);
    };
  }, [globe]);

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

export default function GlobeView({ lowDetail, dayNight, ...props }: Props) {
  const [globe] = useState(() => new ThreeGlobe());
  const [outlines, setOutlines] = useState<Outline[]>([]);
  const [hover, setHover] = useState<{ code: string; x: number; y: number } | null>(null);
  const [slow, setSlow] = useState(false);
  const [label, setLabel] = useState("");
  const reducedMotion = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLParagraphElement>(null);
  const follow = useRef<{ x: (v: number) => void; y: (v: number) => void } | null>(null);

  // The label eases after the pointer instead of snapping to it. It keeps its text while it
  // fades out, so it never flashes empty.
  const onHover = useCallback((next: { code: string; x: number; y: number } | null) => {
    setHover(next);
    if (next) setLabel(countryName(next.code));
  }, []);

  useGSAP(
    () => {
      if (!tip.current) return;
      gsap.set(tip.current, { autoAlpha: 0 });
      const options = { duration: reducedMotion ? 0 : 0.35, ease: "power3" };
      follow.current = {
        x: gsap.quickTo(tip.current, "x", options),
        y: gsap.quickTo(tip.current, "y", options),
      };
    },
    { scope: root, dependencies: [reducedMotion] },
  );

  useGSAP(
    () => {
      if (!tip.current) return;
      if (hover) {
        follow.current?.x(hover.x + 14);
        follow.current?.y(hover.y + 14);
      }
      gsap.to(tip.current, { autoAlpha: hover ? 1 : 0, duration: reducedMotion ? 0 : 0.2 });
    },
    { scope: root, dependencies: [hover, reducedMotion] },
  );

  useEffect(() => {
    const controller = new AbortController();
    fetch("/countries.json", { signal: controller.signal })
      .then((response) => response.json())
      .then((body: { features: Outline[] }) => setOutlines(body.features))
      // Without outlines the panel can still filter by country.
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  const { selected, places } = props;
  const focus = useMemo<LatLng | null>(() => {
    if (!selected) return null;
    const place = places.find((p) => p.code === selected);
    if (place) return place.latLng;
    const outline = outlines.find((o) => o.properties.code === selected);
    return outline ? centreOf(outline) : null;
  }, [selected, places, outlines]);

  return (
    <div ref={root} className={`absolute inset-0 ${hover ? "cursor-pointer" : ""}`}>
      <Canvas
        camera={{ fov: 50, near: 1, far: 2000, position: [0, 0, CAMERA_DISTANCE] }}
        dpr={lowDetail ? 1 : [1, 2]}
        gl={{ antialias: !lowDetail, alpha: true }}
      >
        <FitCamera />
        <ambientLight color="#d9d6cf" intensity={0.7} />
        <directionalLight color="#ffffff" position={[-400, 100, 400]} intensity={1.2} />
        <directionalLight color="#d9d6cf" position={[-200, 500, 200]} intensity={0.8} />
        <World
          {...props}
          globe={globe}
          outlines={outlines}
          reducedMotion={reducedMotion}
          onHover={onHover}
        />
        <Terminator globe={globe} land={outlines} enabled={dayNight} />
        <Rig globe={globe} selected={selected} focus={focus} reducedMotion={reducedMotion} />
        <Bloom enabled={!lowDetail && !slow} onSlow={() => setSlow(true)} />
      </Canvas>
      <p
        ref={tip}
        className="pointer-events-none absolute top-0 left-0 rounded-sm border border-border-strong bg-surface-2 px-2 py-1 text-xs"
      >
        {label}
      </p>
    </div>
  );
}
