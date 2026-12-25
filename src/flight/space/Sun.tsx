"use client";

import { Billboard } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import { AdditiveBlending, ShaderMaterial } from "three";
import { useDispose } from "../dispose";
import { SUN_POSITION, SUN_SIZE, sunCloseness } from "../layout";
import { noiseVolume, volumeGLSL } from "../shaders/volume";

/** The disc's radius, as a share of the square it is drawn on (center to edge is 1). */
const DISC = 0.055;

/**
 * The system's star, always facing the ship: a churning surface with dark
 * spots and bright filaments, and a corona of streamers reaching far out.
 * Close to it, the corona draws in and dims so the view stays readable.
 */
export function Sun() {
  const gl = useThree((s) => s.gl);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uVolume: { value: noiseVolume(gl) }, uTime: { value: 0 }, uNear: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          ${volumeGLSL}
          varying vec2 vUv;
          uniform float uNear;
          const float DISC = ${DISC.toFixed(3)};
          void main() {
            vec2 q = (vUv - 0.5) * 2.0 / DISC;
            // Distance from the center, in the disc's radii.
            float x = length(q);
            float cover = smoothstep(1.0 + fwidth(x), 1.0 - fwidth(x), x);
            vec3 color = vec3(0.0);
            if (cover > 0.0) {
              // The surface as a sphere facing the ship.
              vec3 p = vec3(q, sqrt(max(0.0, 1.0 - dot(q, q))));
              vec3 w = warp(p * 1.3 + vec3(0.0, uTime * 0.004, 0.0));
              float granules = fractal(p * 2.3 + w * 0.16 + vec3(uTime * 0.003)) + 0.5 * fractal(p * 9.0 + w * 0.35 - vec3(0.0, uTime * 0.01, 0.0)) + 0.3 * (1.0 - texture(uVolume, p * 13.0 + w * 0.2).b * 1.6);
              float spots = smoothstep(0.36, 0.60, fractal(p * 0.75 + w * 0.12 + 0.3));
              color = mix(vec3(0.62, 0.085, 0.008), vec3(1.75, 0.72, 0.16), clamp01(0.42 + granules * 1.05)) * (0.30 + 0.78 * pow(p.z, 0.6));
              color = mix(color, vec3(0.12, 0.014, 0.003), spots * 0.85);
              float filaments = pow(1.0 - abs(fractal(p * 1.6 + w * 0.4 + vec3(0.0, uTime * 0.006, 0.0))), 14.0);
              color += vec3(2.2, 1.0, 0.25) * filaments * 0.42;
            }
            // The corona: streamers that drift outward, fading with distance.
            vec3 around = vec3(normalize(q + 1e-4), 0.0);
            float streamers = fractal(around * 1.1 + vec3(0.0, 0.0, uTime * 0.004 - x * 0.10)) + 0.5 * fractal(around * 4.0 + vec3(uTime * 0.006 - x * 0.2));
            float corona = exp(-(x - 1.0) * 3.0) * (0.75 + 0.9 * streamers) + 0.22 / (x * x * x) * (0.8 + streamers * 0.6);
            float reach = mix(14.5, 4.4, uNear);
            vec3 halo = (vec3(1.7, 0.55, 0.13) * max(corona, 0.0) + vec3(1.0, 0.45, 0.16) * 0.09 / (x * x)) * mix(1.0, 0.42, uNear);
            halo *= smoothstep(reach, reach * 0.45, x);
            gl_FragColor = vec4(color * cover + halo * mix(1.0, 0.15, cover), 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [gl],
  );
  useDispose(material);
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uNear.value = sunCloseness(state.camera.position);
  });
  return (
    <Billboard position={SUN_POSITION}>
      <mesh material={material} renderOrder={-5}>
        <planeGeometry args={[SUN_SIZE, SUN_SIZE]} />
      </mesh>
    </Billboard>
  );
}
