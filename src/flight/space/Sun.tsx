"use client";

import { Billboard } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { AdditiveBlending, Color, DataTexture, ShaderMaterial, type Texture } from "three";
import { useDispose } from "../dispose";
import { SUN_POSITION, SUN_SIZE } from "../layout";
import { palette } from "../palette";
import { noiseGLSL } from "../shaders/noise";

const NO_MAP = new DataTexture(new Uint8Array(4), 1, 1);
NO_MAP.needsUpdate = true;

/**
 * The system's star, always facing the ship: a churning surface, arcs of
 * flame at its edge, and a corona that fills the view when the ship flies
 * close. Once space's files are in, its surface is the real map, turning.
 */
export function Sun({ map }: { map?: Texture }) {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uCore: { value: new Color(palette.sunCore) }, uWarm: { value: new Color(palette.sunWarm) }, uMap: { value: NO_MAP }, uMapShown: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          ${noiseGLSL}
          varying vec2 vUv;
          uniform float uTime;
          uniform vec3 uCore;
          uniform vec3 uWarm;
          uniform sampler2D uMap;
          uniform float uMapShown;
          const float R = 0.055;
          void main() {
            vec2 p = vUv - 0.5;
            float d = length(p) * 2.0;
            float angle = atan(p.y, p.x);
            // The surface: slowly boiling cells, darker toward the limb.
            vec3 s = vec3(p / R * 3.0, uTime * 0.05);
            float cells = fbm(s) * 0.6 + fbm(s * 2.7 + 5.0) * 0.4;
            float limb = sqrt(max(0.0, 1.0 - pow(d / R, 2.0)));
            float heat = smoothstep(0.25, 0.85, cells * 0.85 + limb * 0.35);
            vec3 surface = mix(vec3(1.25, 0.5, 0.14), vec3(1.7, 1.3, 0.9), heat) * (0.65 + 0.35 * limb);
            // The real surface: the disc as a sphere facing the ship, turning slowly.
            vec2 q = clamp(p / R, -1.0, 1.0);
            vec3 n = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q))));
            vec2 uv = vec2(atan(n.x, n.z) / 6.2831853 + 0.5 + uTime * 0.002, 0.5 - asin(n.y) / 3.1415927);
            vec3 real = texture2D(uMap, uv).rgb * vec3(2.3, 1.5, 0.95) * (0.6 + 0.4 * limb);
            surface = mix(surface, real, uMapShown);
            float disc = smoothstep(R, R - 0.002, d);
            // Arcs of flame just beyond the edge.
            float arcs = fbm(vec3(angle * 3.0, d * 18.0 - uTime * 0.08, uTime * 0.03));
            float flare = smoothstep(0.55, 0.85, arcs) * exp(-max(d - R, 0.0) * 60.0) * step(R, d);
            float corona = exp(-d * 10.0) * 1.6 + exp(-d * 3.0) * 0.3;
            vec3 color = surface * disc + (vec3(1.4, 0.55, 0.18) * 2.0 * flare + mix(uWarm, uCore, exp(-d * 14.0)) * corona) * (1.0 - disc);
            // Fades fully to black before the edge of the square it is drawn on.
            gl_FragColor = vec4(color * smoothstep(1.0, 0.7, d), 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );
  useDispose(material);
  useFrame((state, delta) => {
    const u = material.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uMap.value = map ?? NO_MAP;
    u.uMapShown.value = map ? Math.min(1, u.uMapShown.value + delta) : 0;
  });
  return (
    <Billboard position={SUN_POSITION}>
      <mesh material={material} renderOrder={-5}>
        <planeGeometry args={[SUN_SIZE, SUN_SIZE]} />
      </mesh>
    </Billboard>
  );
}
