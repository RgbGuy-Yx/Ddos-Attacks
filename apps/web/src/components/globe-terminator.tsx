"use client";

// Day/night overlay: darkens the half of the globe that faces away from the sun and lights up
// faint "cities" on land there. The sun position comes from the current UTC time.

import { useEffect, useMemo } from "react";
import {
  CanvasTexture,
  DoubleSide,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import type ThreeGlobe from "three-globe";

export type Ring = [number, number][];
export type Land = {
  geometry:
    { type: "Polygon"; coordinates: Ring[] } | { type: "MultiPolygon"; coordinates: Ring[][] };
};

const MASK_WIDTH = 1024;
const MASK_HEIGHT = 512;
const UPDATE_MS = 60_000;

/** Land as white on black, in equirectangular layout. */
function landMask(land: Land[]): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = MASK_WIDTH;
  canvas.height = MASK_HEIGHT;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#000";
  context.fillRect(0, 0, MASK_WIDTH, MASK_HEIGHT);
  context.fillStyle = "#fff";
  const point = ([lng, lat]: [number, number]): [number, number] => [
    ((lng + 180) / 360) * MASK_WIDTH,
    ((90 - lat) / 180) * MASK_HEIGHT,
  ];
  const draw = (rings: Ring[]) => {
    context.beginPath();
    for (const ring of rings) {
      ring.forEach((coordinate, i) => {
        const [x, y] = point(coordinate);
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.closePath();
    }
    context.fill("evenodd");
  };
  for (const { geometry } of land) {
    if (geometry.type === "Polygon") draw(geometry.coordinates);
    else geometry.coordinates.forEach(draw);
  }
  return new CanvasTexture(canvas);
}

/** Sub-solar point for a moment, from the day of the year and the UTC time. */
function sunPosition(date: Date): { lat: number; lng: number } {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const dayOfYear = (date.getTime() - start) / 86_400_000;
  const lat = -23.44 * Math.cos(((2 * Math.PI) / 365) * (dayOfYear + 10));
  const hours = date.getUTCHours() + date.getUTCMinutes() / 60;
  return { lat, lng: (12 - hours) * 15 };
}

const VERTEX = `
  varying vec3 vNormal;
  void main() {
    vNormal = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

// Longitude and latitude are recovered from the position with the same convention as
// three-globe, so the mask lines up with the country outlines.
const FRAGMENT = `
  uniform vec3 uSun;
  uniform sampler2D uMask;
  varying vec3 vNormal;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main() {
    float sunlight = dot(vNormal, uSun);
    float night = smoothstep(0.08, -0.14, sunlight);
    float lat = asin(clamp(vNormal.y, -1.0, 1.0));
    float lng = 1.5707963 - atan(vNormal.z, vNormal.x);
    lng = mod(lng + 3.1415927, 6.2831853) - 3.1415927;
    vec2 uv = vec2(lng / 6.2831853 + 0.5, lat / 3.1415927 + 0.5);
    float land = texture2D(uMask, uv).r;
    float city = step(0.972, hash(floor(uv * vec2(900.0, 450.0)))) * land * night;
    vec3 color = mix(vec3(0.0, 0.01, 0.05), vec3(1.0, 0.78, 0.45), city);
    gl_FragColor = vec4(color, night * 0.5 + city * 0.85);
  }`;

export function Terminator({
  globe,
  land,
  enabled,
}: {
  globe: ThreeGlobe;
  land: Land[];
  enabled: boolean;
}) {
  const mask = useMemo(() => (enabled && land.length > 0 ? landMask(land) : null), [enabled, land]);

  useEffect(() => {
    if (!mask) return;
    const material = new ShaderMaterial({
      uniforms: { uSun: { value: new Vector3(1, 0, 0) }, uMask: { value: mask } },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    });
    const radius = globe.getGlobeRadius() * 1.003;
    const geometry = new SphereGeometry(radius, 64, 64);
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = 1;
    // Never raycast: pointer events are handled by a separate invisible sphere.
    mesh.raycast = () => undefined;
    globe.add(mesh);

    const update = () => {
      const { lat, lng } = sunPosition(new Date());
      const { x, y, z } = globe.getCoords(lat, lng);
      material.uniforms.uSun!.value.set(x, y, z).normalize();
    };
    update();
    const timer = setInterval(update, UPDATE_MS);

    return () => {
      clearInterval(timer);
      globe.remove(mesh);
      geometry.dispose();
      material.dispose();
      mask.dispose();
    };
  }, [globe, mask]);

  return null;
}
