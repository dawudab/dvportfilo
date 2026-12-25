"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import { AdditiveBlending, BackSide, DoubleSide, Matrix3, Quaternion, ShaderMaterial, Vector3 } from "three";
import { useDispose } from "../dispose";
import { towardSun } from "../layout";
import { noiseVolume, volumeGLSL } from "../shaders/volume";
import { planetSurfaceGLSL, RINGS, ringGLSL, type PlanetSurface } from "./planetSurfaces";

/** How a planet looks from space. Each world defines one. */
export type PlanetLook = {
  surface: PlanetSurface;
  /** The color of its air, lit (values above 1 glow). */
  air: [number, number, number];
  /** Where it starts turning, in radians; it turns very slowly. */
  spin: number;
  /** A ring system around its equator. */
  rings?: boolean;
};

/** The planets' tilt against their orbits, in radians. */
const TILT = 0.35;
/** How fast planets turn, in radians a second. */
const TURN_RATE = 0.006;
/** The plane rings lie in, as its normal: tipped about 30° toward a ship arriving from the system's start, so they show open. */
const RING_NORMAL = new Vector3(0.12, 0.88, -0.46).normalize();
/** How far the glow of air reaches beyond the surface, in planet radii. */
const AIR_REACH = 1.25;

/** The turn from world space into the planet's own, which spins about its tilted axis. */
function spinMatrix(angle: number, target: Matrix3) {
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const ct = Math.cos(TILT);
  const st = Math.sin(TILT);
  return target.set(ca, 0, -sa, sa * st, ct, ca * st, sa * ct, -st, ca * ct);
}

/**
 * A planet lit by the sun: its surface drawn at every pixel from the noise
 * volume, relief lit by its bumps, night-side glow, clouds, and a rim of air
 * that glows beyond its edge, brightest toward the sun. Selecting it flies there.
 */
