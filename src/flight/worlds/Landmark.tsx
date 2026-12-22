"use client";

import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, Color, DoubleSide, type MeshBasicMaterial, ShaderMaterial, SRGBColorSpace } from "three";
import type { Project } from "@/content/types";
import { useDispose } from "../dispose";
import { palette } from "../palette";

/**
 * The part every landmark shares: a giant screen showing the project's real
 * capture. Each world builds its own structure around it. Lit, it brightens.
 */
export function LandmarkScreen({ project, width, lit }: { project: Project; width: number; lit: boolean }) {
  const texture = useTexture(project.artifact.src);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const height = (width * project.artifact.height) / project.artifact.width;
  const material = useRef<MeshBasicMaterial>(null);
  useFrame((_, delta) => {
    const c = material.current?.color;
    if (!c) return;
    const target = lit ? 1.6 : 1.15;
    c.setScalar(c.r + (target - c.r) * Math.min(1, delta * 6));
  });
  return (
    <mesh>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial ref={material} map={texture} toneMapped={false} color={[1.15, 1.15, 1.15]} />
    </mesh>
  );
}

/** A beam of mint light rising from a landmark while it is lit: the signal that it can be chosen. */
export function SignalBeam({ position, lit, height = 900 }: { position: [number, number, number]; lit: boolean; height?: number }) {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uStrength: { value: 0 }, uColor: { value: new Color(palette.mint) } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vNormalView;
          void main() {
            vUv = uv;
            vNormalView = normalize(normalMatrix * normal);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          varying vec3 vNormalView;
          uniform float uTime, uStrength;
          uniform vec3 uColor;
          void main() {
            // Brightest down the middle of the beam as seen from the ship.
            float core = pow(abs(normalize(vNormalView).z), 3.0);
            float rise = 0.75 + 0.25 * sin(vUv.y * 40.0 - uTime * 6.0);
            float fade = (1.0 - vUv.y) * smoothstep(0.0, 0.05, vUv.y);
            gl_FragColor = vec4(uColor * core * rise * fade * uStrength * 1.8, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );
  useDispose(material);
  useFrame((state, delta) => {
    const u = material.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    u.uStrength.value += ((lit ? 1 : 0) - u.uStrength.value) * Math.min(1, delta * 5);
  });
  return (
    <mesh position={[position[0], position[1] + height / 2, position[2]]} material={material}>
      <cylinderGeometry args={[4, 4, height, 16, 1, true]} />
    </mesh>
  );
}
