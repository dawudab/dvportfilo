"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, type Group, ShaderMaterial, Vector3, Vector4 } from "three";
import { useDispose } from "../dispose";
import { seeded } from "../random";
import { noiseVolume, volumeGLSL } from "../shaders/volume";

const RADIUS = 15000;
/** Where the galaxy's disc lies: the stars crowd toward it, and the nebula's band lies along it. */
const BAND_NORMAL = new Vector3(0.3, 1, -0.2).normalize();

/**
 * About 12,000 stars with real-looking brightness and color spread, a
 * fainter band where the galaxy's disc lies, and no parallax: the field
 * travels with the ship because it is effectively infinitely far away.
 */
export function Starfield({ count = 12000 }: { count?: number }) {
  const group = useRef<Group>(null);
  const camera = useThree((s) => s.camera);
  const pixelRatio = useThree((s) => s.viewport.dpr);

  const geometry = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const random = seeded(7);
    const bandNormal = BAND_NORMAL;
    const v = new Vector3();
    const tint = new Color();
    for (let i = 0; i < count; i++) {
      // Two thirds spread evenly, one third pulled toward the galactic band.
      const inBand = i % 3 === 0;
      do {
        v.set(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
      } while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
      v.normalize();
      if (inBand) v.addScaledVector(bandNormal, -v.dot(bandNormal) * (0.85 + random() * 0.15)).normalize();
      v.multiplyScalar(RADIUS);
      positions.set([v.x, v.y, v.z], i * 3);
      // Most stars are faint; a few are bright.
      const magnitude = Math.pow(random(), 5.5);
      sizes[i] = 0.7 + magnitude * 3.2;
      const temperature = random();
      tint.set(temperature < 0.12 ? "#9fb8ff" : temperature < 0.75 ? "#f4f6ff" : temperature < 0.93 ? "#ffe6c4" : "#ffc08a");
      const brightness = 0.35 + magnitude * 0.65 + (inBand ? 0 : 0.1);
      colors.set([tint.r * brightness, tint.g * brightness, tint.b * brightness], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(positions, 3));
    g.setAttribute("color", new BufferAttribute(colors, 3));
    g.setAttribute("size", new BufferAttribute(sizes, 1));
    return g;
  }, [count]);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uPixelRatio: { value: pixelRatio } },
        vertexShader: /* glsl */ `
          attribute float size;
          varying vec3 vColor;
          uniform float uPixelRatio;
          void main() {
            vColor = color;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = size * uPixelRatio * 1.6;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float core = smoothstep(1.0, 0.0, d);
            gl_FragColor = vec4(vColor * core * core, 1.0);
          }`,
        vertexColors: true,
        // Drawn first with the solid objects and ignoring depth: the stars are
        // behind everything, however far the planets are.
        depthWrite: false,
        depthTest: false,
        blending: AdditiveBlending,
      }),
    [pixelRatio],
  );

  useDispose(geometry, material);
  useFrame(() => group.current?.position.copy(camera.position));

  return (
    <group ref={group}>
      <points geometry={geometry} material={material} frustumCulled={false} renderOrder={-100} />
    </group>
  );
}

/** A glow the nebula takes on near something: its color and strength, and how far from `position` it reaches. */
export type NebulaTint = { position: Vector3; reach: number; color: [number, number, number, number] };

/**
 * The galaxy behind the stars: gas along the band the stars crowd toward,
 * cut by dark lanes of dust, glowing faintly in the color of whatever the
 * ship is near.
 */
export function Nebula({ tints }: { tints: NebulaTint[] }) {
  const group = useRef<Group>(null);
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uVolume: { value: noiseVolume(gl) }, uTime: { value: 0 }, uBand: { value: BAND_NORMAL }, uTint: { value: new Vector4() } },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = position;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          ${volumeGLSL}
          uniform vec3 uBand;
          uniform vec4 uTint;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float b = dot(d, uBand);
            vec3 w = warp(d * 0.5);
            float band = exp(-b * b * 9.0);
            float gas = fractal(d * 0.7 + w * 0.12) * 0.6 + fractal(d * 3.1 + w * 0.2) * 0.35;
            float dust = smoothstep(-0.05, 0.45, fractal(d * 1.3 + w * 0.25 + 0.4) + 0.25 * fractal(d * 6.0));
            vec3 color = mix(vec3(0.05, 0.07, 0.13), vec3(0.34, 0.25, 0.21), clamp01(0.5 + gas)) * band * (0.35 + max(gas + 0.35, 0.0) * 1.5);
            color *= 1.0 - 0.82 * dust * exp(-b * b * 30.0);
            color += uTint.rgb * uTint.a * pow(clamp01(0.5 + fractal(d * 0.45 + w * 0.3 + 0.2)), 4.0) * 0.9;
            color += vec3(0.0012, 0.002, 0.004);
            gl_FragColor = vec4(color * color * 1.1 + color * 0.10, 1.0);
          }`,
        side: BackSide,
        depthWrite: false,
        depthTest: false,
      }),
    [gl],
  );
  useDispose(material);
  const mixed = useMemo(() => new Vector4(), []);
  useFrame(() => {
    group.current?.position.copy(camera.position);
    // The tints of everything near, by closeness; none far from all of them.
    mixed.set(0, 0, 0, 0);
    let total = 0;
    for (const { position, reach, color } of tints) {
      const t = Math.min(1, Math.max(0, (reach - camera.position.distanceTo(position)) / (reach * 0.65)));
      const weight = t * t * (3 - 2 * t);
      mixed.x += color[0] * weight;
      mixed.y += color[1] * weight;
      mixed.z += color[2] * weight;
      mixed.w += color[3] * weight;
      total += weight;
    }
    material.uniforms.uTint.value.copy(mixed.divideScalar(Math.max(1, total)));
  });
  return (
    <group ref={group}>
      <mesh material={material} renderOrder={-101} frustumCulled={false}>
        <sphereGeometry args={[RADIUS * 0.9, 48, 32]} />
      </mesh>
    </group>
  );
}