export function Planet({ radius, position, look, onSelect }: { radius: number; position: Vector3; look: PlanetLook; onSelect: () => void }) {
  const gl = useThree((s) => s.gl);
  const sun = useMemo(() => towardSun(position), [position]);
  const shared = useMemo(
    () => ({
      uVolume: { value: noiseVolume(gl) },
      uTime: { value: 0 },
      uSun: { value: sun },
      uCenter: { value: position },
      uRadius: { value: radius },
      uAir: { value: new Vector3(...look.air) },
      uRingNormal: { value: RING_NORMAL },
    }),
    [gl, sun, position, radius, look],
  );

  const surface = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { ...shared, uSpin: { value: spinMatrix(look.spin, new Matrix3()) }, uHasRings: { value: look.rings ? 1 : 0 } },
        vertexShader: /* glsl */ `
          varying vec3 vPosW;
          void main() {
            vec4 w = modelMatrix * vec4(position, 1.0);
            vPosW = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          ${volumeGLSL}
          ${planetSurfaceGLSL[look.surface]}
          ${ringGLSL}
          varying vec3 vPosW;
          uniform vec3 uSun, uCenter, uAir, uRingNormal;
          uniform mat3 uSpin;
          uniform float uHasRings;
          void main() {
            vec3 n = normalize(vPosW - uCenter);
            vec3 view = normalize(vPosW - cameraPosition);
            // Everything below happens in the planet's own turning space.
            vec3 p = uSpin * n;
            vec3 light = uSpin * uSun;
            vec3 albedo, glow;
            float bump, shine, cloud;
            surface(p, albedo, bump, shine, glow, cloud);
            // The relief, from the slope of the height, at the scale of a pixel.
            vec3 bumped = p;
            if (bump > 0.0) {
              float e = clamp(length(fwidth(p)) * 1.6, 0.0009, 0.012);
              float h0 = height(p);
              vec3 slope = (vec3(height(p + vec3(e, 0.0, 0.0)), height(p + vec3(0.0, e, 0.0)), height(p + vec3(0.0, 0.0, e))) - h0) / e;
              bumped = normalize(p - bump * (slope - dot(slope, p) * p));
            }
            float facing = dot(p, light);
            float lit = dot(bumped, light);
            float day = smoothstep(-0.10, 0.22, facing);
            // Sunlight reddens where it crosses the most air, near the line between day and night.
            vec3 sunlight = mix(vec3(1.25, 0.42, 0.16), vec3(1.15, 1.08, 1.0), smoothstep(-0.02, 0.38, facing));
            float ringShade = 1.0;
            if (uHasRings > 0.5) {
              float along = -dot(n, uRingNormal) / dot(uSun, uRingNormal);
              if (along > 0.0) ringShade = 1.0 - 0.8 * ring(length(n + uSun * along)).x;
            }
            vec3 color = albedo * sunlight * max(lit, 0.0) * day * 1.75 * ringShade * cloudShadow(p, light);
            color += albedo * uAir * 0.02;
            if (shine > 0.0) {
              vec3 halfway = normalize(light - uSpin * view);
              color += sunlight * pow(max(dot(bumped, halfway), 0.0), 90.0) * shine * 1.7 * day * (1.0 - cloud);
            }
            color += glow * (1.0 - smoothstep(-0.12, 0.10, facing)) * (1.0 - cloud * 0.8);
            color = mix(color, sunlight * CLOUD_TINT * (max(facing + 0.04, 0.0) * (1.05 + 0.35 * lit) + 0.004), cloud * 0.93);
            color += flashes(p, cloud);
            // Air, seen edge-on toward the rim.
            float rim = pow(1.0 - max(dot(n, -view), 0.0), 3.2);
            color = mix(color, uAir * sunlight * max(facing + 0.12, 0.0), clamp01(rim * 0.9 + 0.03));
            gl_FragColor = vec4(color, 1.0);
          }`,
      }),
    [shared, look],
  );

  // The glow of air beyond the planet's edge: drawn on a shell around it, from the ray's closest approach.
  const air = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: shared,
        vertexShader: /* glsl */ `
          varying vec3 vPosW;
          void main() {
            vec4 w = modelMatrix * vec4(position, 1.0);
            vPosW = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vPosW;
          uniform vec3 uSun, uCenter, uAir;
          uniform float uRadius;
          void main() {
            vec3 view = normalize(vPosW - cameraPosition);
            vec3 center = (uCenter - cameraPosition) / uRadius;
            float along = dot(view, center);
            if (along < 0.0) discard;
            float miss = sqrt(max(dot(center, center) - along * along, 0.0));
            float above = max(miss - 1.0, 0.0);
            vec3 nearest = (view * along - center) / max(miss, 1e-4);
            float toSun = dot(nearest, uSun);
            float forward = pow(max(dot(view, uSun), 0.0), 10.0);
            float thickness = (exp(-above * 62.0) * 0.80 + exp(-above * 17.0) * 0.10) * smoothstep(${(AIR_REACH - 1).toFixed(2)}, 0.15, above);
            vec3 tint = mix(vec3(1.4, 0.55, 0.22) * (0.5 + 0.5 * uAir), uAir * 1.3, smoothstep(-0.12, 0.35, toSun));
            gl_FragColor = vec4(tint * thickness * (smoothstep(-0.42, 0.45, toSun) + forward * 2.0 * smoothstep(-0.9, 0.3, toSun)), 1.0);
          }`,
        side: BackSide,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [shared],
  );

  const rings = useMemo(
    () =>
      look.rings
        ? new ShaderMaterial({
            uniforms: shared,
            vertexShader: /* glsl */ `
              varying vec3 vPosW;
              void main() {
                vec4 w = modelMatrix * vec4(position, 1.0);
                vPosW = w.xyz;
                gl_Position = projectionMatrix * viewMatrix * w;
              }`,
            fragmentShader: /* glsl */ `
              ${volumeGLSL}
              ${ringGLSL}
              varying vec3 vPosW;
              uniform vec3 uSun, uCenter, uRingNormal;
              uniform float uRadius;
              void main() {
                vec3 fromCenter = (vPosW - uCenter) / uRadius;
                vec2 band = ring(length(fromCenter));
                if (band.x < 0.001) discard;
                // The planet's shadow across the rings.
                float along = dot(fromCenter, uSun);
                float off = length(fromCenter - uSun * along);
                float shadow = along < 0.0 ? smoothstep(0.985, 1.02, off) : 1.0;
                vec3 view = normalize(vPosW - cameraPosition);
                vec3 color = mix(vec3(0.16, 0.19, 0.26), vec3(0.62, 0.56, 0.48), band.y * band.y) * (0.25 + 1.3 * abs(dot(uRingNormal, uSun))) * (shadow + 0.012);
                color += vec3(1.0, 0.9, 0.8) * pow(max(dot(view, uSun), 0.0), 12.0) * shadow;
                gl_FragColor = vec4(color, band.x * 0.92);
              }`,
            transparent: true,
            depthWrite: false,
            side: DoubleSide,
          })
        : null,
    [shared, look],
  );
  useDispose(surface, air, rings);

  const ringTurn = useMemo(() => new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), RING_NORMAL), []);

  useFrame((state) => {
    const time = state.clock.elapsedTime;
    shared.uTime.value = time;
    spinMatrix(look.spin + time * TURN_RATE, surface.uniforms.uSpin.value);
  });

  return (
    <group position={position}>
      <mesh
        material={surface}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        onPointerOver={() => (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <sphereGeometry args={[radius, 128, 96]} />
      </mesh>
      <mesh material={air}>
        <sphereGeometry args={[radius * AIR_REACH, 96, 64]} />
      </mesh>
      {rings && (
        <mesh material={rings} quaternion={ringTurn}>
          <ringGeometry args={[radius * RINGS.inner, radius * RINGS.outer, 256, 1]} />
        </mesh>
      )}
    </group>
  );
}
