"use client";

import { Environment, Lightformer, PerformanceMonitor, useProgress } from "@react-three/drei";
import { Canvas, createPortal, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, Noise, Vignette } from "@react-three/postprocessing";
import { Component, type ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { type DirectionalLight, type Group, type PerspectiveCamera, Vector3 } from "three";
import { journey } from "@/content/journey";
import { projectsIn } from "@/content/projects";
import type { CategoryId } from "@/content/types";
import { Cockpit, type CockpitMotion } from "./cockpit/Cockpit";
import definition from "./cockpit/definition.json";
import { Hologram } from "./cockpit/Hologram";
import { systemMap } from "./cockpit/readout";
import { WindowEffects, type WindowState } from "./cockpit/WindowEffects";
import { SUN_POSITION, planetPosition, towardSun } from "./layout";
import { setFlightMode } from "./mode";
import { palette } from "./palette";
import { setLoadProgress } from "./progress";
import { updateSound } from "./sound";
import { cockpitModel, lowerQuality, pickQuality, qualitySettings, type QualityLevel } from "./quality";
import { Asteroids } from "./space/Asteroids";
import { BlackHole } from "./space/BlackHole";
import { Dust } from "./space/Dust";
import { Planet } from "./space/Planet";
import { Starfield } from "./space/Starfield";
import { Sun } from "./space/Sun";
import { flight, getShared, requestFly } from "./state";
import { LAUNCH } from "./timing";
import { buildTrack, createPose } from "./track";
import { worlds } from "./worlds";
import styles from "./FlightCanvas.module.css";

export default function FlightCanvas() {
  const [start] = useState<QualityLevel>(pickQuality);
  const [level, setLevel] = useState<QualityLevel>(start);
  const settings = qualitySettings[level];

  return (
    <div className={styles.layer} aria-hidden="true">
      <FallBackToText>
        <Canvas
          dpr={[1, settings.maxPixelRatio]}
          camera={{ fov: 70, near: 0.05, far: 200000 }}
          gl={{ antialias: true, powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            setFlightMode(true);
            gl.domElement.addEventListener("webglcontextlost", recoverLostContext);
          }}
        >
          <PerformanceMonitor onDecline={() => setLevel(lowerQuality)} />
          <color attach="background" args={[palette.space]} />
          <LoadReporter />
          <Suspense fallback={null}>
            <Flight model={cockpitModel(start)} detail={settings.particles} />
            <Environment resolution={128} frames={1}>
              <Lightformer form="rect" intensity={3} color={palette.sunWarm} position={[-4, 3, 8]} scale={[6, 3, 1]} />
              <Lightformer form="rect" intensity={0.6} color="#6f8fb0" position={[0, 6, -4]} scale={[10, 4, 1]} />
              <Lightformer form="ring" intensity={1.2} color={palette.mint} position={[0, -1, 3]} scale={1.2} />
            </Environment>
          </Suspense>
          {settings.effects && (
            <EffectComposer multisampling={0}>
              <Bloom mipmapBlur intensity={0.55} luminanceThreshold={0.82} luminanceSmoothing={0.2} />
              <Noise premultiply opacity={0.5} />
              <Vignette offset={0.32} darkness={0.6} />
            </EffectComposer>
          )}
        </Canvas>
      </FallBackToText>
    </div>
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

/** Wider vertical view on tall screens, so the cockpit and the view both fit. */
function fovFor(aspect: number) {
  return aspect >= 1 ? 70 : Math.min(86, 70 + (1 - aspect) * 30);
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const damp = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt));
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Moving the pointer looks around a little; on touch screens, a sideways drag does, without blocking scrolling. */
function usePointerLook() {
  const look = useMemo(() => ({ x: 0, y: 0 }), []);
  useEffect(() => {
    let touchX = -1;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      look.x = (e.clientX / window.innerWidth) * 2 - 1;
      look.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const touchStart = (e: TouchEvent) => (touchX = e.touches[0].clientX);
    const touchMove = (e: TouchEvent) => {
      if (touchX < 0) return;
      look.x = Math.max(-1, Math.min(1, look.x + ((e.touches[0].clientX - touchX) / window.innerWidth) * -2));
      touchX = e.touches[0].clientX;
    };
    const touchEnd = () => {
      touchX = -1;
      look.x = 0;
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("touchstart", touchStart, { passive: true });
    window.addEventListener("touchmove", touchMove, { passive: true });
    window.addEventListener("touchend", touchEnd, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("touchstart", touchStart);
      window.removeEventListener("touchmove", touchMove);
      window.removeEventListener("touchend", touchEnd);
    };
  }, [look]);
  return look;
}

/** Where a world's surface is needed: from the approach to its planet until the ship has left it. */
function worldSpans(stops: ReturnType<typeof journey>) {
  const spans: { category: CategoryId; from: number; to: number }[] = [];
  stops.forEach((stop, i) => {
    if (stop.scene !== "planet" || !stop.category) return;
    let end = i;
    while (stops[end + 1]?.category === stop.category) end++;
    spans.push({ category: stop.category, from: i - 0.6, to: end + 1.05 });
  });
  return spans;
}

/** The ship: the camera on the flight track, the cockpit around it, and the scenes it flies through. */
function Flight({ model, detail }: { model: string; detail: number }) {
  const stops = useMemo(() => journey(), []);
  const size = useThree((s) => s.size);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const scene = useThree((s) => s.scene);
  const tall = size.width / size.height < 0.8;
  const track = useMemo(() => buildTrack(stops, tall), [stops, tall]);
  const map = useMemo(() => systemMap(stops), [stops]);
  const spans = useMemo(() => worldSpans(stops), [stops]);
  const look = usePointerLook();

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
      window: { cloud: 0, heat: 0, tint: 0 } as WindowState,
      cockpit: { lag: { x: 0, y: 0, z: 0 }, stretch: 0, lean: 0 } as CockpitMotion,
      dust: { velocity: new Vector3(), warm: 0 },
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

    // A world is built the first time the ship nears it, then kept (hidden while
    // away), so later passes don't stall while its shaders compile again.
    const needed = spans.filter((s) => flight.f >= s.from && flight.f <= s.to && !mounted.includes(s.category)).map((s) => s.category);
    if (needed.length && needed.join() !== mountedKey.current) {
      mountedKey.current = needed.join();
      setMounted([...mounted, ...needed]);
    }
    if (space.current) space.current.visible = pose.scene === "space";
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
    // Looking at the dashboard leans the pilot toward its main screen, on landscape screens.
    const leanTo = size.width >= size.height && getShared().look === "dash" ? 1 : 0;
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
    camera.fov = fovFor(size.width / size.height) + stretch * 30;
    camera.updateProjectionMatrix();

    // Near the sun the glass tints and warm light fills the cockpit.
    const nearSun = pose.scene === "space" ? smooth(42000, 15000, camera.position.distanceTo(SUN_POSITION)) : 0;
    ship.window.cloud = pose.cloud;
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

  const readout = () => ({ stops, map, surface: pose.scene !== "space", position: camera.position, direction: pose.direction, speed: ship.speed });
  const shipOnMap = () => {
    const here = stops[Math.min(Math.round(flight.f), stops.length - 1)];
    const p = pose.scene !== "space" && here.category ? planetPosition(here.category) : camera.position;
    return map.place(p.x, p.z);
  };

  return (
    <>
      <group ref={space}>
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
        {belt && <Asteroids center={belt.center} across={belt.across} count={Math.round(420 * detail)} />}
        <Dust count={Math.round(500 * detail)} speed={ship.dust} />
        <ambientLight intensity={0.04} />
        <directionalLight ref={sunLight} intensity={2.4} color={palette.sunWarm} />
      </group>
      {mounted.map((category) => {
        const World = worlds[category].Surface;
        return (
          <group key={category} ref={(g) => void (surfaces.current[category] = g)} visible={false}>
            <World projects={projectsIn(category)} detail={detail} />
          </group>
        );
      })}
      {createPortal(
        <>
          <Cockpit url={model} readout={readout} motion={ship.cockpit} />
          <WindowEffects state={ship.window} />
          <Hologram map={map} ship={shipOnMap} />
          <pointLight position={[0, -0.6, 1.2]} color={palette.mint} intensity={0.65} distance={3} />
        </>,
        camera,
      )}
    </>
  );
}
