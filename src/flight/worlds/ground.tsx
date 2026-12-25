"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import { BufferAttribute, BufferGeometry, DataTexture, type Texture, Vector3 } from "three";
import { useDispose } from "../dispose";
import type { WorldAssets } from "./assets";
import { type Sky, skyMaterial, useVolume } from "./sky";

/**
 * Each landing site is laid out on a plan: a third of its true size, with the
 * ship at the origin looking along -z and +x to its right. In the world the
 * ship looks along +z, so the plan is turned half round and enlarged.
 */
export const PLAN = 3;

/** A site's ground: its height at a point of the plan, in the plan's units. */
export type Relief = (x: number, z: number) => number;

/** The ground's height in the world, in meters, for a site's relief. */
export const heightOf = (relief: Relief) => (x: number, z: number) => PLAN * relief(-x / PLAN, -z / PLAN);

/** A point on the plan, in the world. */
export const inWorld = (x: number, y: number, z: number) => new Vector3(-x, y, -z).multiplyScalar(PLAN);

/** Everything inside is placed on the site's plan. */
export function OnPlan({ children }: { children: React.ReactNode }) {
  return (
    <group rotation-y={Math.PI} scale={PLAN}>
      {children}
    </group>
  );
}

/** Bound in place of a texture until its file is in (the shader checks `uHasMaps`). */
const BLANK = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
BLANK.needsUpdate = true;

/**
 * A texture projected from the three axes (no UVs needed, no stretching on
 * steep ground), as detail: the texture divided by its own average (its
 * smallest copy), so a world's designed colors keep their hue and gain the
 * material's grain. Two scales mixed, so the repeats don't line up.
 */
const triplanarGLSL = /* glsl */ `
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

/**
 * What a site's ground is made of. `surface` is GLSL defining
 * `void surface(vec3 p, vec3 n, float mark, float grain, inout Ground g)`:
 * `p` is the point on the plan, `n` its normal, `mark` the site's own mark
 * there, `grain` a fine noise (-1..1).
 */
export type GroundLook = {
  surface: string;
  /** Something the relief knows and the surface needs, such as the distance to a river. */
  mark?: Relief;
  /** Real materials, by their files' names (`<name>-color`, `<name>-normal`), and the size of one tile in meters. */
  flat?: { files: string; tile: number };
  steep?: { files: string; tile: number };
};

const groundBody = (surface: string) => /* glsl */ `
  uniform sampler2D uFlat, uFlatNormal, uSteep, uSteepNormal;
  uniform vec2 uTiles;
  uniform float uHasMaps;
  varying float vMark;
  /** Color, how strongly the fine relief shows, light of its own, and glints of sun. */
  struct Ground { vec3 albedo; float relief; vec3 glow; float sparkle; };
  ${triplanarGLSL}
  ${surface}
  float fine(vec2 p) { return fractal(vec3(p * 0.09, 0.4)) * 0.6 + fractal(vec3(p * 0.41, 0.1)) * 0.28; }
  void main() {
    vec3 p = vec3(-vWorld.x, vWorld.y, -vWorld.z) / ${PLAN.toFixed(1)};
    vec3 n = normalize(vNormalW);
    float distance = length(vWorld - cameraPosition);
    Ground g = Ground(vec3(0.0), 0.5, vec3(0.0), 0.0);
    surface(p, n, vMark, fractal(vec3(p.xz * 0.6, 0.8)), g);
    // Fine relief, sampled no finer than a pixel and calming with distance.
    float e = max(0.05, length(fwidth(p.xz)));
    float here = fine(p.xz);
    vec2 slope = vec2(fine(p.xz + vec2(e, 0.0)) - here, fine(p.xz + vec2(0.0, e)) - here) / e * exp(-distance * 0.002);
    if (uHasMaps > 0.5) {
      float steep = 1.0 - smoothstep(0.8, 0.95, n.y);
      g.albedo *= mix(triplanarDetail(uFlat, vWorld, n, uTiles.x), mix(vec3(1.0), triplanarDetail(uSteep, vWorld, n, uTiles.y), 0.55), steep);
      n = mix(triplanarNormal(uFlatNormal, vWorld, n, uTiles.x, 0.8), triplanarNormal(uSteepNormal, vWorld, n, uTiles.y, 1.1), steep);
    }
    // The plan is turned half round, so its slopes point the other way.
    n = normalize(n + vec3(slope.x, 0.0, slope.y) * g.relief);
    vec3 col = lightOn(g.albedo, n, vWorld) + g.sparkle * uSunColor * 1.6 + g.glow;
    gl_FragColor = vec4(applyHaze(col, vWorld), 1.0);
  }
