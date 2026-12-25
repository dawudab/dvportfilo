"use client";

import { useMemo } from "react";
import { Color, LatheGeometry, type Object3D, Quaternion, Vector2, Vector3 } from "three";
import type { Project } from "@/content/types";
import { fractal, smoothstep } from "../noise";
import { seeded } from "../random";
import type { WorldAssets } from "./assets";
import { Ground, type GroundLook, heightOf, OnPlan, PLAN, type Relief } from "./ground";
import { SignalBeam, useLandmark } from "./Landmark";
import { type Placement, pieceHeight, pieces, Scatter, scatterAround } from "./models";
import { Motes, place, type Prop, Props, shapes, surfaces, type Vec3 } from "./props";
import { type Sky, SkyDome, WorldAir } from "./sky";
import type { World } from "./types";

/**
 * Creative & Games: a wild forest of giant glowing mushrooms under a green
 * dusk, light running through the ground. Rookwild is a gate of standing
 * stones with a ring of gold inside, and the way out flies through it.
 */

/** The gate, on the plan: its middle and its size. */
const GATE = { y: 11.5, z: -62, radius: 11.6 };

const SKY: Sky = {
  sun: new Vector3(0.45, 0.34, 0.7).normalize(),
  sunColor: new Color(0.42, 0.56, 0.4),
  horizon: new Color(0.07, 0.175, 0.165),
  zenith: new Color(0.012, 0.04, 0.07),
  haze: new Color(0.022, 0.085, 0.085),
  fogDensity: 0.00193,
  clouds: { scale: 1.9, cover: [-0.1, 0.5], shade: new Color(0.01, 0.032, 0.042), lit: new Color(0.1, 0.22, 0.19), amount: 0.85 },
  lamps: [{ position: new Vector3(0, 13, 56).multiplyScalar(PLAN), color: new Color(3.2, 2.0, 0.6) }],
};

/** Rolling ground, level along the way to the gate. */
const forestFloor: Relief = (x, z) =>
  fractal(x * 0.0042, z * 0.0042, 0.7) * 17 * smoothstep(8, 60, Math.abs(x)) +
  smoothstep(25, 120, Math.abs(x + 6)) * 12 +
  fractal(x * 0.031, z * 0.031, 0.1) * 1.8 +
  smoothstep(300, 900, -z) * 70 * (fractal(x * 0.0014, z * 0.0014, 0.9) * 0.5 + 0.5);

const MOSS: GroundLook = {
  flat: { files: "moss", tile: 12 },
  steep: { files: "terrain", tile: 18 },
  surface: /* glsl */ `
    void surface(vec3 p, vec3 n, float mark, float grain, inout Ground g) {
      g.albedo = mix(vec3(0.010, 0.05, 0.032), vec3(0.055, 0.13, 0.04), 0.5 + 0.5 * fractal(vec3(p.xz * 0.03, 0.3)));
      g.albedo = mix(g.albedo, vec3(0.12, 0.17, 0.05), smoothstep(0.1, 0.5, grain) * 0.6);
      g.albedo = mix(g.albedo, vec3(0.035, 0.035, 0.03), smoothstep(0.12, 0.3, 1.0 - n.y) * 0.7);
      g.relief = 1.0;
      // Veins of light, and spores resting on the moss.
      float vein = fractal(vec3(p.xz * 0.028, 0.6));
      g.glow = vec3(0.12, 0.9, 0.55) * exp(-vein * vein * 1500.0) * 0.55 * (0.7 + 0.3 * sin(uTime * 0.7 + p.z * 0.05));
      g.glow += vec3(0.75, 1.0, 0.4) * smoothstep(0.8, 0.9, texture(uVolume, vec3(p.xz * 0.33, 0.5)).g) * 0.8;
    }`,
};

// ---------- The giant mushrooms ----------

/** One mushroom, 1 tall: up the stem, out under the cap along the gills, and over the cap. */
const mushroomShape = () => {
  const stem = Array.from({ length: 8 }, (_, i) => {
    const t = i / 7;
    return new Vector2(0.085 + 0.06 * (1 - t) ** 3 + 0.035 * t * t, t * 0.76);
  });
  const gills = Array.from({ length: 5 }, (_, i) => {
    const t = 1 - i / 4;
    return new Vector2(0.5 - 0.39 * t, 0.672 + 0.075 * Math.sin(t * 1.5));
  });
  const cap = Array.from({ length: 11 }, (_, i) => {
    const a = (1 - i / 10) * 1.72;
    return new Vector2(0.52 * Math.sin(a), 0.7 + 0.3 * Math.cos(a));
  });
  // A point doubled is a crease.
  return new LatheGeometry([...stem, stem[7], ...gills, gills[4], ...cap], 26);
};
/** Where each part ends along the shape (its texture's v). */
const PARTS = { stem: 7.5 / 25, gills: 13.5 / 25 };

