"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { BackSide, type Color, DataTexture, FogExp2, type Group, type Material, type MeshStandardMaterial, type Object3D, ShaderMaterial, type Texture, type Vector3 } from "three";
import { useDispose } from "../dispose";
import { noiseGLSL } from "../shaders/noise";
import type { CategoryId } from "@/content/types";
import { assetEntry } from "./assets";

/**
 * Each world's light and air: where its sun sits, the haze that hides
 * distance, and the colors of its sky. Every custom material in a world
 * shares these, so fog and sky always agree.
 */
export type Atmosphere = {
  sun: Vector3;
  /** Haze away from the sun, and toward it. */
  hazeCool: Color;
  hazeWarm: Color;
  fogDensity: number;
  /** The sky overhead, partway up, and where the sun meets the horizon. */
  zenith: Color;
  upper: Color;
  sunset: Color;
};

export const atmosphereGLSL = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uHazeCool;
  uniform vec3 uHazeWarm;
  uniform float uFogDensity;
  uniform vec3 uZenith;
  uniform vec3 uUpper;
  uniform vec3 uSunset;
  vec3 hazeColor(vec3 dir) {
    float toSun = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0);
    return mix(uHazeCool, uHazeWarm, pow(toSun, 5.0) * 0.85);
  }
  vec3 applyFog(vec3 color, vec3 worldPos) {
    vec3 d = worldPos - cameraPosition;
    float dist = length(d);
    float f = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
    return mix(color, hazeColor(d / dist), f);
  }
  vec3 skyColor(vec3 dir) {
    float h = dir.y;
    float toSun = max(dot(dir, uSun), 0.0);
    vec3 col = mix(hazeColor(dir), uUpper, smoothstep(0.0, 0.22, h));
    col = mix(col, uZenith, smoothstep(0.22, 0.85, h));
    col = mix(col, uSunset, pow(toSun, 8.0) * (1.0 - smoothstep(0.0, 0.3, h)) * 0.9);
    col += vec3(1.0, 0.75, 0.5) * pow(toSun, 900.0) * 3.0;
    col += vec3(1.0, 0.92, 0.8) * smoothstep(0.99965, 0.9998, toSun) * 6.0;
    return col;
  }
`;

export function atmosphereUniforms(a: Atmosphere) {
  return {
    uSun: { value: a.sun },
    uHazeCool: { value: a.hazeCool },
    uHazeWarm: { value: a.hazeWarm },
    uFogDensity: { value: a.fogDensity },
    uZenith: { value: a.zenith },
    uUpper: { value: a.upper },
    uSunset: { value: a.sunset },
  };
}

export const worldVertex = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormalW;
  void main() {
    mat4 model = modelMatrix;
    #ifdef USE_INSTANCING
      model = modelMatrix * instanceMatrix;
    #endif
    vNormalW = normalize(mat3(model) * normal);
    vec4 w = model * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

/** A material lit and fogged by the world's atmosphere. `fragmentBody` writes gl_FragColor from vWorld and vNormalW. */
export function worldMaterial(a: Atmosphere, fragmentBody: string, extra: Record<string, { value: unknown }> = {}, options: Partial<ShaderMaterial> = {}) {
  return new ShaderMaterial({
    uniforms: { ...atmosphereUniforms(a), ...extra },
    vertexShader: worldVertex,
    fragmentShader: `${noiseGLSL}\n${atmosphereGLSL}\nvarying vec3 vWorld;\nvarying vec3 vNormalW;\n${fragmentBody}`,
    ...options,
  });
}

/**
 * A world's sky picture (its `sky` file): `sun` is where the sun stands in
 * the picture, measured from its HDR, and `gain` how the picture shows
 * (dimmed, warmed). The picture is turned about the vertical so its sun
 * stands where the world's does; the world's light (its HDR) turns with it.
 */
export type SkyImage = { world: CategoryId; sun: Vector3; gain: Color };

/** How far the picture turns: from its sun's bearing to the world's. */
export function skyTurn(a: Atmosphere, image: SkyImage) {
  return Math.atan2(a.sun.z, a.sun.x) - Math.atan2(image.sun.z, image.sun.x);
}

/**
 * The sky picture, looked up by direction: equirectangular, cropped below the
 * horizon by the build (assets.json `below`). Without the file, the plain sky.
 * Sampled at full size: a smooth sky needs no smaller copies, and their seam would show.
 */
export const skyLookupGLSL = /* glsl */ `
  uniform sampler2D uSky;
  uniform float uSkyBelow, uHasSky, uSkyTurn;
  uniform vec3 uSkyGain;
  vec3 sky(vec3 dir) {
    if (uHasSky < 0.5) return skyColor(dir);
    float u = fract((atan(dir.z, dir.x) - uSkyTurn) / 6.2831853 + 0.5);
    float v = (0.5 - asin(clamp(dir.y, -1.0, 1.0)) / 3.1415927) / (0.5 + uSkyBelow);
    return textureLod(uSky, vec2(u, min(v, 1.0)), 0.0).rgb * uSkyGain;
  }
