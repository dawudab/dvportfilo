"use client";

import { useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  CanvasTexture,
  Color,
  type Material,
  type Mesh,
  MeshBasicMaterial,
  type MeshStandardMaterial,
  SRGBColorSpace,
} from "three";
import { palette } from "../palette";
import { createCanopyGlass } from "./glass";
import { createInstrumentCanvas, drawInstruments, type InstrumentReadout } from "./instruments";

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

export function Cockpit({ url, readout }: { url: string; readout: InstrumentReadout }) {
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

  useEffect(() => {
    const font = getComputedStyle(document.documentElement).getPropertyValue("--font-text").trim() || "sans-serif";
    drawInstruments(screenTexture.image as HTMLCanvasElement, readout, font);
    screenTexture.needsUpdate = true;
    lamps.forEach((lamp) => (lamp.emissiveIntensity = 0.15 + readout.power * 0.85));
  }, [readout, screenTexture, lamps]);

  return (
    <group rotation={[SEAT_PITCH, Math.PI, 0]}>
      <primitive
        object={model}
        position={[-PILOT_EYE[0], -PILOT_EYE[1] - (tall ? TALL_SCREEN_LIFT : 0), -PILOT_EYE[2]]}
      />
    </group>
  );
}
