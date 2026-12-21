"use client";

// Selective bloom: only arcs and rings are rendered into the bloom pass, everything else is
// painted black there, so the continents and the atmosphere stay soft.

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import {
  MeshBasicMaterial,
  ShaderMaterial,
  Vector2,
  type Material,
  type Mesh,
  type Object3D,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

const GLOWING = new Set(["arc", "ring"]);
const MIN_FPS = 40;
/** Frames are not counted while the scene settles after load. */
const WARMUP_MS = 3_000;
/** Consecutive slow seconds before bloom is given up on. */
const SLOW_SECONDS = 2;
const MAX_PIXEL_RATIO = 1.5;

const MIX_SHADER = {
  uniforms: { tDiffuse: { value: null }, tBloom: { value: null } },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform sampler2D tBloom;
    varying vec2 vUv;
    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      vec4 glow = texture2D(tBloom, vUv);
      float glowAlpha = clamp(max(glow.r, max(glow.g, glow.b)), 0.0, 1.0);
      gl_FragColor = vec4(base.rgb + glow.rgb, max(base.a, glowAlpha));
    }`,
};

function glows(object: Object3D): boolean {
  for (let node: Object3D | null = object; node; node = node.parent) {
    if (GLOWING.has((node as { __globeObjType?: string }).__globeObjType ?? "")) return true;
  }
  return false;
}

/**
 * Takes over rendering. With `enabled` off it draws the plain scene, so turning bloom off
 * (on mobile, or when the frame rate drops) leaves nothing else to change.
 */
export function Bloom({ enabled, onSlow }: { enabled: boolean; onSlow: () => void }) {
  const { gl, scene, camera, size } = useThree();
  const parts = useRef<{
    bloom: EffectComposer;
    final: EffectComposer;
    mix: ShaderPass;
  } | null>(null);
  const dark = useRef(new MeshBasicMaterial({ color: 0x000000 }));
  const swapped = useRef(new Map<Mesh, Material | Material[]>());
  const fps = useRef({ frames: 0, since: 0, slow: 0, started: 0 });

  useEffect(() => {
    if (!enabled) return;
    const ratio = Math.min(gl.getPixelRatio(), MAX_PIXEL_RATIO);

    const bloom = new EffectComposer(gl);
    bloom.renderToScreen = false;
    bloom.setPixelRatio(ratio);
    bloom.addPass(new RenderPass(scene, camera));
    bloom.addPass(new UnrealBloomPass(new Vector2(size.width, size.height), 0.6, 0.4, 0.1));

    const final = new EffectComposer(gl);
    final.setPixelRatio(ratio);
    final.addPass(new RenderPass(scene, camera));
    const mix = new ShaderPass(new ShaderMaterial(MIX_SHADER), "tDiffuse");
    final.addPass(mix);
    final.addPass(new OutputPass());

    bloom.setSize(size.width, size.height);
    final.setSize(size.width, size.height);
    parts.current = { bloom, final, mix };
    fps.current = { frames: 0, since: 0, slow: 0, started: performance.now() };

    return () => {
      parts.current = null;
      bloom.dispose();
      final.dispose();
      mix.dispose();
    };
  }, [enabled, gl, scene, camera, size.width, size.height]);

  useEffect(() => {
    const material = dark.current;
    return () => material.dispose();
  }, []);

  useFrame(() => {
    const composers = parts.current;
    if (!enabled || !composers) {
      gl.render(scene, camera);
      return;
    }

    // Everything that should not glow is painted black for the bloom pass.
    const originals = swapped.current;
    scene.traverse((object) => {
      const mesh = object as Mesh;
      if (mesh.isMesh && mesh.visible && !glows(mesh)) {
        originals.set(mesh, mesh.material);
        mesh.material = dark.current;
      }
    });
    composers.bloom.render();
    for (const [mesh, material] of originals) mesh.material = material;
    originals.clear();

    composers.mix.uniforms.tBloom!.value = composers.bloom.readBuffer.texture;
    composers.final.render();

    const now = performance.now();
    const stats = fps.current;
    if (now - stats.started < WARMUP_MS) return;
    if (stats.since === 0) stats.since = now;
    stats.frames++;
    if (now - stats.since >= 1_000) {
      const rate = (stats.frames * 1_000) / (now - stats.since);
      // A long gap means the tab was in the background, not that the scene is slow.
      const resumed = now - stats.since > 2_500;
      stats.slow = !resumed && rate < MIN_FPS ? stats.slow + 1 : 0;
      stats.frames = 0;
      stats.since = now;
      if (stats.slow >= SLOW_SECONDS) onSlow();
    }
  }, 1);

  return null;
}
