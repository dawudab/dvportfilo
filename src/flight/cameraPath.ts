import { Vector3 } from "three";
import { activeCategories, getProject, projectsIn } from "@/content/projects";
import type { Stop } from "@/content/journey";
import type { CategoryId } from "@/content/types";
import type { InstrumentReadout } from "./cockpit/instruments";
import { SUN_DIRECTION, SUN_DISTANCE } from "./palette";
import { worlds } from "./worlds";

type Vec3 = [number, number, number];

type Framing = { position: Vec3; lookAt: Vec3; lookAtTall: Vec3; readout: InstrumentReadout };
export type ShipView = ({ scene: "space" } & Framing) | ({ scene: "surface"; world: CategoryId } & Framing);

const SUN_POSITION = SUN_DIRECTION.clone().multiplyScalar(SUN_DISTANCE);
const UP = new Vector3(0, 1, 0);

/** Where each planet sits in space, in journey order, around the system's start. */
export function planetPosition(category: CategoryId): Vec3 {
  const index = activeCategories().findIndex((c) => c.id === category);
  const angle = 0.85 - index * 0.75;
  const distance = 3400 + index * 900;
  return [Math.sin(angle) * distance, -300, Math.cos(angle) * distance];
}

/**
 * On approach the sun is off to one side, so the planet shows a day side, a
 * night side with its city lights, and a bright rim along the line between.
 */
function approachFrom(planet: Vec3) {
  const p = new Vector3(...planet);
  const towardSun = SUN_POSITION.clone().sub(p).normalize().applyAxisAngle(UP, 1.75);
  return p.clone().addScaledVector(towardSun, -3300);
}

function toTuple(v: Vector3): Vec3 {
  return [v.x, v.y, v.z];
}

function heading(from: Vec3, to: Vec3) {
  const degrees = (Math.atan2(-(to[0] - from[0]), to[2] - from[2]) * 180) / Math.PI;
  return (degrees + 360) % 360;
}

/** The ship's view and the dashboard's readout at a stop. */
export function viewForStop(stop: Stop, stops: Stop[]): ShipView {
  const categories = activeCategories();
  const stopNumber = stops.indexOf(stop) + 1;
  const planets = categories.map((c, i) => ({ label: c.name, angle: -Math.PI / 2 + i * 1.3, current: c.id === stop.category }));
  const base = { destination: stop.label, stopNumber, stopCount: stops.length, planets };
  const planetIndex = categories.findIndex((c) => c.id === stop.category);
  const orbit = (planetIndex + 1) / (planets.length + 1);

  if (stop.scene === "project" && stop.category && stop.project) {
    const world = worlds[stop.category];
    const project = getProject(stop.category, stop.project);
    const hover = world?.hoverViews[project ? projectsIn(stop.category).indexOf(project) : 0];
    if (hover) {
      return {
        scene: "surface",
        world: stop.category,
        ...hover,
        readout: {
          ...base,
          power: 1,
          speed: { value: "0", unit: "M/S · HOVER", fraction: 0.02 },
          altitude: `${Math.round(hover.position[1])} M`,
          heading: heading(hover.position, hover.lookAt),
          shipAngle: planets[planetIndex].angle,
          shipRadius: orbit,
        },
      };
    }
  }

  if (stop.scene === "planet" && stop.category) {
    const planet = new Vector3(...planetPosition(stop.category));
    const ship = approachFrom(toTuple(planet));
    // Wide screens: the planet sits right of center, leaving the left for text.
    const side = planet.clone().sub(ship).cross(UP).normalize();
    const lookAt = planet.clone().addScaledVector(side, -1000);
    const lookAtTall = planet.clone().add(new Vector3(0, -700, 0));
    return {
      scene: "space",
      position: toTuple(ship),
      lookAt: toTuple(lookAt),
      lookAtTall: toTuple(lookAtTall),
      readout: {
        ...base,
        power: 1,
        speed: { value: "2.4", unit: "KM/S · APPROACH", fraction: 0.55 },
        altitude: null,
        heading: heading(toTuple(ship), toTuple(lookAt)),
        shipAngle: planets[planetIndex].angle - 0.35,
        shipRadius: orbit + 0.12,
      },
    };
  }

  // The title: powered down, drifting, the sun far ahead and a little to the right.
  const lookAt: Vec3 = [-30, -20, 300];
  return {
    scene: "space",
    position: [0, 0, 0],
    lookAt,
    lookAtTall: [-60, -10, 300],
    readout: {
      ...base,
      destination: "Systems standby",
      power: 0.15,
      speed: { value: "0", unit: "M/S · DRIFT", fraction: 0 },
      altitude: null,
      heading: heading([0, 0, 0], lookAt),
      shipAngle: Math.PI / 2,
      shipRadius: 0.95,
    },
  };
}
