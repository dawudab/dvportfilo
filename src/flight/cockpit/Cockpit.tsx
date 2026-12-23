"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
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
import definition from "./definition.json";
import { createCanopyGlass } from "./glass";
import { flight, getShared } from "../state";
import { getMotion } from "../motion";
import { getSound } from "../sound";
import { controls } from "@/ui/controls";
import { getLayout, subscribeLayout, usesDashboard } from "@/ui/layout";
import { createInstrumentCanvas, drawInstruments } from "./instruments";
import { clearSurfaces, createSurfaces } from "./surfaces";
import { computeReadout, type ReadoutInput } from "./readout";

/**
 * "Spacefighter Cockpit (Wasp Interdictor)" by Comrade1280, CC-BY-4.0, built
 * by scripts/build-cockpit.mjs and credited in ASSETS.md and on the site.
 * The model's nose points down +z; a camera looks down -z, so the model is
 * turned half around and placed with the pilot's eye at the camera.
 */
const PILOT_EYE = definition.eye;
/** The pilot looks slightly down into the dashboard, so its screens stay in view. */
const SEAT_PITCH = 0.05;

/** How often the dashboard screens redraw, in seconds. */
const REDRAW = 0.1;

/**
 * How the cockpit moves against the camera: it lags a turn slightly, stretches
 * in the black hole's pull, and stays put while the pilot leans toward the
 * main screen on desktop (0..1).
 */
export type CockpitMotion = { lag: { x: number; y: number; z: number }; stretch: number; lean: number };

/** How far a key travels when pressed, or latched on, in meters. */
const KEY_TRAVEL = 0.0025;
/** At launch: seconds until the first key lights, between keys, and each key's flash. */
const KEY_WAKE = { start: 0.8, step: 0.12, flash: 0.4 };

