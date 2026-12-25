"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Color, type Group, type Object3D, Vector3 } from "three";
import type { Project } from "@/content/types";
import { fractal, smoothNoise, smoothstep } from "../noise";
import type { WorldAssets } from "./assets";
import { Ground, type GroundLook, heightOf, inWorld, OnPlan, PLAN, type Relief } from "./ground";
import { SignalBeam, useLandmark } from "./Landmark";
import { pieceHeight, pieces } from "./models";
import { Motes, place, type Prop, Props, shapes, surfaces, type Vec3 } from "./props";
import { type Sky, SkyDome, WorldAir } from "./sky";
import type { World } from "./types";

/**
 * Partnerships: a snow valley between sharp mountains, under an aurora.
 * DevBrief is the radio tower at its heart, sending rings of signal out over
 * the dishes and a lit cabin at its foot.
 */

/** The tower, on the plan. */
const TOWER = { x: -4, z: -72, height: 50 };

const SKY: Sky = {
  sun: new Vector3(0.55, 0.2, 0.72).normalize(),
  sunColor: new Color(0.62, 0.58, 0.7),
  horizon: new Color(0.11, 0.145, 0.235),
  zenith: new Color(0.008, 0.018, 0.055),
  haze: new Color(0.06, 0.085, 0.145),
  fogDensity: 0.0005,
  clouds: { scale: 1.5, cover: [0.1, 0.8], shade: new Color(0.01, 0.018, 0.042), lit: new Color(0.07, 0.1, 0.17), amount: 0.6 },
  stars: true,
  // The aurora: slow curtains, green low down and violet above.
  over: /* glsl */ `
    if (d.y > 0.03) {
      vec2 at = d.xz / (d.y + 0.22);
      vec3 sway = warp(vec3(at * 0.10, uTime * 0.004));
      float fold = fractal(vec3(at.x * 0.13 + sway.x * 0.12, at.y * 0.03, uTime * 0.003));
      float rays = 0.55 + 0.72 * texture(uVolume, vec3(at.x * 0.9 + sway.y * 0.3, 0.3, uTime * 0.006)).r;
      vec3 hue = mix(vec3(0.10, 0.95, 0.50), vec3(0.45, 0.25, 0.95), smoothstep(0.12, 0.62, d.y));
      c += hue * exp(-fold * fold * 90.0) * rays * 0.62 * smoothstep(0.04, 0.2, d.y) * smoothstep(1.0, 0.45, d.y);
    }
  `,
  lamps: [{ position: inWorld(TOWER.x, 30, TOWER.z + 6), color: new Color(0.42, 0.55, 0.9) }],
};

/** A valley floor, climbing into ridged mountains on both sides and ahead. */
const valley: Relief = (x, z) => {
  const ridge = (scale: number, shift: number, channel: "red" | "green") =>
    1 - Math.abs(smoothNoise(x * 0.0019 * scale + shift, z * 0.0019 * scale + shift, 0.35 * scale + shift, channel) * 2.5 - 1.25);
  const n1 = ridge(1, 0, "red");
  const n2 = ridge(2.13, 0.3, "green");
  const n3 = ridge(4.7, 0.6, "red");
  const rise = Math.min(1.15, smoothstep(36, 210, Math.abs(x + 4)) * 0.75 + smoothstep(130, 520, -z) * 0.8);
  return rise * (n1 * n1 * 105 + n2 * n1 * 52 + n3 * n2 * 22 + fractal(x * 0.031, z * 0.031, 0.2) * 7) + fractal(x * 0.012, z * 0.012, 0.9) * 1.7;
};

const SNOW: GroundLook = {
  flat: { files: "snow", tile: 22 },
  steep: { files: "ice", tile: 60 },
  surface: /* glsl */ `
    void surface(vec3 p, vec3 n, float mark, float grain, inout Ground g) {
      float rock = smoothstep(0.30, 0.46, 1.0 - n.y + 0.10 * grain + 0.08 * fractal(vec3(p.xz * 0.04, 0.5)));
      g.albedo = mix(vec3(0.74, 0.80, 0.90), mix(vec3(0.10, 0.105, 0.13), vec3(0.22, 0.215, 0.23), 0.5 + 0.5 * grain), rock);
      g.relief = mix(0.35, 1.4, rock);
      g.sparkle = (1.0 - rock) * step(0.993, texture(uVolume, vec3(p.xz * 3.1, 0.2)).r + 0.32) * exp(-length(vWorld - cameraPosition) * 0.01);
    }`,
};

/** A copy of a one-piece model, sized to stand this tall. */
function useStanding(model: Object3D, height: number) {
  return useMemo(() => {
    const piece = pieces(model)[0];
    return { object: piece.clone(), scale: height / pieceHeight(piece) };
  }, [model, height]);
}

/** A satellite dish, searching slowly from side to side. */
function Dish({ model, x, z, height, facing }: { model: Object3D; x: number; z: number; height: number; facing: number }) {
  const { object, scale } = useStanding(model, height);
  const turning = useRef<Group>(null);
  useFrame((state) => {
    if (turning.current) turning.current.rotation.y = facing + Math.sin(state.clock.elapsedTime * 0.08 + x) * 0.5;
  });
  const at = inWorld(x, 0, z);
  return (
    <group ref={turning} position={[at.x, heightOf(valley)(at.x, at.z) - 0.5, at.z]}>
      <primitive object={object} scale={scale} />
    </group>
  );
}

