"use client";

import { Color, Vector3 } from "three";
import type { Project } from "@/content/types";
import { fractal, smoothstep } from "../noise";
import { seeded } from "../random";
import type { WorldAssets } from "./assets";
import { Ground, type GroundLook, inWorld, OnPlan, PLAN, type Relief } from "./ground";
import { SignalBeam, useLandmark } from "./Landmark";
import { Motes, place, type Prop, Props, shapes, strut, surfaces, type Vec3 } from "./props";
import { type Sky, SkyDome, WorldAir } from "./sky";
import type { World } from "./types";

/**
 * Concept Lab: a world still being formed, under a storm. Columns of basalt
 * rise from either side of a river of light. Matterline is two pillars joined
 * by one shared record; Afterhop a chain of posts passing a signal along.
 * All of it is drawn in code: the world loads no files.
 */

/** The river's middle, on the plan, before it wanders. */
const course = (z: number) => 14 * Math.sin(z * 0.017 + 1);
/** How far a point is from the river, to one side or the other. */
const fromRiver: Relief = (x, z) => x - course(z) - fractal(x * 0.006, z * 0.006, 0.5) * 16;

/** On the plan: where each landmark stands. */
const PILLARS = { x: course(-64) * 0.3, z: -64 };
const CHAIN = { x: 2, z: -362 };

const SKY: Sky = {
  sun: new Vector3(-0.5, 0.24, 0.8).normalize(),
  sunColor: new Color(0.5, 0.58, 0.78),
  horizon: new Color(0.135, 0.155, 0.2),
  zenith: new Color(0.03, 0.034, 0.05),
  haze: new Color(0.055, 0.065, 0.088),
  fogDensity: 0.0012,
  clouds: { scale: 2.6, cover: [-0.42, 0.3], shade: new Color(0.018, 0.021, 0.03), lit: new Color(0.17, 0.19, 0.245), amount: 0.96 },
  // Lightning inside the clouds: a soft flash somewhere ahead every few seconds, never a flicker.
  over: /* glsl */ `
    float strike = floor(uTime * 0.4);
    float flash = step(0.55, hash1(strike)) * exp(-fract(uTime * 0.4) * 9.0);
    vec2 away = vec2(d.x, d.y) - vec2(hash1(strike + 3.0) * 1.4 - 0.7, 0.25);
    c += vec3(0.45, 0.75, 1.0) * flash * exp(-dot(away, away) * 9.0) * step(0.0, d.z) * 0.9;
  `,
  lamps: [
    { position: inWorld(PILLARS.x, 15, PILLARS.z + 6), color: new Color(0.35, 1.9, 2.3) },
    { position: inWorld(CHAIN.x, 9, CHAIN.z + 12), color: new Color(0.3, 1.5, 1.6) },
  ],
};

/** Low banks along the river, rising far to the sides. */
const riverBed: Relief = (x, z) => {
  const away = Math.abs(fromRiver(x, z));
  return (
    smoothstep(2, 9, away) * 2.4 +
    fractal(x * 0.009, z * 0.009, 0.8) * 3 * smoothstep(3, 20, away) +
    smoothstep(60, 170, Math.abs(x)) * 16 +
    smoothstep(420, 1000, -z) * 60 * (fractal(x * 0.0016, z * 0.0016, 0.1) * 0.5 + 0.5)
  );
};

const BASALT_GROUND: GroundLook = {
  mark: fromRiver,
  surface: /* glsl */ `
    void surface(vec3 p, vec3 n, float mark, float grain, inout Ground g) {
      float cell = texture(uVolume, vec3(p.xz * 0.121, 0.35)).b;
      g.albedo = mix(vec3(0.028, 0.028, 0.034), vec3(0.11, 0.108, 0.12), smoothstep(0.1, 0.5, cell) * (0.6 + 0.4 * grain));
      // The river: light flowing toward the ship, spilling into cracks in its banks.
      float river = abs(mark);
      float flow = fractal(vec3(p.xz * 0.05 - vec2(0.0, uTime * 0.010), 0.2)) + 0.4 * fractal(vec3(p.xz * 0.23 - vec2(0.0, uTime * 0.03), 0.7));
      g.glow = mix(vec3(0.01, 0.30, 0.40), vec3(0.40, 0.95, 1.0), clamp01(0.4 + flow * 1.1)) * smoothstep(4.6, 1.2, river + flow * 1.5) * 1.25;
      g.glow += vec3(0.05, 0.5, 0.6) * exp(-river * 0.13) * 0.16;
      float crack = fractal(vec3(p.xz * 0.055, 0.9));
      g.glow += vec3(0.1, 0.75, 0.85) * exp(-crack * crack * 3500.0) * 0.55 * exp(-river * 0.02);
    }`,
};

