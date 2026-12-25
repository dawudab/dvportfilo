"use client";

import { useMemo } from "react";
import { Color, Curve, type Object3D, TubeGeometry, Vector3 } from "three";
import type { Project } from "@/content/types";
import { fractal, smoothNoise, smoothstep } from "../noise";
import { seeded } from "../random";
import type { WorldAssets } from "./assets";
import { Ground, type GroundLook, heightOf, inWorld, OnPlan, PLAN } from "./ground";
import { SignalBeam, useLandmark } from "./Landmark";
import { type Placement, pieceHeight, pieces, Scatter } from "./models";
import { Motes, place, type Prop, Props, shapes, surfaces, type Vec3 } from "./props";
import { type Sky, SkyDome, WorldAir } from "./sky";
import type { World } from "./types";

/**
 * Tools & Products: a winding canyon of layered rock in late, dusty light.
 * DV Labs is a knot of polished copper turning on a carved base; Praxis a row
 * of giant books, an open one glowing above them.
 */

/** The canyon's center line, on the plan. */
const center = (z: number) => 20 * Math.sin(z * 0.0125);

/** On the plan: where each landmark stands. */
const KNOT = { x: center(-60), z: -60 };
const BOOKS = { x: center(-360), z: -362 };

const SKY: Sky = {
  sun: new Vector3(-0.52, 0.3, 0.62).normalize(),
  sunColor: new Color(1.55, 0.92, 0.5),
  horizon: new Color(0.44, 0.27, 0.165),
  zenith: new Color(0.1, 0.125, 0.19),
  haze: new Color(0.3, 0.165, 0.095),
  fogDensity: 0.0007,
  clouds: { scale: 1.5, cover: [0.1, 0.7], shade: new Color(0.17, 0.115, 0.09), lit: new Color(0.56, 0.42, 0.31), amount: 0.72 },
  lamps: [
    { position: inWorld(KNOT.x, 13, KNOT.z + 10), color: new Color(0.5, 1.1, 1.0) },
    { position: inWorld(BOOKS.x, 10, BOOKS.z + 17), color: new Color(1.5, 0.8, 2.3) },
  ],
};

/** Terraced walls either side of a rippled, sandy floor. */
function canyon(x: number, z: number) {
  const broad = fractal(x * 0.0065, z * 0.0065, 0.2);
  const across = Math.abs(x - center(z)) + broad * 26;
  const wall = smoothstep(25, 46, across);
  let h = wall * 44 + smoothstep(60, 140, across) * 26 * smoothNoise(x * 0.0065, z * 0.0065, 0.2, "red");
  h += wall * fractal(x * 0.05, z * 0.05, 0.5) * 5;
  const step = h / 5.2;
  const ledge = (Math.floor(step) + smoothstep(0.3, 0.62, step - Math.floor(step))) * 5.2;
  h += (ledge - h) * 0.82 * wall;
  const ripples = Math.sin(z * 0.33 + smoothNoise(x * 0.0065, z * 0.0065, 0.2, "green") * 17 + x * 0.12) * 0.22;
  return h + (1 - wall) * (ripples + broad * 1.2);
}

const ROCK: GroundLook = {
  flat: { files: "sand", tile: 14 },
  steep: { files: "rock", tile: 38 },
  surface: /* glsl */ `
    void surface(vec3 p, vec3 n, float mark, float grain, inout Ground g) {
      float slope = 1.0 - n.y;
      // Layers laid down in the rock, a little uneven.
      float layer = fractal(vec3(0.2, p.y * 0.085, 0.4)) * 0.6 + fractal(vec3(p.xz * 0.01, p.y * 0.31)) * 0.35;
      vec3 rock = mix(vec3(0.36, 0.115, 0.045), vec3(0.72, 0.38, 0.18), clamp01(0.5 + layer * 0.9));
      rock = mix(rock, vec3(0.30, 0.10, 0.055), smoothstep(0.25, 0.6, fractal(vec3(0.7, p.y * 0.19, 0.1))));
      vec3 sand = mix(vec3(0.50, 0.235, 0.095), vec3(0.66, 0.36, 0.17), 0.5 + 0.5 * grain);
      g.albedo = mix(sand, rock, smoothstep(0.12, 0.42, slope));
      g.relief = 0.55 * (1.0 + smoothstep(0.2, 0.5, slope) * 1.6);
    }`,
};