`;

const groundVertex = /* glsl */ `
  attribute float aMark;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vMark;
  void main() {
    vNormalW = normal;
    vWorld = position;
    vMark = aMark;
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
`;

/** Rows or columns that are close together where the ship flies and spread out beyond. */
function spread(from: number, to: number, step: number, reach: [number, number], growth: number) {
  const list = [from];
  while (list[list.length - 1] < to) list.push(list[list.length - 1] + step);
  for (let s = step; list[list.length - 1] < reach[1]; s *= growth) list.push(list[list.length - 1] + s);
  for (let s = step; list[0] > reach[0]; s *= growth) list.unshift(list[0] - s);
  return list;
}

/** The ground itself. `length`: how far ahead of the first stop it is finely shaped, in meters. */
export function Ground({ sky, relief, look, length, detail, textures }: { sky: Sky; relief: Relief; look: GroundLook; length: number; detail: number; textures: WorldAssets["textures"] }) {
  const volume = useVolume();
  const geometry = useMemo(() => {
    const height = heightOf(relief);
    const step = 6.5 / Math.sqrt(detail);
    const xs = spread(-240, 240, step, [-3400, 3400], 1.09);
    const zs = spread(-250, length, step * 1.15, [-3600, 6500], 1.09);
    const position = new Float32Array(xs.length * zs.length * 3);
    zs.forEach((z, j) => xs.forEach((x, i) => position.set([x, height(x, z), z], (j * xs.length + i) * 3)));
    const index = new Uint32Array((xs.length - 1) * (zs.length - 1) * 6);
    for (let j = 0, k = 0; j < zs.length - 1; j++)
      for (let i = 0; i < xs.length - 1; i++, k += 6) {
        const a = j * xs.length + i;
        const b = a + xs.length;
        index.set([a, b, a + 1, b, b + 1, a + 1], k);
      }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(position, 3));
    if (look.mark) g.setAttribute("aMark", new BufferAttribute(new Float32Array(zs.flatMap((z) => xs.map((x) => look.mark!(-x / PLAN, -z / PLAN)))), 1));
    g.setIndex(new BufferAttribute(index, 1));
    g.computeVertexNormals();
    return g;
  }, [relief, look, length, detail]);
  const material = useMemo(() => {
    const map = (side: "flat" | "steep", kind: "color" | "normal"): Texture | undefined => textures[`${look[side]?.files}-${kind}`];
    const maps = [map("flat", "color"), map("flat", "normal"), map("steep", "color"), map("steep", "normal")];
    return skyMaterial(sky, volume, groundBody(look.surface), {
      uFlat: { value: maps[0] ?? BLANK },
      uFlatNormal: { value: maps[1] ?? BLANK },
      uSteep: { value: maps[2] ?? BLANK },
      uSteepNormal: { value: maps[3] ?? BLANK },
      uTiles: { value: [1 / (look.flat?.tile ?? 1), 1 / (look.steep?.tile ?? 1)] },
      uHasMaps: { value: maps.every(Boolean) ? 1 : 0 },
    }, { vertexShader: groundVertex });
  }, [sky, volume, look, textures]);
  useDispose(geometry, material);
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

