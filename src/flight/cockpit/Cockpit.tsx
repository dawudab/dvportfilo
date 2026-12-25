"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import {
  Color,
  type Material,
  type Mesh,
  type MeshStandardMaterial,
  type Group,
  type PerspectiveCamera,
  type PointLight,
} from "three";
import { palette } from "../palette";
import definition from "./definition.json";
import { createCanopyGlass } from "./glass";
import { flight } from "../state";
import { getLayout, subscribeLayout, usesDashboard } from "@/ui/layout";
import { Console } from "./Console";
import type { InstrumentReadout } from "./instruments";
import { clearSurfaces, createSurfaces } from "./surfaces";

/**
 * "Spacefighter Cockpit (Wasp Interdictor)" by Comrade1280, CC-BY-4.0, built
 * by scripts/build-cockpit.mjs and credited in ASSETS.md and on the site.
 * The model's nose points down +z; a camera looks down -z, so the model is
 * turned half around and placed with the pilot's eye at the camera. The
 * controls in front of the pilot are drawn in code (Console.tsx).
 */
const PILOT_EYE = definition.eye;

/**
 * How the cockpit moves against the camera: it lags a turn slightly, stretches
 * in the black hole's pull, and stays put while the pilot leans toward the
 * main display on desktop (0..1).
 */
export type CockpitMotion = { lag: { x: number; y: number; z: number }; stretch: number; lean: number };

export function Cockpit({ url, readout, motion }: { url: string; readout: () => InstrumentReadout; motion: CockpitMotion }) {
  const { scene } = useGLTF(url);
  // Phones show only the canopy around the view: the ship screen below it replaces the dash.
  const dashboard = usesDashboard(useSyncExternalStore(subscribeLayout, getLayout, () => "desktop" as const));

  const seat = definition.seat[dashboard ? "desktop" : "phone"];

  const { model, lamps } = useMemo(() => {
    const model = scene.clone(true);
    const lamps: MeshStandardMaterial[] = [];
    model.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as Material & Partial<MeshStandardMaterial>;
      if (material.name === "glass") {
        mesh.material = createCanopyGlass();
        mesh.renderOrder = 10;
      } else if (material.emissiveMap) {
        // The model's small working lights, recolored to DV mint by brightness.
        const lamp = (material as MeshStandardMaterial).clone();
        lamp.emissive = new Color(palette.mint);
        lamp.onBeforeCompile = (shader) => {
          shader.fragmentShader = shader.fragmentShader.replace(
            "#include <emissivemap_fragment>",
            `#ifdef USE_EMISSIVEMAP
              vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
              totalEmissiveRadiance *= dot( emissiveColor.rgb, vec3( 0.3, 0.6, 0.1 ) ) * 1.6;
            #endif`,
          );
        };
        mesh.material = lamp;
        lamps.push(lamp);
      }
    });
    return { model, lamps };
  }, [scene]);

  // On desktop the page's text and controls lie on the console; phones lay them out themselves.
  const surfaces = useMemo(() => (dashboard ? createSurfaces() : null), [dashboard]);
  useEffect(() => {
    // Parts marked by scripts/build-cockpit.mjs: the outer dashboard.
    model.traverse((object) => object.userData.dashboard && (object.visible = dashboard));
    if (!dashboard) clearSurfaces();
  }, [model, dashboard]);

  const group = useRef<Group>(null);
  const sweep = useRef<PointLight>(null);
  const console = useRef<Group>(null);
  const lean = useRef<Group>(null);
  const leanMove = useRef<Group>(null);
  useFrame((state) => {
    lamps.forEach((lamp) => (lamp.emissiveIntensity = 0.15 + flight.power * 0.85));
    // Leaning toward the main display: the cockpit stays put while the view moves (see FlightCanvas).
    if (lean.current && leanMove.current) {
      const { pitch, move } = definition.lean;
      lean.current.rotation.x = pitch * motion.lean;
      leanMove.current.position.set(-move[0] * motion.lean, -move[1] * motion.lean, -move[2] * motion.lean);
    }
    if (group.current) {
      group.current.rotation.set(seat.cockpit + motion.lag.x, Math.PI + motion.lag.y, motion.lag.z);
      group.current.scale.set(1 - motion.stretch * 0.15, 1 - motion.stretch * 0.1, 1 + motion.stretch * 1.4);
    }
    if (console.current) surfaces?.(console.current, state.camera as PerspectiveCamera, state.size.width, state.size.height);
    // At launch, a band of light sweeps across the dashboard as the systems come on.
    if (sweep.current) {
      const s = flight.launch >= 0 ? (flight.launch - 0.8) / 1.0 : -1;
      sweep.current.visible = s > 0 && s < 1;
      sweep.current.position.x = -0.6 + 1.2 * s;
      sweep.current.intensity = Math.sin(Math.PI * Math.min(Math.max(s, 0), 1)) * 2.5;
    }
  });

  return (
    <>
      <group ref={lean}>
        <group ref={leanMove}>
          <group ref={group} rotation={[seat.cockpit, Math.PI, 0]}>
            <primitive object={model} position={[-PILOT_EYE[0], -PILOT_EYE[1] - seat.lift, -PILOT_EYE[2]]} />
            {dashboard && (
              <group ref={console} rotation-y={Math.PI}>
                <Console readout={readout} />
              </group>
            )}
          </group>
        </group>
      </group>
      {/* The cabin light: a soft lamp above the pilot, so the dashboard reads in deep space. */}
      <pointLight position={[0, 0.25, 0.05]} color="#ffe6cc" intensity={0.9} distance={1.6} decay={2} />
      <pointLight ref={sweep} position={[0, -0.12, -0.4]} color={palette.mint} distance={0.8} visible={false} />
    </>
  );
}