/** Fallen rocks along the foot of the walls. */
function Boulders({ model, detail }: { model: Object3D; detail: number }) {
  const placements = useMemo<Placement[]>(() => {
    const random = seeded(23);
    const heights = pieces(model).map(pieceHeight);
    const height = heightOf(canyon);
    return Array.from({ length: Math.round(110 * detail) + 25 }, () => {
      const z = 25 - random() * 480;
      const at = inWorld(center(z) + (random() < 0.5 ? -1 : 1) * (13 + random() * 13), 0, z);
      const piece = Math.floor(random() * heights.length);
      const size = 1.5 + Math.pow(random(), 2.5) * 12;
      return {
        piece,
        position: at.setY(height(at.x, at.z) - size * 0.12),
        turn: random() * Math.PI * 2,
        scale: size / heights[piece],
        tint: new Color(1.0, 0.62, 0.38).multiplyScalar(0.7 + random() * 0.4),
      };
    });
  }, [model, detail]);
  return <Scatter model={model} placements={placements} />;
}

class KnotCurve extends Curve<Vector3> {
  constructor() {
    super();
  }
  getPoint(u: number, out = new Vector3()) {
    const t = u * Math.PI * 2;
    const r = (1 + 0.42 * Math.cos(3 * t)) * 0.72;
    return out.set(r * Math.cos(2 * t), r * Math.sin(2 * t), 0.5 * Math.sin(3 * t));
  }
}
const knotShape = () => new TubeGeometry(new KnotCurve(), 220, 0.19, 16, true);

/** Polished metal: the sky and the ground mirrored, tinted by the metal. */
const POLISHED = /* glsl */ `
  void surface(inout Prop p) {
    vec3 n = normalize(p.normal + 0.05 * warp(vLocal * 0.35));
    vec3 r = reflect(p.view, n);
    vec3 seen = r.y > 0.0 ? skyGlow(r) : mix(uHorizon * 0.8, uHaze * 0.45, clamp01(-r.y * 2.0)) * vec3(0.8, 0.62, 0.5);
    float rim = pow(1.0 - max(dot(n, -p.view), 0.0), 5.0);
    p.albedo = vec3(0.0);
    p.glow = seen * mix(vColor, vec3(1.0), rim) * 1.25 + vColor * uSunColor * pow(max(dot(r, uSun), 0.0), 60.0) * 2.2 + vColor * (0.03 + uLit * 0.12);
  }`;

const knotAt = (time: number): Prop[] => [place({ at: [KNOT.x, 15.5, KNOT.z], size: [10.5, 10.5, 10.5], turn: [0, time * 0.16 + 0.5, 0], color: [1, 0.56, 0.31] })];
const KNOT_START = knotAt(0);
const KNOT_BASE = [
  place({ at: [KNOT.x, -2, KNOT.z], size: [11, 3.6, 11], color: [0.36, 0.2, 0.13], seed: 0.3 }),
  place({ at: [KNOT.x, 1.6, KNOT.z], size: [8.5, 1.3, 8.5], color: [0.4, 0.23, 0.15], seed: 0.6 }),
];
const KNOT_LIGHT = [place({ at: [KNOT.x, 3.1, KNOT.z], size: [8.7, 9, 8.7], color: [0.55, 1.9, 1.7] })];

/** DV Labs: a copper knot turning on its base. */
function CopperKnot({ project }: { project: Project }) {
  const { lit, bind } = useLandmark(project);
  return (
    <group {...bind}>
      <OnPlan>
        <Props sky={SKY} shape={knotShape} surface={POLISHED} props={KNOT_START} move={knotAt} lit={lit} />
        <Props sky={SKY} shape={shapes.cylinder} surface={surfaces.stone} props={KNOT_BASE} />
        <Props sky={SKY} shape={shapes.thinRing} surface={surfaces.light} props={KNOT_LIGHT} lit={lit} />
      </OnPlan>
      <SignalBeam position={inWorld(KNOT.x, 28, KNOT.z).toArray()} lit={lit} />
    </group>
  );
}

