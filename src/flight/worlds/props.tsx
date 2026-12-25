"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Euler,
  InstancedBufferAttribute,
  type InstancedMesh,
  Matrix4,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from "three";
import { useDispose } from "../dispose";
import { seeded } from "../random";
import type { Relief } from "./ground";
import { type Sky, skyGLSL, skyUniforms, useVolume } from "./sky";

/**
 * The things that stand on a landing site, drawn in code: many copies of one
 * shape in one draw, each with its own place, size, turn, color and seed,
 * under the same light and haze as the ground. Placed on the site's plan
 * (inside <OnPlan>).
 */

export type Vec3 = [number, number, number];
export type Prop = { matrix: Matrix4; color: Color; seed: number };

/** One copy: `at` its foot, turned about y, then x, then z. With `relief`, it stands on the ground there. */
export function place({ at, size, turn = [0, 0, 0], color, seed = 0, relief }: { at: Vec3; size: Vec3; turn?: Vec3; color: Vec3; seed?: number; relief?: Relief }): Prop {
  const foot = new Vector3(...at);
  if (relief) foot.y += Math.max(relief(at[0], at[2]), 0);
  return { matrix: new Matrix4().compose(foot, new Quaternion().setFromEuler(new Euler(...turn, "YXZ")), new Vector3(...size)), color: new Color(...color), seed };
}

/** A bar from one point to another. */
export function strut(from: Vec3, to: Vec3, width: number, color: Vec3): Prop {
  const a = new Vector3(...from);
  const along = new Vector3(...to).sub(a);
  const length = along.length();
  const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), along.normalize());
  return { matrix: new Matrix4().compose(a, turn, new Vector3(width, length, width)), color: new Color(...color), seed: 0 };
}

/** Shapes of size 1, standing on their foot. */
export const shapes = {
  box: () => new BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  /** Radius 1. */
  cylinder: () => new CylinderGeometry(1, 1, 1, 40).translate(0, 0.5, 0),
  hexagon: () => {
    const g = new CylinderGeometry(1, 1, 1, 6).rotateY(Math.PI / 6).translate(0, 0.5, 0).toNonIndexed();
    g.computeVertexNormals(); // flat sides
    return g;
  },
  /** Radius 1, about its middle. */
  ball: () => new SphereGeometry(1, 22, 14),
  /** Flat rings of radius 1, about their middle. */
  thinRing: () => new TorusGeometry(1, 0.012, 10, 72).rotateX(Math.PI / 2),
  thickRing: () => new TorusGeometry(1, 0.075, 10, 72).rotateX(Math.PI / 2),
};

/**
 * What a prop is made of: GLSL defining `void surface(inout Prop p)`. It may
 * read `vLocal` (the point on the shape, at its size), `vShape` (the shape's own
 * texture coordinates), `vColor`, `vSeed` and `vWorld`.
 */
const propGLSL = (surface: string) => /* glsl */ `
  ${skyGLSL}
  uniform float uLit;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  varying vec2 vShape;
  varying vec3 vColor;
  varying float vSeed;
  /** Color, facing, the direction it is seen along, light of its own, and how much of the haze hides it. */
  struct Prop { vec3 albedo; vec3 normal; vec3 view; vec3 glow; float haze; };
  ${surface}
  void main() {
    vec3 view = normalize(vWorld - cameraPosition);
    vec3 n = normalize(vNormalW);
    Prop p = Prop(vColor, dot(n, view) > 0.0 ? -n : n, view, vec3(0.0), 1.0);
    surface(p);
    vec3 col = lightOn(p.albedo, p.normal, vWorld) + p.glow;
    gl_FragColor = vec4(mix(col, applyHaze(col, vWorld), p.haze), 1.0);
  }
`;