`;

export function skyUniforms(a: Atmosphere, image: SkyImage, texture: Texture | undefined) {
  return {
    uSky: { value: texture ?? null },
    uSkyBelow: { value: assetEntry(image.world, "sky")?.below ?? 0 },
    uSkyGain: { value: image.gain },
    uHasSky: { value: texture ? 1 : 0 },
    uSkyTurn: { value: skyTurn(a, image) },
  };
}

/** A sky dome body that shows the picture as it is. */
export const skyImageBody = /* glsl */ `
  ${skyLookupGLSL}
  void main() {
    gl_FragColor = vec4(sky(normalize(vWorld - cameraPosition)), 1.0);
  }`;

/**
 * A texture projected from the three axes (no UVs needed, no stretching on
 * steep ground), as detail: the texture divided by its own average (its
 * smallest copy), so a world's designed colors keep their hue and gain the
 * material's grain. Two scales mixed, so the repeats don't line up.
 */
export const triplanarGLSL = /* glsl */ `
  vec3 triWeights(vec3 n) {
    vec3 w = pow(abs(n), vec3(4.0));
    return w / (w.x + w.y + w.z);
  }
  vec3 triSample(sampler2D t, vec3 p, vec3 w, float scale) {
    return texture(t, p.zy * scale).rgb * w.x + texture(t, p.xz * scale).rgb * w.y + texture(t, p.xy * scale).rgb * w.z;
  }
  vec3 triplanarDetail(sampler2D t, vec3 p, vec3 n, float scale) {
    vec3 w = triWeights(n);
    vec3 c = mix(triSample(t, p, w, scale), triSample(t, p + 17.0, w, scale * 0.27), 0.35);
    return c / max(textureLod(t, vec2(0.5), 12.0).rgb, vec3(0.02));
  }
  // A normal map projected the same way ("whiteout" blend), bent by strength.
  vec3 triplanarNormal(sampler2D t, vec3 p, vec3 n, float scale, float strength) {
    vec3 w = triWeights(n);
    vec3 tx = (texture(t, p.zy * scale).xyz * 2.0 - 1.0) * vec3(strength, strength, 1.0);
    vec3 ty = (texture(t, p.xz * scale).xyz * 2.0 - 1.0) * vec3(strength, strength, 1.0);
    vec3 tz = (texture(t, p.xy * scale).xyz * 2.0 - 1.0) * vec3(strength, strength, 1.0);
    tx = vec3(tx.xy + n.zy, abs(tx.z) * n.x);
    ty = vec3(ty.xy + n.xz, abs(ty.z) * n.y);
    tz = vec3(tz.xy + n.xy, abs(tz.z) * n.z);
    return normalize(tx.zyx * w.x + ty.xzy * w.y + tz.xyz * w.z);
  }
`;

/** Bound in place of a world's texture until its files are in (shaders check their `uHasMaps`). */
export const BLANK = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
BLANK.needsUpdate = true;

/** The world's sky: a dome that travels with the ship, drawn behind everything. */
export function SkyDome({ a, body, extra }: { a: Atmosphere; body: string; extra?: Record<string, { value: unknown }> }) {
  const group = useRef<Group>(null);
  const camera = useThree((s) => s.camera);
  // Made once: a world's sky doesn't change while it is mounted.
  const [material] = useState(() => worldMaterial(a, body, extra, { side: BackSide, depthWrite: false }));
  useDispose(material);
  useFrame((state) => {
    group.current?.position.copy(camera.position);
    const u = material.uniforms;
    if (u.uTime) u.uTime.value = state.clock.elapsedTime;
  });
  return (
    <group ref={group}>
      <mesh material={material} renderOrder={-10}>
        <sphereGeometry args={[9000, 48, 32]} />
      </mesh>
    </group>
  );
}

/**
 * The world's air for its standard materials (models, landmarks), which three
 * lights and fogs itself: the scene's fog while the world shows (none in
 * space), and the world's light (its HDR, turned with its sky) on every
 * standard material in the world that has no light of its own.
 */
export function WorldAir({ haze, density, environment, turn = 0, intensity = 1 }: { haze: Color; density: number; environment?: Texture | null; turn?: number; intensity?: number }) {
  const marker = useRef<Group>(null);
  const scene = useThree((s) => s.scene);
  const fog = useMemo(() => new FogExp2(haze.getHex(), density), [haze, density]);
  useEffect(() => () => void (scene.fog === fog && (scene.fog = null)), [scene, fog]);
  // The world's materials, lit once they have mounted (a few frames, for parts that mount late).
  const lighting = useRef(0);
  useEffect(() => void (lighting.current = 3), [environment]);
  useFrame(() => {
    let shown = true;
    marker.current?.traverseAncestors((o) => void (shown &&= o.visible));
    if (shown) scene.fog = fog;
    else if (scene.fog === fog) scene.fog = null;
    if (lighting.current > 0 && environment && marker.current?.parent) {
      lighting.current--;
      light(marker.current.parent, environment, turn, intensity);
    }
  });
  return <group ref={marker} />;
}

function light(root: Object3D, environment: Texture, turn: number, intensity: number) {
  root.traverse((o) => {
    const materials = ((o as { material?: Material | Material[] }).material ?? []) as Material | Material[];
    for (const m of Array.isArray(materials) ? materials : [materials]) {
      const standard = m as MeshStandardMaterial;
      if (!standard.isMeshStandardMaterial || (standard.envMap && !standard.userData.worldLit)) continue;
      standard.envMap = environment;
      standard.envMapRotation.y = -turn;
      standard.envMapIntensity = intensity;
      standard.userData.worldLit = true;
    }
  });
}
