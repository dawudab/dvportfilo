"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { AdditiveBlending, BackSide, Color, DataTexture, DoubleSide, ShaderMaterial, type Texture, type Vector3 } from "three";
import { useDispose } from "../dispose";
import { towardSun } from "../layout";
import { noiseGLSL } from "../shaders/noise";

/** How a planet looks from space. Each world defines one. */
export type PlanetLook = {
  seed: number;
  /** 0..1: how much of the surface is land. */
  land: number;
  ocean: [string, string];
  ground: [string, string];
  /** Night-side lights along coasts and in clusters, 0 for none. */
  cityLights: number;
  cityColor: string;
  clouds: number;
  atmosphere: string;
  /** 0..1: lightning flickering inside the clouds. */
  storm?: number;
  /** A ring system, in planet radii, tilted by `tilt` radians. */
  rings?: { inner: number; outer: number; color: string; tilt: number };
};

/** A planet's surface maps, as names in its world's files and as loaded textures. */
export type PlanetMapNames = { day: string; night: string; clouds: string };
export type PlanetMaps = Record<keyof PlanetMapNames, Texture>;

/** Bound until a planet's maps arrive. */
const NO_MAP = new DataTexture(new Uint8Array(4), 1, 1);
NO_MAP.needsUpdate = true;

/**
 * A planet lit by the sun, with its own continents, seas, cloud cover,
 * night lights and a thin atmosphere that glows brightest at the lit rim.
 * Its generated look gives way to real maps once they have loaded.
 * Selecting it flies there.
 */
