"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial, Vector3 } from "three";
import { useDispose } from "../dispose";
import { seeded } from "../random";

/** The fine dust close around the ship. */
const SPAN = 60;
/** Faster than this, the close dust can't keep up and only drifts. */
const MAX_DRIFT = 40;

/** The space the streaks fill around the ship: a few planets across, so they rush past at travel speed. */
const STREAK_SPAN = 5300;
/** How long each streak is: the distance covered in this many seconds, up to STREAK_LONGEST. */
const STREAK_TIME = 0.09;
const STREAK_LONGEST = 1000;
/** At this speed the streaks are fully bright; slower, they fade, and below a crawl they go. */
const STREAK_FULL_SPEED = 9500;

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
 * Space rushing past. Fine dust drifts close around the ship, catching the
 * sunlight, so even a still view has depth; under way, streaks of light pour
 * past, longer and brighter the faster the ship flies.
 */
export function Dust({ count = 500, speed }: { count?: number; speed: { velocity: Vector3; warm: number } }) {
  const camera = useThree((s) => s.camera);
  const pixelRatio = useThree((s) => s.viewport.dpr);

  const { points, lines } = useMemo(() => {
    const random = seeded(11);
    const points = new BufferGeometry();
    points.setAttribute("position", new BufferAttribute(new Float32Array(count * 3).map(() => (random() - 0.5) * SPAN), 3));
    // Each streak: the same point (0..1 in its box) twice, the second marked as its tail.
    const streaks = Math.round(count * 0.85);
    const doubled = new Float32Array(streaks * 6);
    const tail = new Float32Array(streaks * 2);
    for (let i = 0; i < streaks; i++) {
      const at = [random(), random(), random()];
      doubled.set(at, i * 6);
      doubled.set(at, i * 6 + 3);
      tail[i * 2 + 1] = 1;
    }
    const lines = new BufferGeometry();
    lines.setAttribute("position", new BufferAttribute(doubled, 3));
    lines.setAttribute("aTail", new BufferAttribute(tail, 1));
    return { points, lines };
  }, [count]);

  const uniforms = useMemo(
    () => ({
      uOffset: { value: new Vector3() },
      uCamera: { value: new Vector3() },
      uPixelRatio: { value: pixelRatio },
      uStreak: { value: new Vector3() },
      uBright: { value: 0 },
      uWarm: { value: 0 },
    }),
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
          uniform vec3 uCamera;
          uniform vec3 uStreak;
          attribute float aTail;
          varying float vFade;
          const float SPAN = ${STREAK_SPAN.toFixed(1)};
          void main() {
            // Where the point sits around the ship, in a box that travels with it.
            vec3 around = mod(position * SPAN - uCamera, SPAN) - SPAN * 0.5;
            // The tail trails back toward where the ship came from.
            vec3 p = around + uStreak * aTail;
            float reach = length(around) / (SPAN * 0.5);
            vFade = (1.0 - smoothstep(0.5, 1.0, reach)) * smoothstep(0.03, 0.14, reach) * (1.0 - aTail * 0.85);
            gl_Position = projectionMatrix * viewMatrix * vec4(uCamera + p, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying float vFade;
          uniform float uBright;
          uniform float uWarm;
          void main() {
            vec3 color = mix(vec3(0.55, 0.62, 0.75), vec3(1.0, 0.62, 0.32), uWarm);
            gl_FragColor = vec4(color * uBright * vFade, 1.0);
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
    // The close dust drifts slowly on its own, plus the ship's motion up to what can still be followed.
    step.set(-0.25, -0.08, 0.6).multiplyScalar(delta);
    if (length > 0) step.addScaledVector(v, (Math.min(length, MAX_DRIFT) / length) * delta);
    uniforms.uOffset.value.add(step);
    uniforms.uCamera.value.copy(camera.position);
    uniforms.uStreak.value.copy(v).multiplyScalar(length > 0 ? Math.min(STREAK_TIME, STREAK_LONGEST / length) : 0);
    const bright = Math.min(1, length / STREAK_FULL_SPEED);
    uniforms.uBright.value = bright > 0.02 ? bright : 0;
    uniforms.uWarm.value = speed.warm;
  });

  return (
    <>
      <points geometry={points} material={pointMaterial} frustumCulled={false} />
      <lineSegments geometry={lines} material={lineMaterial} frustumCulled={false} />
    </>
  );
}
