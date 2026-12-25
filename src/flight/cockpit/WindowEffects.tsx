"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Color, type Mesh, type PerspectiveCamera, ShaderMaterial } from "three";
import { useDispose } from "../dispose";
import { noiseGLSL } from "../shaders/noise";

const DISTANCE = 4;

/** `veil`: the color of the clouds, whatever its brightness. */
export type WindowState = { cloud: number; veil: Color; heat: number; tint: number };

/**
 * What happens just outside the canopy: clouds in the world's own colors
 * rushing past during entry and departure (they also hide the switch between
 * space and the surface), heat glowing at the window edges, and the sun-tint
 * the glass takes near the sun.
 * Drawn on a sheet beyond the cockpit, so the cockpit stays in front of it.
 */
export function WindowEffects({ state }: { state: WindowState }) {
  const mesh = useRef<Mesh>(null);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uCloud: { value: 0 },
          uVeil: { value: new Color() },
          uHeat: { value: 0 },
          uTint: { value: 0 },
          uAspect: { value: 1 },
          uTintColor: { value: new Color("#2a1406") },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          ${noiseGLSL}
          varying vec2 vUv;
          uniform float uTime, uCloud, uHeat, uTint, uAspect;
          uniform vec3 uTintColor, uVeil;
          void main() {
            vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
            float r = length(p);
            // Clouds stream outward from ahead, as the ship flies into them.
            float z = uTime * 0.9;
            vec2 q = p / (0.25 + r);
            float n = fbm(vec3(q * 2.2, z));
            float wisps = fbm(vec3(q * 5.0 + 3.1, z * 1.6));
            float density = smoothstep(1.0 - uCloud * 1.15, 1.25 - uCloud * 0.9, n * 0.75 + wisps * 0.35 + uCloud * 0.35);
            // Lit from within, and paler where it is thin.
            vec3 cloud = mix(uVeil * 0.34, mix(uVeil, vec3(1.0), 0.18) * 0.72, wisps);
            float a = density * smoothstep(0.0, 0.15, uCloud);
            // Heat: an orange glow creeping in from the edges of the window.
            vec2 e = abs(vUv - 0.5) * 2.0;
            float edge = smoothstep(0.45, 1.0, max(e.x, e.y * 0.9));
            float flicker = 0.75 + 0.25 * valueNoise(vec3(p * 6.0, uTime * 4.0));
            vec3 heat = vec3(1.0, 0.42, 0.12) * edge * flicker * uHeat * 1.6;
            vec3 color = cloud * a + heat;
            float alpha = max(a, uTint * 0.5);
            color = mix(color, uTintColor, uTint * 0.5 * (1.0 - a));
            gl_FragColor = vec4(color, alpha + length(heat) * 0.3);
          }`,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  useDispose(material);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;

  useFrame((frame) => {
    const u = material.uniforms;
    u.uTime.value = frame.clock.elapsedTime;
    u.uCloud.value = state.cloud;
    const { r, g, b } = state.veil;
    u.uVeil.value.copy(state.veil).multiplyScalar(1 / Math.max(r, g, b));
    u.uHeat.value = state.heat;
    u.uTint.value = state.tint;
    // Straight ahead may be off the middle of the screen (cockpit/seat.ts): the sheet still reaches every edge.
    const { offsetX = 0, offsetY = 0, fullWidth = 1, fullHeight = 1 } = camera.view ?? {};
    const height = 2 * DISTANCE * Math.tan((camera.fov * Math.PI) / 360) * 1.1;
    const across = height * camera.aspect * (1 + (2 * Math.abs(offsetX)) / fullWidth);
    const down = height * (1 + (2 * Math.abs(offsetY)) / fullHeight);
    u.uAspect.value = across / down;
    mesh.current?.scale.set(across, down, 1);
    if (mesh.current) mesh.current.visible = state.cloud > 0.001 || state.heat > 0.001 || state.tint > 0.001;
  });

  return (
    <mesh ref={mesh} position={[0, 0, -DISTANCE]} material={material} renderOrder={5}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  );
}
