"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { AdditiveBlending, BackSide, Color, ShaderMaterial, type Vector3 } from "three";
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
};

/**
 * A planet lit by the sun, with its own continents, seas, cloud cover,
 * night lights and a thin atmosphere that glows brightest at the lit rim.
 * Selecting it flies there.
 */
export function Planet({ radius, position, look, onSelect }: { radius: number; position: Vector3; look: PlanetLook; onSelect: () => void }) {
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
        },
        vertexShader: /* glsl */ `
          varying vec3 vObj;
          varying vec3 vNormalW;
          varying vec3 vPosW;
          void main() {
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
          uniform vec3 uSun;
          uniform float uTime, uSeed, uLand, uCity, uClouds;
          uniform vec3 uOceanDeep, uOceanShallow, uGroundLow, uGroundHigh, uCityColor;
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

            vec3 n = normalize(vNormalW);
            vec3 v = normalize(cameraPosition - vPosW);
            float lambert = dot(n, uSun);
            float day = smoothstep(-0.08, 0.35, lambert);

            // Clouds drift slowly and shade what is under them.
            float c = smoothstep(0.52, 0.78, fbm(vObj * 3.4 + vec3(uTime * 0.004, 0.0, uSeed))) * uClouds;
            vec3 color = albedo * (0.02 + max(lambert, 0.0) * 1.15);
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
            float lights = landMask * grain * (cluster * 1.2 + coast * cluster * 1.5 + coast * 0.25) * uCity * (1.0 - smoothstep(-0.25, 0.05, lambert));
            color += uCityColor * lights * 1.6 * (1.0 - c * 0.85);

            color = mix(color, vec3(0.92, 0.94, 1.0) * (0.015 + max(lambert, 0.0) * 1.05), c * 0.9);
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
  useDispose(surface, atmosphere);

  useFrame((state) => {
    surface.uniforms.uTime.value = state.clock.elapsedTime;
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
    </group>
  );
}
