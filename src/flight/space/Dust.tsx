"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial, Vector3 } from "three";
import { useDispose } from "../dispose";
import { seeded } from "../random";

const SPAN = 60;
/** Faster than this, the dust can't keep up: it is drawn as streaks instead. */
const MAX_DRIFT = 40;

const wrapGLSL = /* glsl */ `
  uniform vec3 uOffset;
  uniform vec3 uCamera;
  vec3 wrapped(vec3 p) {
    return mod(p - uOffset - uCamera + ${SPAN / 2}.0, ${SPAN}.0) - ${SPAN / 2}.0 + uCamera;
  }
  float fade(float dist) {
    return smoothstep(2.0, 6.0, dist) * (1.0 - smoothstep(18.0, 30.0, dist));
  }
`;

/**
 * Fine dust around the ship, catching the sunlight. Drifting slowly it gives
 * the empty view depth; at speed it stretches into streaks along the line of
 * flight.
 */
export function Dust({ count = 500, speed }: { count?: number; speed: { velocity: Vector3; warm: number } }) {
  const camera = useThree((s) => s.camera);
  const pixelRatio = useThree((s) => s.viewport.dpr);

  const { points, lines } = useMemo(() => {
    const random = seeded(11);
    const positions = new Float32Array(count * 3).map(() => (random() - 0.5) * SPAN);
    const points = new BufferGeometry();
    points.setAttribute("position", new BufferAttribute(positions, 3));
    // Each streak: the same point twice, the second marked as its tail.
    const doubled = new Float32Array(count * 6);
    const tail = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      doubled.set(positions.subarray(i * 3, i * 3 + 3), i * 6);
      doubled.set(positions.subarray(i * 3, i * 3 + 3), i * 6 + 3);
      tail[i * 2 + 1] = 1;
    }
    const lines = new BufferGeometry();
    lines.setAttribute("position", new BufferAttribute(doubled, 3));
    lines.setAttribute("aTail", new BufferAttribute(tail, 1));
    return { points, lines };
  }, [count]);

  const uniforms = useMemo(
    () => ({ uOffset: { value: new Vector3() }, uCamera: { value: new Vector3() }, uPixelRatio: { value: pixelRatio }, uStreak: { value: new Vector3() }, uWarm: { value: 0 } }),
    [pixelRatio],
  );

  const pointMaterial = useMemo(
    () =>
      new ShaderMaterial({
        uniforms,
        vertexShader: /* glsl */ `
          ${wrapGLSL}
          uniform float uPixelRatio;
          varying float vFade;
          void main() {
            vec4 mv = modelViewMatrix * vec4(wrapped(position), 1.0);
            vFade = fade(-mv.z);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp(40.0 / -mv.z, 1.0, 4.0) * uPixelRatio;
          }`,
        fragmentShader: /* glsl */ `
          varying float vFade;
          uniform float uWarm;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            vec3 color = mix(vec3(1.0, 0.86, 0.72), vec3(1.0, 0.6, 0.3), uWarm);
            gl_FragColor = vec4(color * smoothstep(1.0, 0.0, d) * vFade * (0.5 + uWarm), 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [uniforms],
  );

  const lineMaterial = useMemo(
    () =>
      new ShaderMaterial({
        uniforms,
        vertexShader: /* glsl */ `
          ${wrapGLSL}
          uniform vec3 uStreak;
          attribute float aTail;
          varying float vFade;
          varying float vTail;
          void main() {
            vec3 p = wrapped(position) - uStreak * aTail;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            vFade = fade(-mv.z);
            vTail = aTail;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          varying float vFade;
          varying float vTail;
          uniform vec3 uStreak;
          uniform float uWarm;
          void main() {
            vec3 color = mix(vec3(0.85, 0.92, 1.0), vec3(1.0, 0.65, 0.35), uWarm);
            float strength = clamp(length(uStreak) / 4.0, 0.0, 1.0);
            gl_FragColor = vec4(color * vFade * (1.0 - vTail) * strength * 0.7, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [uniforms],
  );
  useDispose(points, lines, pointMaterial, lineMaterial);

  const step = useMemo(() => new Vector3(), []);
  useFrame((_, delta) => {
    const v = speed.velocity;
    const length = v.length();
    // The dust drifts slowly on its own, plus the ship's motion up to what can still be followed.
    step.set(-0.25, -0.08, 0.6).multiplyScalar(delta);
    if (length > 0) step.addScaledVector(v, (Math.min(length, MAX_DRIFT) / length) * delta);
    uniforms.uOffset.value.add(step);
    uniforms.uCamera.value.copy(camera.position);
    uniforms.uStreak.value.copy(v).multiplyScalar(length > 0 ? Math.min(6, length / 300) / length : 0);
    uniforms.uWarm.value = speed.warm;
  });

  return (
    <>
      <points geometry={points} material={pointMaterial} frustumCulled={false} />
      <lineSegments geometry={lines} material={lineMaterial} frustumCulled={false} />
    </>
  );
}