const DISHES = [
  { x: -26, z: -84, height: 34, facing: 0.5 },
  { x: 26, z: -98, height: 42, facing: -0.5 },
  { x: -52, z: -150, height: 38, facing: 0.9 },
];

const CABIN = { x: -16, z: -64 };
const cabin = [
  place({ at: [CABIN.x, -1, CABIN.z], size: [9, 4.6, 6], color: [0.16, 0.07, 0.055], seed: 0.4, relief: valley }),
  place({ at: [CABIN.x, 3.6, CABIN.z], size: [9.8, 0.7, 6.8], color: [0.62, 0.66, 0.74], seed: 0.4, relief: valley }),
];
const cabinWindows = [-2.6, 0, 2.6].map((x) => place({ at: [CABIN.x + x, 0.9 + Math.max(valley(CABIN.x, CABIN.z), 0), CABIN.z + 3.1], size: [1.5, 1.4, 0.1], color: [2.4, 1.35, 0.55] }));

const top = Math.max(valley(TOWER.x, TOWER.z), 0) + TOWER.height;
/** Rings of signal, widening from the top of the tower and fading. */
const signal = (time: number): Prop[] =>
  [0, 1, 2, 3].map((i) => {
    const out = (time * 0.17 + i / 4) % 1;
    const strength = (1 - out) ** 1.6 * smoothstep(0, 0.08, out) * 1.5;
    return place({ at: [TOWER.x, top + 2, TOWER.z], size: [3 + out * 48, 6, 3 + out * 48], turn: [0.16, 0, 0], color: [strength * 0.55, strength * 1.1, strength * 1.7] });
  });
const SIGNAL_START = signal(0);
/** The tower's warning light, on and off. */
const beacon = (time: number): Prop[] => {
  const on = Math.sin(time * 2.2) > -0.2 ? 1 : 0.35;
  return [place({ at: [TOWER.x, top + 0.6, TOWER.z], size: [0.8, 0.8, 0.8], color: [4.2 * on, 0.5 * on, 0.3 * on] })];
};
const BEACON_START = beacon(0);

function TowerModel({ model }: { model: Object3D }) {
  const { object, scale } = useStanding(model, TOWER.height * PLAN);
  const at = inWorld(TOWER.x, valley(TOWER.x, TOWER.z), TOWER.z);
  return <primitive object={object} position={at} scale={scale} />;
}

/** DevBrief: the radio tower, its signal and the cabin that runs it. */
function SignalTower({ project, model }: { project: Project; model?: Object3D }) {
  const { lit, bind } = useLandmark(project);
  return (
    <group {...bind}>
      {model && <TowerModel model={model} />}
      <OnPlan>
        <Props sky={SKY} shape={shapes.box} surface={surfaces.plain} props={cabin} />
        <Props sky={SKY} shape={shapes.box} surface={surfaces.light} props={cabinWindows} lit={lit} />
        <Props sky={SKY} shape={shapes.ball} surface={surfaces.light} props={BEACON_START} move={beacon} lit={lit} />
        <Props sky={SKY} shape={shapes.thinRing} surface={surfaces.signal} props={SIGNAL_START} move={signal} lit={lit} additive />
      </OnPlan>
      <SignalBeam position={inWorld(TOWER.x, top, TOWER.z).toArray()} lit={lit} />
    </group>
  );
}

const SNOWFALL: Vec3 = [0.9, 1, 1.15];

function PartnershipsSurface({ projects, detail, assets }: { projects: Project[]; detail: number; assets: WorldAssets }) {
  const { textures, models } = assets;
  return (
    <>
      <SkyDome sky={SKY} />
      <WorldAir sky={SKY} intensity={2.6} />
      <Ground sky={SKY} relief={valley} look={SNOW} length={1100} detail={detail} textures={textures} />
      {models.dish && DISHES.map((d) => <Dish key={d.x} model={models.dish} {...d} />)}
      {projects[0] && <SignalTower project={projects[0]} model={models.tower} />}
      <Motes color={SNOWFALL} count={Math.round(500 * detail)} />
      <directionalLight position={SKY.sun.clone().multiplyScalar(1000)} intensity={3} color={SKY.sunColor} />
    </>
  );
}

export const partnerships: World = {
  planet: {
    radius: 1150,
    look: {
      surface: "ice",
      air: [0.52, 0.72, 1.05],
      spin: 1.2,
      rings: true,
    },
    nebula: [0.08, 0.1, 0.22, 0.6],
  },
  Surface: PartnershipsSurface,
  exposure: 0.85,
  veil: SKY.horizon,
  sun: SKY.sun,
  hoverViews: [{ position: [0, 27, 0], lookAt: inWorld(TOWER.x, 14, TOWER.z).toArray() }],
  entryPath: [
    [60, 1000, -2100],
    [30, 460, -1100],
    [10, 140, -320],
  ],
  // Past the tower's side and steeply up, over the mountains at the valley's head.
  exitPath: [
    [-60, 110, 160],
    [-60, 330, 400],
    [-20, 760, 850],
    [40, 1250, 1500],
  ],
};
