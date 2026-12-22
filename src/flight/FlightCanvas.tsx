"use client";

import { Environment, Lightformer, useProgress } from "@react-three/drei";
import { Canvas, createPortal, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Noise, Vignette } from "@react-three/postprocessing";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { type PerspectiveCamera, Quaternion, Vector3 } from "three";
import { journey, stopForPath } from "@/content/journey";
import { projectsIn } from "@/content/projects";
import { type ShipView, planetPosition, viewForStop } from "./cameraPath";
import { Cockpit } from "./cockpit/Cockpit";
import { palette, SUN_DIRECTION } from "./palette";
import { setLoadProgress } from "./progress";
import { pickQuality, qualitySettings, type QualityLevel } from "./quality";
import { Planet } from "./space/Planet";
import { Dust } from "./space/Dust";
import { Starfield } from "./space/Starfield";
import { Sun } from "./space/Sun";
import { worlds } from "./worlds";
import styles from "./FlightCanvas.module.css";

export default function FlightCanvas() {
  const [quality] = useState<QualityLevel>(pickQuality);
  const settings = qualitySettings[quality];
  const pathname = usePathname();
  const view = useMemo(() => {
    const stops = journey();
    const stop = stopForPath(pathname, stops) ?? stops[0];
    return viewForStop(stop, stops);
  }, [pathname]);

  return (
    <div className={styles.layer} aria-hidden="true">
      <Canvas dpr={[1, settings.maxPixelRatio]} camera={{ fov: 58, near: 0.05, far: 20000 }} gl={{ antialias: true, powerPreference: "high-performance" }}>
        <color attach="background" args={[palette.space]} />
        <LoadReporter />
        <ShipCamera view={view} />
        <Suspense fallback={null}>
          {view.scene === "space" ? <SpaceScene /> : <SurfaceScene view={view} />}
          <CockpitOnCamera url={settings.cockpitModel} view={view} />
          <Environment resolution={128} frames={1}>
            <Lightformer form="rect" intensity={3} color={palette.sunWarm} position={[-4, 3, 8]} scale={[6, 3, 1]} />
            <Lightformer form="rect" intensity={0.6} color="#6f8fb0" position={[0, 6, -4]} scale={[10, 4, 1]} />
            <Lightformer form="ring" intensity={1.2} color={palette.mint} position={[0, -1, 3]} scale={1.2} />
          </Environment>
        </Suspense>
        {quality === "high" && (
          <EffectComposer multisampling={0}>
            <Bloom mipmapBlur intensity={0.55} luminanceThreshold={0.82} luminanceSmoothing={0.2} />
            <Noise premultiply opacity={0.5} />
            <Vignette offset={0.32} darkness={0.6} />
          </EffectComposer>
        )}
      </Canvas>
    </div>
  );
}

/** Real asset progress for the title screen. */
function LoadReporter() {
  // Subscribed outside render: the loader reports while models are still rendering.
  useEffect(() => useProgress.subscribe((s) => queueMicrotask(() => setLoadProgress(s.progress))), []);
  return null;
}

/** Wider vertical view on tall screens, so the cockpit and the view both fit. */
function fovFor(aspect: number) {
  return aspect >= 1 ? 70 : Math.min(86, 70 + (1 - aspect) * 30);
}

/** Aims the ship at the stop, with a slow roll so it is never frozen, even when stopped. */
function ShipCamera({ view }: { view: ShipView }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const aim = useMemo(() => new Quaternion(), []);
  const roll = useMemo(() => new Quaternion(), []);
  useLayoutEffect(() => {
    const aspect = size.width / size.height;
    camera.fov = fovFor(aspect);
    camera.position.set(...view.position);
    camera.lookAt(new Vector3(...(aspect < 0.8 ? view.lookAtTall : view.lookAt)));
    aim.copy(camera.quaternion);
    camera.updateProjectionMatrix();
  }, [camera, view, size, aim]);
  useFrame((state) => {
    roll.setFromAxisAngle(FORWARD, Math.sin(state.clock.elapsedTime * 0.21) * 0.004);
    camera.quaternion.copy(aim).multiply(roll);
  });
  return null;
}

const FORWARD = new Vector3(0, 0, -1);

/** The cockpit travels with the camera: it is the pilot's seat. */
function CockpitOnCamera({ url, view }: { url: string; view: ShipView }) {
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    scene.add(camera);
    return () => void scene.remove(camera);
  }, [scene, camera]);
  return createPortal(
    <>
      <Cockpit url={url} readout={view.readout} />
      <pointLight position={[0, -0.6, 1.2]} color={palette.mint} intensity={0.6 * view.readout.power + 0.05} distance={3} />
    </>,
    camera,
  );
}

function SpaceScene() {
  const planets = useMemo(() => Object.entries(worlds).filter(([id]) => projectsIn(id as never).length), []);
  return (
    <>
      <Starfield />
      <Sun />
      {planets.map(([id, world]) => (
        <Planet key={id} radius={world!.planet.radius} position={planetPosition(id as never)} look={world!.planet.look} />
      ))}
      <ambientLight intensity={0.04} />
      <directionalLight position={SUN_DIRECTION.clone().multiplyScalar(100)} intensity={2.4} color={palette.sunWarm} />
      <Dust />
    </>
  );
}

function SurfaceScene({ view }: { view: Extract<ShipView, { scene: "surface" }> }) {
  const world = worlds[view.world]!;
  const projects = projectsIn(view.world);
  return <world.Surface projects={projects} />;
}