const propVertex = /* glsl */ `
  attribute float aSeed;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying vec3 vLocal;
  varying vec2 vShape;
  varying vec3 vColor;
  varying float vSeed;
  void main() {
    mat3 turn = mat3(instanceMatrix);
    vec3 size2 = vec3(dot(turn[0], turn[0]), dot(turn[1], turn[1]), dot(turn[2], turn[2]));
    vLocal = position * sqrt(size2);
    vNormalW = normalize(mat3(modelMatrix) * (turn * (normal / size2)));
    vColor = instanceColor;
    vSeed = aSeed;
    vShape = uv;
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const surfaces = {
  plain: /* glsl */ `void surface(inout Prop p) {}`,
  /** Cut stone, banded. */
  stone: /* glsl */ `
    void surface(inout Prop p) {
      p.albedo *= 0.75 + 0.5 * fractal(vLocal * 0.06 + vSeed * 5.0);
      p.albedo *= 1.0 - smoothstep(0.10, 0.02, abs(fract(vLocal.y * 0.16) - 0.5)) * 0.35;
    }`,
  /** Light, brighter while its landmark is lit. With a seed of 1 or more, it beats, each at its own moment. */
  light: /* glsl */ `
    void surface(inout Prop p) {
      float beat = vSeed < 1.0 ? 1.0 : 0.18 + 1.9 * pow(max(sin(uTime * 1.6 - vSeed * 0.9), 0.0), 14.0);
      p.glow = vColor * beat * (1.0 + uLit * 0.6);
      p.albedo = vColor * 0.1;
      p.haze = 0.45;
    }`,
  /** Light with nothing behind it, fading to nothing as its color does; drawn with `additive`. */
  signal: /* glsl */ `
    void surface(inout Prop p) {
      p.albedo = vec3(0.0);
      p.glow = vColor * (1.0 + uLit * 0.6);
      p.haze = 0.0;
    }`,
};

/** Copies of one shape. `lit` brightens lights; `additive` adds them to what is behind; `move` redraws the copies each frame, for things in motion. */
export function Props({ sky, shape, surface, props, lit = false, additive = false, move }: { sky: Sky; shape: () => BufferGeometry; surface: string; props: Prop[]; lit?: boolean; additive?: boolean; move?: (time: number) => Prop[] }) {
  const mesh = useRef<InstancedMesh>(null);
  const volume = useVolume();
  const geometry = useMemo(() => {
    const g = shape();
    g.setAttribute("aSeed", new InstancedBufferAttribute(new Float32Array(props.map((p) => p.seed)), 1));
    return g;
  }, [shape, props]);
  const material = useMemo(
    () => new ShaderMaterial({ uniforms: skyUniforms(sky, volume, { uLit: { value: 0 } }), vertexShader: propVertex, fragmentShader: propGLSL(surface), side: DoubleSide, ...(additive && { transparent: true, depthWrite: false, blending: AdditiveBlending }) }),
    [sky, volume, surface, additive],
  );
  useDispose(geometry, material);
  useLayoutEffect(() => {
    if (!mesh.current) return;
    props.forEach((p, i) => {
      mesh.current!.setMatrixAt(i, p.matrix);
      mesh.current!.setColorAt(i, p.color);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [props]);
  useFrame((state, delta) => {
    const u = material.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uLit.value += ((lit ? 1 : 0) - u.uLit.value) * Math.min(1, delta * 6);
    if (!move || !mesh.current) return;
    move(state.clock.elapsedTime).forEach((p, i) => {
      mesh.current!.setMatrixAt(i, p.matrix);
      mesh.current!.setColorAt(i, p.color);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true;
  });
  // Colored from the first draw: the shader is built with them.
  const colors = useMemo(() => new Float32Array(props.flatMap((p) => p.color.toArray())), [props]);
  return (
    <instancedMesh ref={mesh} args={[geometry, material, props.length]} frustumCulled={false}>
      <instancedBufferAttribute attach="instanceColor" args={[colors, 3]} />
    </instancedMesh>
  );
}

const MOTE_SPAN = 240;

/** Specks drifting in the air around the ship: dust, spores, ash or snow. */
export function Motes({ color, count }: { color: Vec3; count: number }) {
  const pixelRatio = useThree((s) => s.viewport.dpr);
  const geometry = useMemo(() => {
    const random = seeded(41);
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(count * 3).map(() => random() * MOTE_SPAN), 3));
    return g;
  }, [count]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uPixelRatio: { value: pixelRatio }, uColor: { value: new Color(...color) } },
        vertexShader: /* glsl */ `
          uniform float uTime, uPixelRatio;
          varying float vFade;
          const float SPAN = ${MOTE_SPAN.toFixed(1)};
          void main() {
            // Each drifts on its own, in a box that travels with the ship.
            vec3 drift = vec3(sin(uTime * 0.3 + position.z) * 3.0, uTime * (0.6 + 0.8 * fract(position.x)), cos(uTime * 0.23 + position.x) * 3.0);
            vec3 around = mod(position + drift - cameraPosition, SPAN) - SPAN * 0.5;
            vec4 mv = viewMatrix * vec4(cameraPosition + around, 1.0);
            float reach = length(around) / (SPAN * 0.5);
            vFade = (1.0 - smoothstep(0.5, 1.0, reach)) * smoothstep(0.04, 0.12, reach);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp(150.0 / -mv.z, 1.0, 5.0) * uPixelRatio;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          varying float vFade;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(uColor * smoothstep(1.0, 0.0, d) * vFade * 0.7, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [pixelRatio, color],
  );
  useDispose(geometry, material);
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