export function Cockpit({ url, readout, motion }: { url: string; readout: () => Omit<ReadoutInput, "launch" | "power" | "f" | "velocity">; motion: CockpitMotion }) {
  const { scene } = useGLTF(url);
  // Phones show only the canopy around the view: the ship screen below it replaces the dashboard.
  const dashboard = usesDashboard(useSyncExternalStore(subscribeLayout, getLayout, () => "desktop" as const));

  const { model, screenTexture, lamps, keys } = useMemo(() => {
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
      if (material.name === definition.screens.material) {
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
    // The dashboard's keys: each with its own backlight, keyed by control name.
    const keys = Object.keys(definition.keys.at).flatMap((name) => {
      const mesh = model.getObjectByName(`key-${name}`) as Mesh | undefined;
      if (!mesh?.isMesh) return [];
      const material = (mesh.material as MeshStandardMaterial).clone();
      material.emissive = new Color(palette.mint);
      mesh.material = material;
      return [{ name, mesh, material, rest: mesh.position.z, glow: 0, travel: 0 }];
    });
    return { model, screenTexture, lamps, keys };
  }, [scene]);

  // The dashboard's text follows it on desktop; phones lay the same text out in the page.
  const surfaces = useMemo(() => (dashboard ? createSurfaces() : null), [dashboard]);
  useEffect(() => {
    // Parts marked by scripts/build-cockpit.mjs: the console, its screens and keys.
    model.traverse((object) => object.userData.dashboard && (object.visible = dashboard));
    if (!dashboard) clearSurfaces();
  }, [model, keys, dashboard]);

  const group = useRef<Group>(null);
  const sweep = useRef<PointLight>(null);
  const lastDraw = useRef({ time: -1, key: "" });
  const font = useMemo(() => getComputedStyle(document.documentElement).getPropertyValue("--font-text").trim() || "sans-serif", []);

  const lean = useRef<Group>(null);
  const leanMove = useRef<Group>(null);
  useFrame((state, delta) => {
    const time = state.clock.elapsedTime;
    lamps.forEach((lamp) => (lamp.emissiveIntensity = 0.15 + flight.power * 0.85));
    // Keys: backlit with the ship's power, bright when lit, pressed in while held or latched on.
    // At launch they wake one after another, left to right, with the sweep of light.
    const { page } = getShared();
    const ease = flight.motion ? 1 - Math.exp(-14 * Math.min(delta, 0.1)) : 1;
    keys.forEach((key, i) => {
      const control = controls.find((c) => c.id === key.name);
      const on =
        (control?.kind === "page" && control.page === page) ||
        (control?.kind === "switch" && (control.setting === "motion" ? getMotion() : getSound()) === "on");
      const glow = flight.keys.lit === key.name ? 1 : on ? 0.7 : 0.12;
      const wake = flight.launch >= 0 ? flight.launch - KEY_WAKE.start - i * KEY_WAKE.step : 1;
      const flash = wake > 0 && wake < KEY_WAKE.flash ? Math.sin((Math.PI * wake) / KEY_WAKE.flash) : 0;
      key.glow += (Math.max(glow * (wake < 0 ? 0.15 : flight.power), flash) - key.glow) * ease;
      key.travel += ((flight.keys.pressed === key.name || on ? 1 : 0) - key.travel) * ease;
      key.material.emissiveIntensity = key.glow * 0.6;
      key.mesh.position.z = key.rest + key.travel * KEY_TRAVEL;
    });
    // Leaning toward the main screen: the cockpit stays put while the view moves (see FlightCanvas).
    if (lean.current && leanMove.current) {
      const { pitch, move } = definition.lean;
      lean.current.rotation.x = pitch * motion.lean;
      leanMove.current.position.set(-move[0] * motion.lean, -move[1] * motion.lean, -move[2] * motion.lean);
    }
    if (group.current) {
      group.current.rotation.set(SEAT_PITCH + motion.lag.x, Math.PI + motion.lag.y, motion.lag.z);
      group.current.scale.set(1 - motion.stretch * 0.15, 1 - motion.stretch * 0.1, 1 + motion.stretch * 1.4);
    }
    // Text on the glass sits on the canopy's surfaces.
    surfaces?.(model, state.camera as PerspectiveCamera, state.size.width, state.size.height);
    // At launch, a band of light sweeps across the dashboard as the systems come on.
    if (sweep.current) {
      const s = flight.launch >= 0 ? (flight.launch - 0.8) / 1.0 : -1;
      sweep.current.visible = s > 0 && s < 1;
      sweep.current.position.x = -0.6 + 1.2 * s;
      sweep.current.intensity = Math.sin(Math.PI * Math.min(Math.max(s, 0), 1)) * 2.5;
    }
    if (!dashboard || time - lastDraw.current.time < REDRAW) return;
    const r = computeReadout({ ...readout(), f: flight.f, velocity: flight.velocity, launch: flight.launch, power: flight.power });
    // A page opened on the main screen replaces its flight page.
    if (getShared().page !== "flight") r.power[1] = 0;
    const key = JSON.stringify(r);
    if (key === lastDraw.current.key) return;
    lastDraw.current = { time, key };
    drawInstruments(screenTexture.image as HTMLCanvasElement, r, font);
    screenTexture.needsUpdate = true;
  });

  return (
    <>
      <group ref={lean}>
        <group ref={leanMove}>
          <group ref={group} rotation={[SEAT_PITCH, Math.PI, 0]}>
            <primitive object={model} position={[-PILOT_EYE[0], -PILOT_EYE[1] - (dashboard ? 0 : definition.phoneLift), -PILOT_EYE[2]]} />
          </group>
        </group>
      </group>
      {/* The cabin light: a soft lamp above the pilot, so the dashboard reads in deep space. */}
      <pointLight position={[0, 0.25, 0.05]} color="#ffe6cc" intensity={0.9} distance={1.6} decay={2} />
      <pointLight ref={sweep} position={[0, -0.12, -0.4]} color={palette.mint} distance={0.8} visible={false} />
    </>
  );
}