const MUSHROOM = /* glsl */ `
  void surface(inout Prop p) {
    if (vShape.y < ${PARTS.stem.toFixed(3)}) {
      float up = vShape.y / ${PARTS.stem.toFixed(3)};
      p.albedo = vec3(0.16, 0.19, 0.15) * (0.75 + 0.5 * fractal(vec3(vLocal.xz * 0.5, vLocal.y * 0.05) + vSeed));
      p.glow = vColor * 0.16 * (0.15 + up * up);
    } else if (vShape.y < ${PARTS.gills.toFixed(3)}) {
      float gill = 0.55 + 0.45 * sin(atan(vLocal.x, vLocal.z) * 64.0);
      p.albedo = vColor * 0.4;
      p.glow = vColor * (0.32 + 0.6 * gill) * (0.8 + 0.2 * sin(uTime * 0.8 + vSeed * 20.0));
    } else {
      float spot = smoothstep(0.17, 0.13, texture(uVolume, vLocal * 0.055 + vSeed * 3.0).b);
      p.albedo = mix(vColor * 0.2, vec3(0.5, 0.6, 0.5), spot) * (0.8 + 0.4 * fractal(vLocal * 0.09 + vSeed));
      p.glow = vColor * (0.035 + spot * 0.34 + pow(1.0 - max(dot(p.normal, -p.view), 0.0), 2.5) * 0.22);
    }
  }`;

const GLOWS: Vec3[] = [[0.1, 0.95, 0.66], [0.2, 0.75, 1], [0.45, 1, 0.35], [0.75, 0.45, 1]];

function GiantMushrooms({ count }: { count: number }) {
  const props = useMemo(() => {
    const random = seeded(37);
    const list: Prop[] = [];
    // Three great ones frame the gate.
    for (const [x, z, h, glow] of [[-23, -74, 38, 0], [27, -92, 46, 1], [-40, -130, 54, 0]])
      list.push(place({ at: [x, -1, z], size: [h * 1.05, h, h * 1.05], color: GLOWS[glow], seed: random(), relief: forestFloor }));
    for (let i = 0; i < count; i++) {
      const z = 40 - random() * 430;
      const h = 5 + random() ** 2.2 * 34;
      const side = random() < 0.5 ? -1 : 1;
      // Never over the way to the gate.
      const x = side * Math.max(13 + random() ** 1.4 * 120, 14 + h * 0.55);
      const width = h * (0.8 + random() * 0.5);
      list.push(place({ at: [x, -0.6, z], size: [width, h, width], turn: [0, random() * 6, (random() - 0.5) * 0.16], color: GLOWS[Math.floor(random() ** 1.6 * 4)], seed: random(), relief: forestFloor }));
    }
    return list;
  }, [count]);
  return (
    <OnPlan>
      <Props sky={SKY} shape={mushroomShape} surface={MUSHROOM} props={props} />
    </OnPlan>
  );
}

/** Real plants and stone on the forest floor: small mushrooms, ferns and mossy rocks. */
function Undergrowth({ models, detail }: { models: WorldAssets["models"]; detail: number }) {
  const { ferns, "mossy-rocks": rocks, mushrooms } = models;
  const placements = useMemo(() => {
    const around = { center: new Vector3(0, 0, 130), height: heightOf(forestFloor), keep: (x: number, z: number) => Math.abs(x) > 12 || z > 215 };
    const tint = (h: number, s: number, l: number) => (random: () => number) => new Color().setHSL(h + random() * 0.12, s, l + random() * 0.3);
    return {
      ferns: ferns ? scatterAround({ ...around, model: ferns, count: Math.round(150 * detail) + 40, outer: 260, size: [3, 9], tint: tint(0.36, 0.4, 0.4), seed: 41, lean: 0.3 }) : [],
      rocks: rocks ? scatterAround({ ...around, model: rocks, count: Math.round(50 * detail) + 12, outer: 300, size: [2, 9], tint: tint(0.3, 0.15, 0.4), seed: 43, lean: 0.4 }) : [],
      mushrooms: mushrooms ? scatterAround({ ...around, model: mushrooms, count: Math.round(60 * detail) + 16, outer: 260, size: [3, 13], tint: tint(0.45, 0.5, 0.6), seed: 47, lean: 0.25 }) : [],
    };
  }, [ferns, rocks, mushrooms, detail]);
  return (
    <>
      {ferns && <Scatter model={ferns} placements={placements.ferns} />}
      {rocks && <Scatter model={rocks} placements={placements.rocks} />}
      {mushrooms && <Scatter model={mushrooms} placements={placements.mushrooms} />}
    </>
  );
}

