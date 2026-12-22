"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial, Vector3 } from "three";
import { SUN_DIRECTION } from "../palette";
import { seeded } from "../random";

const SPAN = 60;

/** Fine dust drifting past the canopy, catching the sunlight. It gives the empty view depth. */
export function Dust({ count = 500 }: { count?: number }) {
  const camera = useThree((s) => s.camera);
  const pixelRatio = useThree((s) => s.viewport.dpr);
  const geometry = useMemo(() => {
    const random = seeded(11);
    const positions = new Float32Array(count * 3).map(() => (random() - 0.5) * SPAN);
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(positions, 3));
    return g;
  }, [count]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uCamera: { value: new Vector3() }, uSun: { value: SUN_DIRECTION }, uPixelRatio: { value: pixelRatio } },
        vertexShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uCamera;
          uniform float uPixelRatio;
          varying float vFade;
          void main() {
            // Drift slowly, and wrap around the ship so the dust never runs out.
            vec3 p = position + vec3(0.25, 0.08, -0.6) * uTime;
            p = mod(p - uCamera + ${SPAN / 2}.0, ${SPAN}.0) - ${SPAN / 2}.0 + uCamera;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            float dist = -mv.z;
            vFade = smoothstep(2.0, 6.0, dist) * (1.0 - smoothstep(18.0, 30.0, dist));
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp(40.0 / dist, 1.0, 4.0) * uPixelRatio;
          }`,
        fragmentShader: /* glsl */ `
          varying float vFade;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(vec3(1.0, 0.86, 0.72) * smoothstep(1.0, 0.0, d) * vFade * 0.5, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [pixelRatio],
  );
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uCamera.value.copy(camera.position);
  });
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
