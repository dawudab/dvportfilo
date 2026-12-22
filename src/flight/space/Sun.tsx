"use client";

import { Billboard } from "@react-three/drei";
import { useMemo } from "react";
import { AdditiveBlending, Color, ShaderMaterial } from "three";
import { palette, SUN_DIRECTION, SUN_DISTANCE } from "../palette";

/** The system's star: a bright core and a soft corona, always facing the ship. */
export function Sun({ size = 3400 }: { size?: number }) {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uCore: { value: new Color(palette.sunCore) }, uWarm: { value: new Color(palette.sunWarm) } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          uniform vec3 uCore;
          uniform vec3 uWarm;
          void main() {
            float d = length(vUv - 0.5) * 2.0;
            float disc = smoothstep(0.06, 0.05, d);
            float corona = exp(-d * 10.0) * 1.6 + exp(-d * 3.0) * 0.3;
            // Fades fully to black before the edge of the square it is drawn on.
            vec3 color = (uCore * disc * 3.0 + mix(uWarm, uCore, exp(-d * 14.0)) * corona) * smoothstep(1.0, 0.7, d);
            gl_FragColor = vec4(color, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );
  const position = SUN_DIRECTION.clone().multiplyScalar(SUN_DISTANCE);
  return (
    <Billboard position={position}>
      <mesh material={material} renderOrder={-5}>
        <planeGeometry args={[size, size]} />
      </mesh>
    </Billboard>
  );
}