/** Dark columns, jointed across and weathered paler on top; darkest at the foot. */
const BASALT = /* glsl */ `
  void surface(inout Prop p) {
    float tone = fractal(vLocal * 0.12 + vSeed * 7.0);
    float cracks = fractal(vec3(vLocal.xz * 0.5, vLocal.y * 0.09 + vSeed * 3.0));
    p.albedo *= 0.62 + 0.55 * tone + 0.35 * cracks;
    p.albedo *= 1.0 - 0.55 * smoothstep(0.10, 0.02, abs(fract(vLocal.y * 0.21 + vSeed * 5.0 + tone * 0.3) - 0.5));
    p.albedo = mix(p.albedo, vec3(0.24, 0.25, 0.23), step(0.5, p.normal.y) * 0.55);
    p.albedo *= 0.35 + 0.65 * smoothstep(-1.0, 9.0, vWorld.y / ${PLAN.toFixed(1)});
  }`;

/** Columns packed side by side, stepping up and away from the river. */
const COLUMNS = (() => {
  const random = seeded(61);
  const radius = 3.3;
  const list: Prop[] = [];
  for (let i = -26; i <= 26; i++)
    for (let j = 0; j < 86; j++) {
      const x = i * radius * 1.5;
      const z = 40 - (j + (i & 1) * 0.5) * radius * Math.sqrt(3);
      const away = Math.abs(fromRiver(x, z));
      // Open ground around each landmark.
      const open = [PILLARS, CHAIN].some((l) => Math.abs(z - l.z) < 34 && Math.abs(x) < 34);
      if (open || away < 13 || Math.abs(x) < 12 || random() < 0.05) continue;
      const swell = 0.5 + 0.5 * Math.sin(x * 0.071 + 2 * Math.sin(z * 0.031)) * Math.cos(z * 0.049 + x * 0.02);
      const height = 1.5 + (away - 11) * 0.46 * (0.25 + 1.25 * swell) + random() * 2.6;
      list.push(place({ at: [x, -5, z], size: [radius * 0.985, height + 5, radius * 0.985], color: [0.1, 0.102, 0.115], seed: random(), relief: riverBed }));
    }
  return list;
})();

// ---------- Matterline ----------

const pillars = [-1, 1].map((side) => place({ at: [PILLARS.x + side * 13, -2, PILLARS.z], size: [4.2, 33, 4.2], color: [0.07, 0.075, 0.09], seed: 0.3 + side * 0.1 }));
const pillarRings = [-1, 1].flatMap((side) =>
  [5, 11, 17, 23, 29].map((y) => place({ at: [PILLARS.x + side * 13, y, PILLARS.z], size: [4.35, 5, 4.35], color: y === 17 ? [1, 4, 4.4] : [0.25, 1.35, 1.6] })),
);
const bridge = [strut([PILLARS.x - 9.5, 17, PILLARS.z], [PILLARS.x + 9.5, 17, PILLARS.z], 0.42, [1.3, 4.6, 4.8])];
/** The shared record: a page of light with two lines on it, drifting between the pillars. */
const record = (time: number): Prop[] => {
  const y = 11.6 + Math.sin(time * 0.8) * 0.5;
  const turn: Vec3 = [0, Math.sin(time * 0.35) * 0.35, 0];
  return [
    place({ at: [PILLARS.x, y, PILLARS.z + 1.5], size: [7, 9.4, 0.5], turn, color: [0.62, 1.05, 1.12] }),
    place({ at: [PILLARS.x, y + 2.6, PILLARS.z + 1.5], size: [5, 0.5, 1.1], turn, color: [0.02, 0.3, 0.34] }),
    place({ at: [PILLARS.x, y + 5, PILLARS.z + 1.5], size: [5, 0.9, 1.1], turn, color: [0.02, 0.3, 0.34] }),
  ];
};
const RECORD_START = record(0);

