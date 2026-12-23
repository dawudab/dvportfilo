"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { BackSide, type Color, FogExp2, type Group, ShaderMaterial, type Vector3 } from "three";
import { useDispose } from "../dispose";
import { noiseGLSL } from "../shaders/noise";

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

const worldVertex = /* glsl */ `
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
 * The same haze for a world's standard materials (models, textured surfaces),
 * which three fogs itself: the scene's fog while the world shows, none in space.
 */
export function WorldFog({ a }: { a: Atmosphere }) {
  const marker = useRef<Group>(null);
  const scene = useThree((s) => s.scene);
  const fog = useMemo(() => new FogExp2(a.hazeCool.getHex(), a.fogDensity), [a]);
  useEffect(() => () => void (scene.fog === fog && (scene.fog = null)), [scene, fog]);
  useFrame(() => {
    let shown = true;
    marker.current?.traverseAncestors((o) => void (shown &&= o.visible));
    if (shown) scene.fog = fog;
    else if (scene.fog === fog) scene.fog = null;
  });
  return <group ref={marker} />;
}