// ---------- The gate ----------

const GOLD = [place({ at: [0, GATE.y + 0.5, GATE.z], size: [9.9, 12, 9.9], turn: [Math.PI / 2, 0, 0], color: [3.0, 2.1, 0.7] })];

/** Rookwild: a ring of mossy standing stones, a thin ring of gold light inside it. */
function StoneGate({ project, stones }: { project: Project; stones?: Object3D }) {
  const { lit, bind } = useLandmark(project);
  const placements = useMemo<Placement[]>(() => {
    if (!stones) return [];
    const random = seeded(53);
    const heights = pieces(stones).map(pieceHeight);
    const up = new Vector3(0, 1, 0);
    return Array.from({ length: 26 }, (_, i) => {
      const a = (i / 26) * Math.PI * 2;
      const outward = new Vector3(Math.cos(a), Math.sin(a), 0);
      const piece = Math.floor(random() * heights.length);
      const size = 9 + random() * 3;
      return {
        piece,
        // Each stands on the ring, its head outward, and rolled at random.
        position: outward.clone().multiplyScalar((GATE.radius - 1.2) * PLAN).add(new Vector3(0, GATE.y * PLAN, -GATE.z * PLAN)),
        turn: new Quaternion().setFromUnitVectors(up, outward).multiply(new Quaternion().setFromAxisAngle(up, random() * Math.PI * 2)),
        scale: size / heights[piece],
        tint: new Color(0.95, 0.95, 0.75).multiplyScalar(0.8 + random() * 0.3),
      };
    });
  }, [stones]);
  return (
    <group {...bind}>
      {stones && <Scatter model={stones} placements={placements} />}
      <OnPlan>
        <Props sky={SKY} shape={shapes.thinRing} surface={surfaces.light} props={GOLD} lit={lit} />
      </OnPlan>
      <pointLight position={[0, GATE.y * PLAN, -GATE.z * PLAN - 10]} color="#ffbe55" intensity={9000} distance={160} decay={2} />
      <SignalBeam position={[0, (GATE.y + GATE.radius) * PLAN, -GATE.z * PLAN]} lit={lit} />
    </group>
  );
}

const SPORES: Vec3 = [0.9, 1.6, 0.5];

function CreativeGamesSurface({ projects, detail, assets }: { projects: Project[]; detail: number; assets: WorldAssets }) {
  return (
    <>
      <SkyDome sky={SKY} />
      <WorldAir sky={SKY} intensity={3.5} />
      <Ground sky={SKY} relief={forestFloor} look={MOSS} length={900} detail={detail} textures={assets.textures} />
      <GiantMushrooms count={Math.round(150 * detail) + 60} />
      <Undergrowth models={assets.models} detail={detail} />
      {projects[0] && <StoneGate project={projects[0]} stones={assets.models["mossy-rocks"]} />}
      <Motes color={SPORES} count={Math.round(700 * detail)} />
      <directionalLight position={SKY.sun.clone().multiplyScalar(1000)} intensity={3} color={SKY.sunColor} />
    </>
  );
}

export const creativeGames: World = {
  planet: {
    radius: 1100,
    look: {
      surface: "living",
      air: [0.42, 1.0, 0.68],
      spin: 2.7,
    },
    nebula: [0.04, 0.18, 0.12, 0.6],
  },
  Surface: CreativeGamesSurface,
  exposure: 0.85,
  veil: SKY.horizon,
  sun: SKY.sun,
  hoverViews: [{ position: [0, 27, 0], lookAt: [0, 20, -GATE.z * PLAN] }],
  // Down through the canopy toward the gate.
  entryPath: [
    [260, 1000, -2000],
    [120, 470, -1000],
    [20, 150, -300],
  ],
  // Through the gate, then up and away.
  exitPath: [
    [0, GATE.y * PLAN, -GATE.z * PLAN],
    [0, 130, 430],
    [10, 520, 960],
    [30, 1150, 1700],
  ],
};