function SharedRecord({ project }: { project: Project }) {
  const { lit, bind } = useLandmark(project);
  return (
    <group {...bind}>
      <OnPlan>
        <Props sky={SKY} shape={shapes.hexagon} surface={BASALT} props={pillars} />
        <Props sky={SKY} shape={shapes.thickRing} surface={surfaces.light} props={pillarRings} lit={lit} />
        <Props sky={SKY} shape={shapes.box} surface={surfaces.light} props={bridge} lit={lit} />
        <Props sky={SKY} shape={shapes.box} surface={surfaces.light} props={RECORD_START} move={record} lit={lit} />
      </OnPlan>
      <SignalBeam position={inWorld(PILLARS.x, 22, PILLARS.z).toArray()} lit={lit} />
    </group>
  );
}

// ---------- Afterhop ----------

/** Posts at uneven heights, their caps beating one after the next, joined by thin lines of light. */
const chain = (() => {
  const tops = Array.from({ length: 17 }, (_, i): Vec3 => [
    CHAIN.x + (i / 16 - 0.5) * 62,
    7 + 5 * Math.sin(i * 1.3) + 3 * Math.sin(i * 0.5),
    CHAIN.z + Math.sin(i * 1.9) * 15 - 4 * Math.cos(i * 0.7),
  ]).map(([x, y, z]): Vec3 => [x, y + Math.max(riverBed(x, z), 0), z]);
  return {
    posts: tops.map(([x, y, z], i) => place({ at: [x, -1, z], size: [0.5, y + 1, 0.5], color: [0.16, 0.17, 0.19], seed: i / 17 })),
    caps: tops.map((at, i) => place({ at, size: [1.15, 1.15, 1.15], color: [0.7, 3, 3.1], seed: 1 + i * 0.62 })),
    links: tops.slice(1).map((to, i) => strut(tops[i], to, 0.13, [0.18, 0.8, 0.85])),
  };
})();

function SignalChain({ project }: { project: Project }) {
  const { lit, bind } = useLandmark(project);
  return (
    <group {...bind}>
      <OnPlan>
        <Props sky={SKY} shape={shapes.hexagon} surface={surfaces.plain} props={chain.posts} />
        <Props sky={SKY} shape={shapes.ball} surface={surfaces.light} props={chain.caps} lit={lit} />
        <Props sky={SKY} shape={shapes.box} surface={surfaces.light} props={chain.links} lit={lit} />
      </OnPlan>
      <SignalBeam position={inWorld(CHAIN.x, 12, CHAIN.z).toArray()} lit={lit} />
    </group>
  );
}

const ASH: Vec3 = [0.35, 0.8, 0.9];

function ConceptLabSurface({ projects, detail, assets }: { projects: Project[]; detail: number; assets: WorldAssets }) {
  const matterline = projects.find((p) => p.slug === "matterline");
  const afterhop = projects.find((p) => p.slug === "afterhop");
  return (
    <>
      <SkyDome sky={SKY} />
      <WorldAir sky={SKY} />
      <Ground sky={SKY} relief={riverBed} look={BASALT_GROUND} length={1450} detail={detail} textures={assets.textures} />
      <OnPlan>
        <Props sky={SKY} shape={shapes.hexagon} surface={BASALT} props={COLUMNS} />
      </OnPlan>
      {matterline && <SharedRecord project={matterline} />}
      {afterhop && <SignalChain project={afterhop} />}
      <Motes color={ASH} count={Math.round(400 * detail)} />
    </>
  );
}

export const conceptLab: World = {
  planet: {
    radius: 1000,
    look: {
      surface: "basalt",
      air: [0.42, 0.62, 0.82],
      spin: 4.1,
    },
    nebula: [0.07, 0.09, 0.13, 0.5],
  },
  Surface: ConceptLabSurface,
  exposure: 0.85,
  veil: SKY.horizon,
  sun: SKY.sun,
  hoverViews: [{ position: [-10, 27, 0], lookAt: inWorld(PILLARS.x, 9, PILLARS.z).toArray() }, { position: [-10, 27, 900], lookAt: inWorld(CHAIN.x, 5, CHAIN.z).toArray() }],
  // Down through the storm deck.
  entryPath: [
    [-200, 1000, -2100],
    [-80, 460, -1100],
    [0, 120, -300],
  ],
  // Over the pillars, then down along the river.
  crossPath: [
    [-10, 110, 110],
    [0, 145, 210],
    [-5, 100, 460],
    [-10, 55, 710],
  ],
  exitPath: [
    [0, 90, 1060],
    [-40, 300, 1420],
    [-90, 720, 1950],
    [-130, 1150, 2600],
  ],
};
