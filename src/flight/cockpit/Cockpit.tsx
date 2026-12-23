"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import {
  CanvasTexture,
  Color,
  type Material,
  type Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  type Group,
  type PerspectiveCamera,
  type PointLight,
  SRGBColorSpace,
} from "three";
import { palette } from "../palette";
import { createCanopyGlass } from "./glass";
import { flight } from "../state";
import { createInstrumentCanvas, drawInstruments } from "./instruments";
import { computeReadout, type ReadoutInput } from "./readout";

/**
 * "Spacefighter Cockpit (Wasp Interdictor)" by Comrade1280, CC-BY-4.0, built
 * by scripts/build-cockpit.mjs and credited in ASSETS.md and on the site.
 * The model's nose points down +z; a camera looks down -z, so the model is
 * turned half around and placed with the pilot's eye at the camera.
 */
const PILOT_EYE = [0, 3.12, -1.7] as const;
/** On tall screens the pilot sits higher, so the console takes less of the view. */
const TALL_SCREEN_LIFT = 0.1;
/** The pilot looks slightly down into the dashboard, so its screens stay in view. */
const SEAT_PITCH = 0.05;

/** How often the dashboard screens redraw, in seconds. */
const REDRAW = 0.1;

/** How the cockpit moves against the camera: it lags a turn slightly, and stretches in the black hole's pull. */
export type CockpitMotion = { lag: { x: number; y: number; z: number }; stretch: number };

export function Cockpit({ url, readout, motion }: { url: string; readout: () => Omit<ReadoutInput, "launch" | "power" | "f" | "velocity">; motion: CockpitMotion }) {
  const { scene } = useGLTF(url);
  const tall = useThree((s) => s.size.width / s.size.height < 0.8);

  const { model, screenTexture, lamps } = useMemo(() => {
    const model = scene.clone(true);
    const canvas = createInstrumentCanvas();
    const screenTexture = new CanvasTexture(canvas);
    screenTexture.flipY = false;
    screenTexture.colorSpace = SRGBColorSpace;
    screenTexture.anisotropy = 8;
    const lamps: MeshStandardMaterial[] = [];
    model.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as Material & Partial<MeshStandardMaterial>;
      if (material.name === "displ") {
        mesh.material = new MeshBasicMaterial({ map: screenTexture, toneMapped: false });
      } else if (material.name === "glass") {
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
    return { model, screenTexture, lamps };
  }, [scene]);

  const group = useRef<Group>(null);
  const sweep = useRef<PointLight>(null);
  const lastDraw = useRef({ time: -1, key: "" });
  const font = useMemo(() => getComputedStyle(document.documentElement).getPropertyValue("--font-text").trim() || "sans-serif", []);

  const root = useMemo(() => document.documentElement.style, []);
  const lastHud = useRef("");
  useFrame((state) => {
    const time = state.clock.elapsedTime;
    // Text on the glass and the dashboard controls move with the cockpit, not the view.
    const camera = state.camera as PerspectiveCamera;
    const perRadian = state.size.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const hud = [`${(-motion.lag.y * perRadian).toFixed(1)}px`, `${(-motion.lag.x * perRadian).toFixed(1)}px`, `${(-motion.lag.z).toFixed(4)}rad`];
    if (hud.join() !== lastHud.current) {
      lastHud.current = hud.join();
      root.setProperty("--hud-x", hud[0]);
      root.setProperty("--hud-y", hud[1]);
      root.setProperty("--hud-roll", hud[2]);
    }
    lamps.forEach((lamp) => (lamp.emissiveIntensity = 0.15 + flight.power * 0.85));
    if (group.current) {
      group.current.rotation.set(SEAT_PITCH + motion.lag.x, Math.PI + motion.lag.y, motion.lag.z);
      group.current.scale.set(1 - motion.stretch * 0.15, 1 - motion.stretch * 0.1, 1 + motion.stretch * 1.4);
    }
    // At launch, a band of light sweeps across the dashboard as the systems come on.
    if (sweep.current) {
      const s = flight.launch >= 0 ? (flight.launch - 0.8) / 1.0 : -1;
      sweep.current.visible = s > 0 && s < 1;
      sweep.current.position.x = -0.8 + 1.6 * s;
      sweep.current.intensity = Math.sin(Math.PI * Math.min(Math.max(s, 0), 1)) * 2.5;
    }
    if (time - lastDraw.current.time < REDRAW) return;
    const r = computeReadout({ ...readout(), f: flight.f, velocity: flight.velocity, launch: flight.launch, power: flight.power });
    const key = JSON.stringify(r);
    if (key === lastDraw.current.key) return;
    lastDraw.current = { time, key };
    drawInstruments(screenTexture.image as HTMLCanvasElement, r, font);
    screenTexture.needsUpdate = true;
  });

  return (
    <>
      <group ref={group} rotation={[SEAT_PITCH, Math.PI, 0]}>
        <primitive object={model} position={[-PILOT_EYE[0], -PILOT_EYE[1] - (tall ? TALL_SCREEN_LIFT : 0), -PILOT_EYE[2]]} />
      </group>
      <pointLight ref={sweep} position={[0, -0.42, -0.75]} color={palette.mint} distance={1.2} visible={false} />
    </>
  );
}