/** The row of books, and the light along each one's spine. */
const SHELF = (() => {
  const random = seeded(29);
  const covers: Vec3[] = [[0.46, 0.3, 0.5], [0.62, 0.34, 0.3], [0.3, 0.28, 0.52], [0.55, 0.42, 0.34], [0.4, 0.22, 0.4]];
  const lights: Vec3[] = [[1.5, 0.6, 2.6], [2.2, 0.7, 1.2], [0.6, 1.1, 2.6], [2.0, 1.2, 0.7]];
  const books: Prop[] = [];
  const spines: Prop[] = [];
  let from = -19;
  for (let i = 0; i < 12; i++) {
    const width = 2 + random() * 2;
    const height = 11 + random() * 13;
    // One has fallen against its neighbor.
    const lean = i === 8 ? 0.13 : 0;
    const x = BOOKS.x + from + width / 2;
    books.push(place({ at: [x, -1, BOOKS.z - 4], size: [width, height, 11], turn: [0, 0, -lean], color: covers[i % covers.length], seed: random() }));
    spines.push(place({ at: [x, height * 0.14, BOOKS.z + 1.65], size: [width * 0.42, height * 0.58, 0.3], turn: [0, 0, -lean], color: lights[i % lights.length] }));
    from += width + 0.7 + lean * 14;
  }
  return { books, spines };
})();

/** The open book: two pages tilted from the fold, drifting and turning a little. */
const openBook = (time: number): Prop[] => {
  const y = 27 + Math.sin(time * 0.6) * 0.7;
  const turn = Math.sin(time * 0.23) * 0.3;
  const tilt = 0.32;
  const reach = 4.1 * Math.cos(tilt);
  return [-1, 1].map((side) =>
    place({
      at: [BOOKS.x + side * reach * Math.cos(turn), y + 4.1 * Math.sin(tilt), BOOKS.z - side * reach * Math.sin(turn)],
      size: [8, 0.5, 10],
      turn: [0, turn, side * tilt],
      color: [1.5, 1.25, 1.7],
    }),
  );
};
const BOOK_START = openBook(0);

/** Praxis: books the size of buildings, one open above them. */
function GiantBooks({ project }: { project: Project }) {
  const { lit, bind } = useLandmark(project);
  return (
    <group {...bind}>
      <OnPlan>
        <Props sky={SKY} shape={shapes.box} surface={surfaces.stone} props={SHELF.books} />
        <Props sky={SKY} shape={shapes.box} surface={surfaces.light} props={SHELF.spines} lit={lit} />
        <Props sky={SKY} shape={shapes.box} surface={surfaces.light} props={BOOK_START} move={openBook} lit={lit} />
      </OnPlan>
      <SignalBeam position={inWorld(BOOKS.x, 32, BOOKS.z).toArray()} lit={lit} />
    </group>
  );
}

const DUST: Vec3 = [1.1, 0.75, 0.45];

function ToolsProductsSurface({ projects, detail, assets }: { projects: Project[]; detail: number; assets: WorldAssets }) {
  return (
    <>
      <SkyDome sky={SKY} />
      <WorldAir sky={SKY} />
      <Ground sky={SKY} relief={canyon} look={ROCK} length={1450} detail={detail} textures={assets.textures} />
      {assets.models.boulders && <Boulders model={assets.models.boulders} detail={detail} />}
      {projects[0] && <CopperKnot project={projects[0]} />}
      {projects[1] && <GiantBooks project={projects[1]} />}
      <Motes color={DUST} count={Math.round(500 * detail)} />
      <directionalLight position={SKY.sun.clone().multiplyScalar(1000)} intensity={3.5} color={SKY.sunColor} />
    </>
  );
}

/** A point over the canyon's center line, at a distance along it, in the world. */
const above = (y: number, z: number, aside = 0): Vec3 => [-center(-z / PLAN) * PLAN + aside, y, z];

export const toolsProducts: World = {
  planet: {
    radius: 1250,
    look: {
      surface: "rust",
      air: [0.95, 0.52, 0.3],
      spin: 0.6,
    },
    nebula: [0.24, 0.09, 0.04, 0.5],
  },
  Surface: ToolsProductsSurface,
  exposure: 0.8,
  veil: SKY.horizon,
  sun: SKY.sun,
  hoverViews: [
    { position: [0, 24, 0], lookAt: inWorld(KNOT.x, 9, KNOT.z).toArray() },
    { position: above(26, 900), lookAt: inWorld(BOOKS.x, 9, BOOKS.z).toArray() },
  ],
  // Down through the dust into the canyon from behind, then along the floor.
  entryPath: [
    [-160, 1050, -2300],
    [-60, 480, -1200],
    above(130, -270),
  ],
  // Over the knot's shoulder, then on along the bends.
  crossPath: [
    [-10, 95, 130],
    [0, 120, 230],
    above(100, 480),
    above(60, 720),
  ],
  // On up the canyon and out over its rim.
  exitPath: [
    above(130, 1040),
    above(260, 1280),
    [70, 700, 1750],
    [110, 1150, 2400],
  ],
};