export function Planet({ radius, position, look, maps, onSelect }: { radius: number; position: Vector3; look: PlanetLook; maps?: PlanetMaps | null; onSelect: () => void }) {
  const sun = useMemo(() => towardSun(position), [position]);
  const surface = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: {
          uSun: { value: sun },
          uTime: { value: 0 },
          uSeed: { value: look.seed },
          uLand: { value: look.land },
          uOceanDeep: { value: new Color(look.ocean[0]) },
          uOceanShallow: { value: new Color(look.ocean[1]) },
          uGroundLow: { value: new Color(look.ground[0]) },
          uGroundHigh: { value: new Color(look.ground[1]) },
          uCity: { value: look.cityLights },
          uCityColor: { value: new Color(look.cityColor) },
          uClouds: { value: look.clouds },
          uStorm: { value: look.storm ?? 0 },
          uMaps: { value: 0 },
          uDay: { value: NO_MAP },
          uNight: { value: NO_MAP },
          uCloudMap: { value: NO_MAP },
        },
        vertexShader: /* glsl */ `
          varying vec3 vObj;
          varying vec3 vNormalW;
          varying vec3 vPosW;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vObj = normalize(position);
            vNormalW = normalize(mat3(modelMatrix) * normal);
            vec4 w = modelMatrix * vec4(position, 1.0);
            vPosW = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          ${noiseGLSL}
          varying vec3 vObj;
          varying vec3 vNormalW;
          varying vec3 vPosW;
          varying vec2 vUv;
          uniform vec3 uSun;
          uniform float uTime, uSeed, uLand, uCity, uClouds, uStorm, uMaps;
          uniform vec3 uOceanDeep, uOceanShallow, uGroundLow, uGroundHigh, uCityColor;
          uniform sampler2D uDay, uNight, uCloudMap;
          void main() {
            vec3 p = vObj * 1.9 + uSeed;
            float h = fbm(p + 0.35 * vec3(fbm(p * 1.7), fbm(p * 1.7 + 4.1), 0.0));
            float sea = 1.0 - uLand;
            float landMask = smoothstep(sea - 0.004, sea + 0.004, h);
            float coast = 1.0 - smoothstep(0.0, 0.035, abs(h - sea));
            float detail = fbm(vObj * 22.0 + uSeed);

            vec3 ocean = mix(uOceanDeep, uOceanShallow, smoothstep(sea - 0.07, sea, h) * 0.8 + detail * 0.15);
            float altitude = smoothstep(sea, sea + 0.22, h);
            vec3 ground = mix(uGroundLow, uGroundHigh, altitude * 0.75 + detail * 0.45);
            // Bare rock and snow on the highest ground.
            ground = mix(ground, vec3(0.55, 0.53, 0.5), smoothstep(0.72, 0.95, altitude + detail * 0.2) * 0.6);
            vec3 albedo = mix(ocean, ground, landMask);
            // The real maps: water told from land by its blue, clouds drifting slowly over them.
            vec3 dayMap = texture2D(uDay, vUv).rgb;
            float water = smoothstep(0.004, 0.03, dayMap.b - max(dayMap.r, dayMap.g));
            albedo = mix(albedo, dayMap, uMaps);
            landMask = mix(landMask, 1.0 - water, uMaps);
            coast *= 1.0 - uMaps;

            vec3 n = normalize(vNormalW);
            vec3 v = normalize(cameraPosition - vPosW);
            float lambert = dot(n, uSun);
            float day = smoothstep(-0.08, 0.35, lambert);

            // Clouds drift slowly and shade what is under them.
            float c = smoothstep(0.52, 0.78, fbm(vObj * 3.4 + vec3(uTime * 0.004, 0.0, uSeed))) * uClouds;
            c = mix(c, texture2D(uCloudMap, vUv + vec2(uTime * 0.0004, 0.0)).r * 0.9, uMaps);
            vec3 color = albedo * (0.07 + max(lambert, 0.0) * 0.95);
            float spec = pow(max(dot(reflect(-uSun, n), v), 0.0), 60.0) * (1.0 - landMask) * (1.0 - c);
            color += vec3(1.0, 0.86, 0.7) * spec * 0.9 * day;
            // A warm band where day turns to night.
            color += albedo * vec3(0.9, 0.35, 0.12) * exp(-pow((lambert - 0.04) * 14.0, 2.0)) * 0.35;

            // Night lights: clustered, densest along the coasts.
            float cluster = smoothstep(0.45, 0.75, fbm(vObj * 7.0 + uSeed * 2.0));
            // Individual lights where they are big enough to see; their average glow where they are not.
            float g = valueNoise(vObj * 260.0);
            float crisp = smoothstep(0.62, 0.7, g);
            float aa = clamp(1.0 - length(fwidth(vObj * 260.0)) * 1.5, 0.0, 1.0);
            float grain = mix(0.02, crisp, aa);
            float night = 1.0 - smoothstep(-0.25, 0.05, lambert);
            float lights = landMask * grain * (cluster * 1.2 + coast * cluster * 1.5 + coast * 0.25) * uCity * night;
            lights = mix(lights, dot(texture2D(uNight, vUv).rgb, vec3(0.33)) * uCity * night * 1.4, uMaps);
            color += uCityColor * lights * 1.6 * (1.0 - c * 0.85);

            color = mix(color, vec3(0.92, 0.94, 1.0) * (0.05 + max(lambert, 0.0) * 1.05), c * 0.9);

            // Lightning: brief flashes lighting cloud cells from inside, seen best on the night side.
            if (uStorm > 0.0) {
              vec3 cell = floor(vObj * 9.0);
              float beat = floor(uTime * 3.0 + hash13(cell) * 40.0);
              float flash = step(0.985, hash13(cell + beat)) * fract(-uTime * 3.0 - hash13(cell) * 40.0);
              color += vec3(0.75, 0.82, 1.0) * flash * c * uStorm * 2.5 * (1.0 - day * 0.7);
            }
            gl_FragColor = vec4(color, 1.0);
          }`,
      }),
    [look, sun],
  );

  const atmosphere = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uSun: { value: sun }, uColor: { value: new Color(look.atmosphere) }, uCenter: { value: position } },
        vertexShader: /* glsl */ `
          varying vec3 vNormalW;
          varying vec3 vPosW;
          void main() {
            vNormalW = normalize(mat3(modelMatrix) * normal);
            vec4 w = modelMatrix * vec4(position, 1.0);
            vPosW = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vNormalW;
          varying vec3 vPosW;
          uniform vec3 uSun, uColor, uCenter;
          void main() {
            vec3 v = normalize(cameraPosition - vPosW);
            vec3 n = normalize(vNormalW);
            // Brightest just outside the planet's edge, fading into space.
            float rim = pow(clamp(1.0 + dot(v, n), 0.0, 1.0), 2.2);
            rim *= smoothstep(1.0, 0.75, 1.0 + dot(v, n));
            float lit = smoothstep(-0.35, 0.6, dot(normalize(vPosW - uCenter), uSun));
            vec3 color = mix(vec3(1.0, 0.55, 0.3), uColor, smoothstep(-0.1, 0.5, dot(normalize(vPosW - uCenter), uSun)));
            gl_FragColor = vec4(color * rim * lit * 2.2, 1.0);
          }`,
        side: BackSide,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [look, position, sun],
  );
  const rings = useMemo(
    () =>
      look.rings &&
      new ShaderMaterial({
        uniforms: {
          uSun: { value: sun },
          uCenter: { value: position },
          uRadius: { value: radius },
          uInner: { value: look.rings.inner * radius },
          uOuter: { value: look.rings.outer * radius },
          uColor: { value: new Color(look.rings.color) },
        },
        vertexShader: /* glsl */ `
          varying vec3 vPosW;
          void main() {
            vec4 w = modelMatrix * vec4(position, 1.0);
            vPosW = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          ${noiseGLSL}
          varying vec3 vPosW;
          uniform vec3 uSun, uCenter, uColor;
          uniform float uRadius, uInner, uOuter;
          void main() {
            float r = length(vPosW - uCenter);
            float t = (r - uInner) / (uOuter - uInner);
            if (t < 0.0 || t > 1.0) discard;
            // Many fine bands of differing density, with a few clear gaps.
            float bands = valueNoise(vec3(t * 90.0, 0.0, 0.0)) * 0.6 + valueNoise(vec3(t * 340.0, 3.0, 0.0)) * 0.4;
            float gaps = smoothstep(0.02, 0.05, abs(t - 0.62)) * smoothstep(0.01, 0.03, abs(t - 0.31));
            float density = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.85, 1.0, t)) * (0.25 + bands * 0.75) * gaps;
            // The planet's shadow across the rings.
            vec3 toPoint = vPosW - uCenter;
            float along = dot(toPoint, uSun);
            float off = length(toPoint - uSun * along);
            float shadow = along < 0.0 ? smoothstep(uRadius * 0.97, uRadius * 1.03, off) : 1.0;
            gl_FragColor = vec4(uColor * (0.15 + 1.1 * shadow) * density, density * 0.85);
          }`,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    [look, position, radius, sun],
  );
  useDispose(surface, atmosphere, rings);

  useFrame((state, delta) => {
    const u = surface.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    if (maps) {
      u.uDay.value = maps.day;
      u.uNight.value = maps.night;
      u.uCloudMap.value = maps.clouds;
    }
    // Arriving maps fade in over a second; freed ones (phones) fade straight back.
    u.uMaps.value = maps ? Math.min(1, u.uMaps.value + delta) : 0;
    if (!maps) u.uDay.value = u.uNight.value = u.uCloudMap.value = NO_MAP;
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
        <sphereGeometry args={[radius, 160, 120]} />
      </mesh>
      <mesh material={atmosphere}>
        <sphereGeometry args={[radius * 1.045, 96, 64]} />
      </mesh>
      {rings && look.rings && (
        <mesh material={rings} rotation={[Math.PI / 2 - look.rings.tilt, 0, 0.35]}>
          <ringGeometry args={[look.rings.inner * radius, look.rings.outer * radius, 256, 1]} />
        </mesh>
      )}
    </group>
  );
}
