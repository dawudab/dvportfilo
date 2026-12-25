import { CatmullRomCurve3, Vector3 } from "three";
import type { Stop } from "@/content/journey";
import { getProject, projectsIn } from "@/content/projects";
import type { CategoryId } from "@/content/types";
import { BLACK_HOLE_POSITION, SUN_POSITION, UP, planetPosition, towardSun } from "./layout";
import { worlds } from "./worlds";

/**
 * The flight track: every camera pose along the journey, as a function of the
 * one flight position. Position n is stop n; n + u is u of the way along the
 * leg to stop n + 1. Past the last stop is the fall into the black hole.
 */

export type Scene = "space" | CategoryId;

export type Pose = {
  scene: Scene;
  position: Vector3;
  /** Where the ship faces (unit length). */
  direction: Vector3;
  /** Cloud cover outside the window, 0..1. It hides the switch between space and a surface. */
  cloud: number;
  /** Heat glow at the window edges during entry, 0..1. */
  heat: number;
  /** How far into the black hole, 0..1. */
  fall: number;
};

type Leg = (u: number, out: Pose) => void;
/** `course`: which way the ship is moving there, where that isn't the way it faces. */
type StopPose = { scene: Scene; position: Vector3; direction: Vector3; course?: Vector3 };

export function createPose(): Pose {
  return { scene: "space", position: new Vector3(), direction: new Vector3(0, 0, 1), cloud: 0, heat: 0, fall: 0 };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function bezier(p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, t: number, out: Vector3) {
  const m = 1 - t;
  return out
    .copy(p0)
    .multiplyScalar(m * m * m)
    .addScaledVector(p1, 3 * m * m * t)
    .addScaledVector(p2, 3 * m * t * t)
    .addScaledVector(p3, t * t * t);
}

function bezierTangent(p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, t: number, out: Vector3) {
  const m = 1 - t;
  return out
    .copy(p1)
    .sub(p0)
    .multiplyScalar(3 * m * m)
    .addScaledVector(p2.clone().sub(p1), 6 * m * t)
    .addScaledVector(p3.clone().sub(p2), 3 * t * t)
    .normalize();
}

/** Blend of three headings: from `a` to `b`, leaning toward the line of travel mid-way. */
function heading(a: Vector3, b: Vector3, travel: Vector3, u: number, lean: number, out: Vector3) {
  out.copy(a).lerp(b, smooth(0, 1, u));
  return out.lerp(travel, Math.sin(Math.PI * u) ** 2 * lean).normalize();
}

// ---------- Where the ship holds at each stop ----------

const APPROACH_DISTANCE = 3300;

/**
 * Seen from this angle to its sun, about two thirds of a planet's disc is lit
 * (the lit share is (1 + cos angle) / 2), leaving a soft shadow edge and some
 * night side for city lights.
 */
const DAY_VIEW_ANGLE = Math.acos(1 / 3);

/**
 * The direction from a planet to the ship as it holds there: on the day side,
 * with the sun to the ship's left, so the lit part faces the middle of the view
 * and not the canopy frame beside it.
 */
function dayView(planet: Vector3) {
  const sun = towardSun(planet).setY(0).normalize();
  const left = new Vector3().crossVectors(UP, sun);
  return sun.multiplyScalar(Math.cos(DAY_VIEW_ANGLE)).addScaledVector(left, Math.sin(DAY_VIEW_ANGLE));
}

/** The orbit around the sun: how far from its center, and how far the ship's nose leads (radians). */
const ORBIT = { distance: 4300, lead: 0.1 };

function spacePose(stop: Stop, previous: Vector3): StopPose {
  if (stop.scene === "home") {
    return { scene: "space", position: new Vector3(), direction: SUN_POSITION.clone().normalize() };
  }
  if (stop.scene === "planet" && stop.category) {
    const planet = planetPosition(stop.category);
    const position = planet.clone().addScaledVector(dayView(planet), APPROACH_DISTANCE);
    const toPlanet = planet.clone().sub(position).normalize();
    return { scene: "space", position, direction: toPlanet };
  }
  if (stop.scene === "sun") {
    const from = previous.clone().sub(SUN_POSITION).normalize();
    const position = SUN_POSITION.clone().addScaledVector(from, ORBIT.distance);
    // It passes sideways into its orbit, facing the sun but turned a little the way it is going.
    const course = new Vector3().crossVectors(UP, from).normalize();
    const direction = from.clone().negate().applyAxisAngle(UP, -ORBIT.lead);
    return { scene: "space", position, direction, course };
  }
  // The black hole.
  const from = previous.clone().sub(BLACK_HOLE_POSITION).normalize();
  const position = BLACK_HOLE_POSITION.clone().addScaledVector(from, 9000);
  const toHole = BLACK_HOLE_POSITION.clone().sub(position).normalize();
  return { scene: "space", position, direction: toHole };
}

function surfacePose(stop: Stop): StopPose | null {
  if (!stop.category || !stop.project) return null;
  const world = worlds[stop.category];
  const project = getProject(stop.category, stop.project);
  const view = project ? world.hoverViews[projectsIn(stop.category).indexOf(project)] : undefined;
  if (!view) return null;
  const position = new Vector3(...view.position);
  const direction = new Vector3(...view.lookAt).sub(position).normalize();
  return { scene: stop.category, position, direction };
}

// ---------- The legs between stops ----------

function set(out: Pose, scene: Scene, cloud = 0, heat = 0) {
  out.scene = scene;
  out.cloud = cloud;
  out.heat = heat;
  out.fall = 0;
}

/** A crossing through space, setting off along one heading and arriving along the next. */
function cruise(a: StopPose, b: StopPose): Leg {
  const length = a.position.distanceTo(b.position);
  const across = b.position.clone().sub(a.position).normalize();
  const p1 = a.position.clone().addScaledVector((a.course ?? a.direction).clone().add(across).normalize(), length * 0.3);
  const p2 = b.position.clone().addScaledVector(b.course ?? b.direction, -length * 0.35);
  const travel = new Vector3();
  return (u, out) => {
    set(out, "space");
    bezier(a.position, p1, p2, b.position, u, out.position);
    bezierTangent(a.position, p1, p2, b.position, u, travel);
    heading(a.direction, b.direction, travel, u, 0.65, out.direction);
  };
}

/** Down through the atmosphere to the first landmark. The clouds hide the switch to the surface. */
function entry(a: StopPose, b: StopPose, category: CategoryId): Leg {
  const world = worlds[category];
  const center = planetPosition(category);
  const radius = world.planet.radius;
  const up = a.position.clone().sub(center).normalize();
  const along = a.direction.clone().addScaledVector(up, -a.direction.dot(up)).normalize();
  const enter = center.clone().addScaledVector(up, radius * 1.05).addScaledVector(along, radius * 0.25);
  const p1 = a.position.clone().addScaledVector(a.direction, APPROACH_DISTANCE * 0.25);
  const p2 = enter.clone().addScaledVector(up, radius * 0.45);
  const diving = up.clone().multiplyScalar(-0.8).addScaledVector(along, 0.6).normalize();
  const descent = new CatmullRomCurve3([...world.entryPath.map((p) => new Vector3(...p)), b.position]);
  const travel = new Vector3();
  return (u, out) => {
    if (u < 0.5) {
      const s = u / 0.5;
      set(out, "space", smooth(0.62, 0.92, s), smooth(0.3, 0.75, s) * (1 - smooth(0.92, 1, s)));
      bezier(a.position, p1, p2, enter, s, out.position);
      out.direction.copy(a.direction).lerp(diving, smooth(0, 0.9, s)).normalize();
      return;
    }
    const s = (u - 0.5) / 0.5;
    set(out, category, 1 - smooth(0.02, 0.28, s));
    descent.getPoint(s, out.position);
    descent.getTangent(s, travel);
    out.direction.copy(travel).lerp(b.direction, smooth(0.55, 1, s)).normalize();
  };
}

/** Up from the last landmark into the clouds, then out into space toward the next stop. */
function departure(a: StopPose, b: StopPose, category: CategoryId): Leg {
  const world = worlds[category];
  const center = planetPosition(category);
  const out0 = b.position.clone().sub(center).normalize();
  const leave = center.clone().addScaledVector(out0, world.planet.radius * 1.08);
  const length = leave.distanceTo(b.position);
  const p1 = leave.clone().addScaledVector(out0, length * 0.3);
  const p2 = b.position.clone().addScaledVector(b.course ?? b.direction, -length * 0.35);
  const climb = new CatmullRomCurve3([a.position, ...world.exitPath.map((p) => new Vector3(...p))]);
  const travel = new Vector3();
  return (u, out) => {
    if (u < 0.5) {
      const s = u / 0.5;
      set(out, category, smooth(0.6, 0.94, s));
      climb.getPoint(s, out.position);
      climb.getTangent(s, travel);
      out.direction.copy(a.direction).lerp(travel, smooth(0, 0.4, s)).normalize();
      return;
    }
    const s = (u - 0.5) / 0.5;
    set(out, "space", 1 - smooth(0.04, 0.22, s));
    bezier(leave, p1, p2, b.position, s, out.position);
    bezierTangent(leave, p1, p2, b.position, s, travel);
    heading(out0, b.direction, travel, s, 0.6, out.direction);
  };
}

/** Low flight from one landmark to the next on the same world. */
function overland(a: StopPose, b: StopPose, category: CategoryId): Leg {
  const path = new CatmullRomCurve3([a.position, ...(worlds[category].crossPath ?? []).map((p) => new Vector3(...p)), b.position]);
  const travel = new Vector3();
  return (u, out) => {
    set(out, a.scene);
    path.getPoint(u, out.position);
    path.getTangent(u, travel);
    heading(a.direction, b.direction, travel, u, 0.7, out.direction);
  };
}

/** Past the last stop: drawn in toward the black hole. */
function fall(a: StopPose): Leg {
  const toHole = BLACK_HOLE_POSITION.clone().sub(a.position);
  return (u, out) => {
    set(out, "space");
    out.fall = u;
    out.position.copy(a.position).addScaledVector(toHole, 0.55 * u * u);
    out.direction.copy(a.direction).lerp(toHole.clone().normalize(), smooth(0, 0.7, u)).normalize();
  };
}

export type Track = {
  pose: (f: number, out: Pose) => Pose;
  /** How much the sun holds the ship in orbit at a flight position: 1 at its stop, 0 half a leg away. */
  orbitHold: (f: number) => number;
  /** Carries a pose around the sun by an angle. */
  orbit: (angle: number, out: Pose) => void;
  stopPoses: StopPose[];
  last: number;
};

export function buildTrack(stops: Stop[]): Track {
  const poses: StopPose[] = [];
  let previous = new Vector3();
  for (const stop of stops) {
    const pose = surfacePose(stop) ?? spacePose(stop, previous);
    poses.push(pose);
    if (pose.scene === "space") previous = pose.position;
    else if (stop.category) previous = planetPosition(stop.category);
  }

  const legs: Leg[] = poses.slice(0, -1).map((a, i) => {
    const b = poses[i + 1];
    if (a.scene === "space" && b.scene !== "space") return entry(a, b, b.scene);
    if (a.scene !== "space" && b.scene === a.scene) return overland(a, b, b.scene);
    if (a.scene !== "space") return departure(a, b, a.scene);
    return cruise(a, b);
  });
  const last = poses.length - 1;
  legs.push(fall(poses[last]));

  const sunStop = stops.findIndex((s) => s.scene === "sun");

  return {
    stopPoses: poses,
    last,
    orbitHold: (f) => 1 - smooth(0, 0.5, Math.abs(f - sunStop)),
    orbit(angle, out) {
      if (out.scene !== "space") return;
      out.position.sub(SUN_POSITION).applyAxisAngle(UP, angle).add(SUN_POSITION);
      out.direction.applyAxisAngle(UP, angle);
    },
    pose(f, out) {
      const i = Math.min(Math.max(Math.floor(f), 0), last);
      legs[i](Math.min(Math.max(f - i, 0), 1), out);
      return out;
    },
  };
}
