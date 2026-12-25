"use client";

import { Environment, Lightformer, PerformanceMonitor, useProgress } from "@react-three/drei";
import { Canvas, createPortal, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { type BloomEffect, EffectPass, ToneMappingMode, type EffectComposer as Composer } from "postprocessing";
import { Component, type ReactNode, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Color, type DirectionalLight, type Group, type PerspectiveCamera, Vector3 } from "three";
import { journey } from "@/content/journey";
import { getLayout, subscribeLayout } from "@/ui/layout";
import { projectsIn } from "@/content/projects";
import type { CategoryId } from "@/content/types";
import { Cockpit, type CockpitMotion } from "./cockpit/Cockpit";
import definition from "./cockpit/definition.json";
import { Hologram } from "./cockpit/Hologram";
import { consoleFor } from "./cockpit/layout";
import { computeReadout } from "./cockpit/readout";
import { seatFor } from "./cockpit/seat";
import { WindowEffects, type WindowState } from "./cockpit/WindowEffects";
import { BLACK_HOLE_POSITION, SUN_POSITION, planetPosition, sunCloseness, towardSun } from "./layout";
import { lookNow } from "./look";
import { setFlightMode } from "./mode";
import { palette } from "./palette";
import { setLoadProgress } from "./progress";
import { updateSound } from "./sound";
import { assetTier, cockpitModel, lowerQuality, pickQuality, qualitySettings, raiseQuality, type QualityLevel } from "./quality";
import { Asteroids } from "./space/Asteroids";
import { BlackHole } from "./space/BlackHole";
import { Dust } from "./space/Dust";
import { Planet } from "./space/Planet";
import { Nebula, type NebulaTint, Starfield } from "./space/Starfield";
import { Sun } from "./space/Sun";
import { flight, getShared, requestFly } from "./state";
import { LAUNCH } from "./timing";
import { buildTrack, createPose } from "./track";
import { worlds } from "./worlds";
import { getAssetsVersion, heldWorlds, loadWorld, releaseWorld, subscribeAssets, type Tier, worldAssets } from "./worlds/assets";
import { worldSpans } from "./holds";
import styles from "./FlightCanvas.module.css";

export default function FlightCanvas() {
  const [start] = useState<QualityLevel>(pickQuality);
  const [level, setLevel] = useState<QualityLevel>(start);
  const settings = qualitySettings(level);

  return (
    <div className={styles.layer} aria-hidden="true">
      <FallBackToText>
        <Canvas
          dpr={Math.min(window.devicePixelRatio, settings.pixelRatio)}
          camera={{ fov: 70, near: 0.05, far: 200000 }}
          gl={{ antialias: true, powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            setFlightMode(true);
            gl.domElement.addEventListener("webglcontextlost", recoverLostContext);
          }}
        >
          <PerformanceMonitor flipflops={3} onIncline={() => setLevel(raiseQuality)} onDecline={() => setLevel(lowerQuality)} />
          <color attach="background" args={[palette.space]} />
          <LoadReporter />
          <WorldLoading tier={assetTier(start)} />
          <Suspense fallback={null}>
            <Flight model={cockpitModel(start)} detail={settings.particles} />
            <Environment resolution={128} frames={1}>
              <Lightformer form="rect" intensity={3} color={palette.sunWarm} position={[-4, 3, 8]} scale={[6, 3, 1]} />
              <Lightformer form="rect" intensity={0.6} color="#6f8fb0" position={[0, 6, -4]} scale={[10, 4, 1]} />
              <Lightformer form="ring" intensity={1.2} color={palette.mint} position={[0, -1, 3]} scale={1.2} />
            </Environment>
          </Suspense>
          <Picture effects={settings.effects} />
        </Canvas>
      </FallBackToText>
    </div>
  );
}

/**
 * Bloom blurs its brightest pixels across the whole picture, so on a phone one
 * pixel past what its colors can hold would turn all of it black. This keeps
 * every pixel that bloom reads within bounds.
 */
function boundBloom(bloom: BloomEffect | null) {
  const material = bloom?.luminanceMaterial;
  if (!material) return;
  material.fragmentShader = material.fragmentShader.replace("texture2D(inputBuffer,vUv)", "clamp(texture2D(inputBuffer,vUv),0.0,64.0)");
  material.needsUpdate = true;
}

/**
 * The finished picture, the same at every quality level: one tone mapping,
 * dithered so gradients don't band. Effects are added at the best level only.
 */
function Picture({ effects }: { effects: boolean }) {
  const composer = useRef<Composer>(null);
  useFrame(() => {
    for (const pass of composer.current?.passes ?? []) if (pass instanceof EffectPass && !pass.dithering) pass.dithering = true;
  });
  return (
    <EffectComposer ref={composer} multisampling={0}>
      <>
        {effects && <Bloom ref={boundBloom} mipmapBlur intensity={0.55} luminanceThreshold={0.82} luminanceSmoothing={0.2} />}
        {effects && <Noise premultiply opacity={0.5} />}
        {effects && <Vignette offset={0.32} darkness={0.6} />}
      </>
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}

let recoveries = 0;

/**
 * A lost graphics context (a driver reset, too many tabs): show the text
 * version, then start a fresh canvas a moment later. After repeated losses
 * the text version stays.
 */
function recoverLostContext(e: Event) {
  e.preventDefault();
  setFlightMode(false);
  if (++recoveries <= 2) setTimeout(() => setFlightMode(true), 1500);
}

/** If the 3D can't start at all, the page shows its text version instead. */
class FallBackToText extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    setFlightMode(false);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Real asset progress for the title screen. */
function LoadReporter() {
  // Subscribed outside render: the loader reports while models are still rendering.
  useEffect(() => useProgress.subscribe((s) => queueMicrotask(() => setLoadProgress(s.progress))), []);
  return null;
}

/** The picture's exposure in space: planets in full sun, and the sun itself, without washing out. */
const SPACE_EXPOSURE = 0.85;

/** Radians per second around the sun: once in about 80 seconds. */
const ORBIT_RATE = (2 * Math.PI) / 80;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Moving a mouse looks around a little. Phones look around with look.ts. */
function usePointerLook() {
  const look = useMemo(() => ({ x: 0, y: 0 }), []);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      look.x = (e.clientX / window.innerWidth) * 2 - 1;
      look.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, [look]);
  return look;
}

/** The ship: the camera on the flight track, the cockpit around it, and the scenes it flies through. */
/**
 * Loads each world's files ahead of the ship: while it is at the stop before
 * the world. Phones keep only the worlds the ship is in and the next one;
 * computers keep what they load. Runs from the first frame, before the cockpit
 * has loaded. (Until a world is in, the controller holds the ship in its clouds: holds.ts.)
 */
function WorldLoading({ tier }: { tier: Tier }) {
  const gl = useThree((s) => s.gl);
  const spans = useMemo(() => worldSpans(journey()), []);
  useFrame(() => {
    // Every world the ship is in (two, between planets: the one it is leaving and the one ahead) and the next.
    const wanted = [...spans.filter((s) => flight.f >= s.from && flight.f <= s.to), spans.find((s) => s.from > flight.f)].flatMap((s) => (s ? [s.category] : []));
    for (const category of wanted) loadWorld(category, tier, gl);
    if (tier === "phone") for (const category of heldWorlds()) if (category !== "space" && !wanted.includes(category)) releaseWorld(category);
    // Space's files, after the first world's have started.
    loadWorld("space", tier, gl);
  });
  return null;
}

function Flight({ model, detail }: { model: string; detail: number }) {
  const stops = useMemo(() => journey(), []);
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const layout = useSyncExternalStore(subscribeLayout, getLayout, () => "desktop" as const);
  const kind = consoleFor(layout);
  const seat = useMemo(() => {
    // The layer's margins hold what the notch and the browser's bars take (FlightCanvas.module.css).
    const edges = getComputedStyle(gl.domElement.closest(`.${styles.layer}`)!);
    return seatFor(layout, { width: size.width, height: size.height, right: parseFloat(edges.scrollMarginRight), bottom: parseFloat(edges.scrollMarginBottom) });
  }, [layout, size.width, size.height, gl]);
  useEffect(() => {
    // For the page's parts that follow the window: the buttons at its edges.
    const { style } = document.documentElement;
    style.setProperty("--window-w", `${seat.window.width}px`);
    style.setProperty("--window-h", `${seat.window.height}px`);
    camera.setViewOffset(size.width, size.height, -seat.ahead.x, -seat.ahead.y, size.width, size.height);
  }, [seat, camera, size.width, size.height]);
  const track = useMemo(() => buildTrack(stops), [stops]);
  const spans = useMemo(() => worldSpans(stops), [stops]);
  // The nebula glows in each planet's color near it, warm near the sun and the black hole.
  const nebulaTints = useMemo<NebulaTint[]>(
    () => [
      ...spans.map(({ category }) => ({ position: planetPosition(category), reach: 14000, color: worlds[category].planet.nebula })),
      { position: SUN_POSITION, reach: 42000, color: [0.3, 0.12, 0.04, 0.5] },
      { position: BLACK_HOLE_POSITION, reach: 30000, color: [0.16, 0.07, 0.03, 0.4] },
    ],
    [spans],
  );
  const look = usePointerLook();
  // Re-rendered as worlds' files arrive and go.
  useSyncExternalStore(subscribeAssets, getAssetsVersion, () => 0);

  const pose = useMemo(() => createPose(), []);
  const ship = useMemo(
    () => ({
      previous: new Vector3(),
      previousScene: "",
      speed: 0,
      velocity: new Vector3(),
      yaw: 0,
      pitch: 0,
      roll: 0,
      lookX: 0,
      lookY: 0,
      window: { cloud: 0, veil: new Color(1, 1, 1), heat: 0, tint: 0 } as WindowState,
      cockpit: { lag: { x: 0, y: 0, z: 0 }, stretch: 0, lean: 0, look: { right: 0, up: 0 } } as CockpitMotion,
      dust: { velocity: new Vector3(), warm: 0 },
      /** Around the sun: how far, in radians, and how fast. */
      orbit: { angle: 0, rate: 0 },
    }),
    [],
  );

  // The first crossing between planets passes through an asteroid field.
  const belt = useMemo(() => {
    const leg = stops.findIndex((s, i) => s.scene === "project" && stops[i + 1] && stops[i + 1].category !== s.category);
    if (leg < 0) return null;
    const p = track.pose(leg + 0.8, createPose());
    return { center: p.position.clone(), across: p.direction.clone() };
  }, [stops, track]);

  const space = useRef<Group>(null);
  const surfaces = useRef<Partial<Record<CategoryId, Group | null>>>({});
  const sunLight = useRef<DirectionalLight>(null);
  const [mounted, setMounted] = useState<CategoryId[]>([]);
  const mountedKey = useRef("");

  useEffect(() => {
    scene.add(camera);
    return () => void scene.remove(camera);
  }, [scene, camera]);

  const forward = useMemo(() => new Vector3(), []);
  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.1);
    const t = state.clock.elapsedTime;
    const moving = flight.motion;
    track.pose(flight.f, pose);

    // At its stop the ship circles the sun; leaving, it swings back onto its course.
    const { orbit } = ship;
    const hold = track.orbitHold(flight.f);
    if (!moving || hold === 0) orbit.angle = orbit.rate = 0;
    else {
      orbit.rate = damp(orbit.rate, hold === 1 ? ORBIT_RATE : 0, 0.8, dt);
      orbit.angle += orbit.rate * dt;
      if (hold === 1 && orbit.angle > Math.PI) orbit.angle -= 2 * Math.PI;
      track.orbit(orbit.angle * hold, pose);
    }

    // A world is built once its files are in and the ship nears it, then kept
    // (hidden while away), so later passes don't stall while its shaders
    // compile again. Worlds freed on phones go with their files.
    const kept = mounted.filter((category) => worldAssets(category));
    const added = spans.filter((s) => flight.f >= s.from && flight.f <= s.to && worldAssets(s.category) && !kept.includes(s.category)).map((s) => s.category);
    const next = [...kept, ...added];
    if (next.join() !== mounted.join() && next.join() !== mountedKey.current) {
      mountedKey.current = next.join();
      setMounted(next);
    }
    if (space.current) space.current.visible = pose.scene === "space";
    gl.toneMappingExposure = pose.scene === "space" ? SPACE_EXPOSURE : worlds[pose.scene].exposure;
    for (const [category, group] of Object.entries(surfaces.current)) if (group) group.visible = pose.scene === category;

    // Speed through the scene, for the dashboard and the streaks.
    if (pose.scene === ship.previousScene && dt > 0) {
      ship.velocity.copy(pose.position).sub(ship.previous).divideScalar(dt);
      ship.speed = damp(ship.speed, ship.velocity.length(), 6, dt);
    }
    ship.previous.copy(pose.position);
    ship.previousScene = pose.scene;

    // Banking into turns, the cockpit lagging a little behind the turn, and a slow drift.
    const yaw = Math.atan2(-pose.direction.x, pose.direction.z);
    const pitch = Math.asin(Math.max(-1, Math.min(1, pose.direction.y)));
    const yawRate = dt > 0 ? wrapAngle(yaw - ship.yaw) / dt : 0;
    const pitchRate = dt > 0 ? (pitch - ship.pitch) / dt : 0;
    ship.yaw = yaw;
    ship.pitch = pitch;
    ship.roll = damp(ship.roll, moving ? Math.max(-0.35, Math.min(0.35, yawRate * 0.45)) : 0, 3, dt);
    const lag = ship.cockpit.lag;
    lag.y = damp(lag.y, moving ? Math.max(-0.03, Math.min(0.03, -yawRate * 0.02)) : 0, 4, dt);
    lag.x = damp(lag.x, moving ? Math.max(-0.02, Math.min(0.02, pitchRate * 0.015)) : 0, 4, dt);
    lag.z = damp(lag.z, -ship.roll * 0.08, 4, dt);
    ship.lookX = damp(ship.lookX, moving ? look.x : 0, 2.5, dt);
    ship.lookY = damp(ship.lookY, moving ? look.y : 0, 2.5, dt);

    // The launch shakes the hull; so does the heat of entry.
    const launch = flight.launch;
    const shake = moving ? (launch >= 0 ? smooth(1.6, 2.4, launch) * (1 - smooth(4.5, 6.4, launch)) * 0.006 : 0) + pose.heat * 0.003 : 0;

    camera.position.copy(pose.position);
    camera.lookAt(forward.copy(pose.position).add(pose.direction));
    if (moving) {
      camera.rotateZ(ship.roll + Math.sin(t * 0.21) * 0.004 + (Math.random() - 0.5) * shake);
      camera.rotateY(-ship.lookX * 0.06 + Math.sin(t * 0.13) * 0.004 + (Math.random() - 0.5) * shake);
      camera.rotateX(-ship.lookY * 0.035 + Math.sin(t * 0.17) * 0.003 + (Math.random() - 0.5) * shake);
    }
    // The pilot looks a little below the line of flight, toward the dash.
    camera.rotateX(-seat.gaze);
    // Looking around the cockpit: on phones only, as desktop shows all of it.
    const { look: around } = ship.cockpit;
    const to = kind === "phone" ? lookNow(seat, dt) : { right: 0, up: 0 };
    around.right = moving ? damp(around.right, to.right, 9, dt) : to.right;
    around.up = moving ? damp(around.up, to.up, 9, dt) : to.up;
    camera.rotateY(-around.right);
    camera.rotateX(around.up);
    // An open page on desktop leans the pilot toward the main display.
    const leanTo = kind === "desktop" && getShared().page !== "flight" ? 1 : 0;
    ship.cockpit.lean = moving ? damp(ship.cockpit.lean, leanTo, 5, dt) : leanTo;
    if (ship.cockpit.lean > 0.001) {
      const { pitch, move } = definition.lean;
      camera.translateX(move[0] * ship.cockpit.lean);
      camera.translateY(move[1] * ship.cockpit.lean);
      camera.translateZ(move[2] * ship.cockpit.lean);
      camera.rotateX(-pitch * ship.cockpit.lean);
    }
    const stretch = moving ? Math.max(pose.fall * 0.3, flight.wake) : 0;
    ship.cockpit.stretch = stretch;
    camera.fov = seat.fov + stretch * 30;
    camera.updateProjectionMatrix();

    // Near the sun the glass tints and warm light fills the cockpit.
    const nearSun = pose.scene === "space" ? sunCloseness(camera.position) : 0;
    ship.window.cloud = pose.cloud;
    // Clouds are only ever those of the world being entered or left: the one the leg starts from.
    const { category } = stops[Math.min(Math.floor(flight.f), track.last)];
    if (category) ship.window.veil = worlds[category].veil;
    ship.window.heat = moving ? pose.heat : 0;
    ship.window.tint = nearSun * 0.9;

    const surface = pose.scene !== "space";
    const launching = flight.launch >= 0 ? (flight.launch - LAUNCH.departAt + 0.6) / (LAUNCH.duration - LAUNCH.departAt) : -1;
    updateSound({
      engine: Math.min(1, flight.power * 0.3 + ship.speed / (surface ? 400 : 12000)),
      rumble: launching > 0 && launching < 1 ? Math.sin(Math.PI * launching) : 0,
      wind: Math.min(1, ship.window.cloud + ship.window.heat),
      world: surface ? (pose.scene as CategoryId) : null,
    });
    ship.dust.velocity.copy(ship.velocity);
    ship.dust.warm = nearSun;
    if (sunLight.current) {
      sunLight.current.position.copy(camera.position).addScaledVector(towardSun(camera.position), 100);
      sunLight.current.target.position.copy(camera.position);
      sunLight.current.target.updateMatrixWorld();
      sunLight.current.intensity = 2.4 + nearSun * 5;
    }
  });

  const readout = () => computeReadout(stops, { surface: pose.scene !== "space", position: camera.position, speed: ship.speed });

  const spaceFiles = worldAssets("space");
  return (
    <>
      <group ref={space}>
        <Nebula tints={nebulaTints} />
        <Starfield count={Math.round(12000 * detail)} />
        <Sun />
        <BlackHole />
        {spans.map(({ category }) => {
          const world = worlds[category];
          const planetStop = stops.findIndex((s) => s.key === category);
          const firstLandmark = stops[planetStop + 1];
          return (
            <Planet
              key={category}
              radius={world.planet.radius}
              position={planetPosition(category)}
              look={world.planet.look}
              onSelect={() => requestFly(Math.round(flight.f) === planetStop && firstLandmark ? firstLandmark.key : category)}
            />
          );
        })}
        {belt && <Asteroids center={belt.center} across={belt.across} count={Math.round(420 * detail)} model={spaceFiles?.models.asteroids} />}
        <Dust count={Math.round(500 * detail)} speed={ship.dust} />
        <ambientLight intensity={0.12} />
        <directionalLight ref={sunLight} intensity={2.4} color={palette.sunWarm} />
      </group>
      {mounted.map((category) => {
        const World = worlds[category].Surface;
        const assets = worldAssets(category);
        // A world whose files were just freed (phones) goes before it draws again.
        if (!assets) return null;
        return (
          <group key={category} ref={(g) => void (surfaces.current[category] = g)} visible={false}>
            <World projects={projectsIn(category)} detail={detail} assets={assets} />
          </group>
        );
      })}
      {createPortal(
        <>
          <Cockpit url={model} kind={kind} seat={seat} readout={readout} motion={ship.cockpit} />
          <WindowEffects state={ship.window} />
          {kind === "desktop" && <Hologram />}
          <pointLight position={[0, -0.6, 1.2]} color={palette.mint} intensity={1} distance={3} />
        </>,
        camera,
      )}
    </>
  );
}
