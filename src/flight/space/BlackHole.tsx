"use client";

import { Billboard } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { ShaderMaterial } from "three";
import { useDispose } from "../dispose";
import { BLACK_HOLE_POSITION } from "../layout";
import { noiseGLSL } from "../shaders/noise";

const SIZE = 26000;

/**
 * The black hole beyond the sun: a black horizon ringed by a thin band of
 * light, a glowing disc of matter seen almost edge-on, the far side of that
 * disc bent up over the top, and the stars behind it pulled out of place.
 */
export function BlackHole() {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          ${noiseGLSL}
          varying vec2 vUv;
          uniform float uTime;
          const float RH = 0.09;
          vec3 stars(vec2 s) {
            vec3 c = vec3(0.0);
            for (int k = 0; k < 2; k++) {
              float scale = k == 0 ? 90.0 : 210.0;
              vec2 g = s * scale;
              vec2 id = floor(g);
              float h = hash13(vec3(id, float(k) * 17.0));
              vec2 offset = vec2(hash13(vec3(id, 3.0)), hash13(vec3(id, 5.0))) - 0.5;
              float star = step(0.975, h) * smoothstep(0.22, 0.0, length(fract(g) - 0.5 - offset * 0.5));
              c += mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.85, 0.7), h) * star * (k == 0 ? 1.0 : 0.6);
            }
            return c;
          }
          // pow() of a negative number has no answer on some phones.
          float squared(float v) { return v * v; }
          vec3 disc(float r, float angle, float side) {
            // Hot near the inside, fading out; brighter where it turns toward the ship.
            float band = smoothstep(RH * 1.6, RH * 2.0, r) * (1.0 - smoothstep(RH * 3.2, RH * 5.5, r));
            float streaks = 0.55 + 0.45 * fbm(vec3(angle * 2.0 - uTime * 0.25 / max(r, RH), r * 40.0, 1.0));
            float beam = 0.6 + 0.8 * smoothstep(-1.0, 1.0, side);
            vec3 hot = mix(vec3(1.0, 0.55, 0.22), vec3(1.0, 0.92, 0.8), smoothstep(RH * 3.0, RH * 1.8, r));
            return hot * band * streaks * beam * 2.2;
          }
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float d = length(p);
            vec2 dir = p / max(d, 1e-4);
            // Light from behind is bent around the hole: each pixel sees the sky from further out.
            float bend = RH * RH * 1.8 / max(d, RH);
            vec3 color = stars(dir * (d + bend * 3.0)) * smoothstep(RH * 1.05, RH * 1.6, d);
            // The disc, seen nearly edge-on.
            vec2 q = vec2(p.x, p.y / 0.16);
            float rd = length(q);
            float side = -p.x / max(rd, 1e-4);
            vec3 front = disc(rd, atan(q.y, q.x), side) * step(p.y, 0.0);
            vec3 back = disc(rd, atan(q.y, q.x), side) * step(0.0, p.y) * step(RH, d);
            // The disc's far side, lifted over the top of the hole (and faintly under it).
            float arc = exp(-squared((d - RH * 1.75) / 0.018)) * (0.35 + 0.65 * smoothstep(-0.2, 0.9, dir.y));
            vec3 halo = vec3(1.0, 0.7, 0.4) * arc * (0.6 + 0.4 * fbm(vec3(dir * 4.0, uTime * 0.1))) * 1.6;
            // The photon ring: a thin line of light right at the edge.
            vec3 ring = vec3(1.0, 0.86, 0.7) * exp(-squared((d - RH * 1.08) / 0.0035)) * 1.5;
            color = color + back + halo + ring;
            color *= step(RH, d);
            color += front;
            float alpha = 1.0 - smoothstep(0.3, 0.62, d);
            gl_FragColor = vec4(color, max(alpha, length(front)));
          }`,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  useDispose(material);
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });
  return (
    <Billboard position={BLACK_HOLE_POSITION}>
      <mesh material={material} renderOrder={-4}>
        <planeGeometry args={[SIZE, SIZE]} />
      </mesh>
    </Billboard>
  );
}
