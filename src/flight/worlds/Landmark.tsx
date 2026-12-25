"use client";

import { useFrame } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { useMemo, useState, useSyncExternalStore } from "react";
import { AdditiveBlending, Color, DoubleSide, ShaderMaterial } from "three";
import type { Project } from "@/content/types";
import { useDispose } from "../dispose";
import { palette } from "../palette";
import { getShared, requestFly, subscribeShared } from "../state";
import type { HoverView } from "./types";

type Vec3 = [number, number, number];

/**
 * The view of a landmark from a hover point, looking at `target`: in the
 * middle on phones; on desktop to the right of the window text (screen-right
 * is -x), turned aside by a share of the distance.
 */
export function hoverView(at: Vec3, target: Vec3, aside = 0.2): HoverView {
  return { position: at, lookAt: [target[0] + (target[2] - at[2]) * aside, target[1], target[2]], lookAtCentered: target };
}

/**
 * A landmark answers the visitor: it lights up while hovered, or while its
 * link on the glass is hovered or focused, and selecting it flies there.
 * Spread `bind` on the part that takes the pointer.
 */
export function useLandmark(project: Project) {
  const [hovered, setHovered] = useState(false);
  const highlighted = useSyncExternalStore(subscribeShared, () => getShared().highlight === project.slug, () => false);
  const bind = {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      requestFly(project.slug);
    },
    onPointerOver: () => {
      setHovered(true);
      document.body.style.cursor = "pointer";
    },
    onPointerOut: () => {
      setHovered(false);
      document.body.style.cursor = "";
    },
  };
  return { lit: hovered || highlighted, bind };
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
