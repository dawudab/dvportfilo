import { expect, test } from "@playwright/test";
import { journey } from "../src/content/journey";
import type { CategoryId } from "../src/content/types";
import { planetPosition, SUN_POSITION, towardSun } from "../src/flight/layout";
import { buildTrack, createPose } from "../src/flight/track";
import { worlds } from "../src/flight/worlds";

const STOPS = journey();
const PLANETS = Object.keys(worlds) as CategoryId[];

test.describe("Flight track", () => {
  test.skip(({ isMobile }) => isMobile, "The track has no screen; checked once.");

  test("no path in space comes inside a planet or the sun", () => {
    const track = buildTrack(STOPS);
    const pose = createPose();
    for (let f = 0; f <= track.last; f += 0.002) {
      track.pose(f, pose);
      if (pose.scene !== "space") continue;
      // Diving into a planet's clouds, or climbing out, is meant to reach it.
      const near = [STOPS[Math.floor(f)], STOPS[Math.ceil(f)]].map((s) => s?.category);
      for (const planet of PLANETS.filter((p) => !near.includes(p))) {
        const clearance = pose.position.distanceTo(planetPosition(planet)) - worlds[planet].planet.radius;
        expect(clearance, `at ${f.toFixed(3)} near ${planet}`).toBeGreaterThan(300);
      }
      // The sun's radius is about 1,000.
      expect(pose.position.distanceTo(SUN_POSITION), `at ${f.toFixed(3)} near the sun`).toBeGreaterThan(2000);
    }
  });

  test("each planet stop sees about two thirds of its planet lit", () => {
    const track = buildTrack(STOPS);
    for (const planet of PLANETS) {
      const at = track.stopPoses[STOPS.findIndex((s) => s.key === planet)].position;
      const toShip = at.clone().sub(planetPosition(planet)).normalize();
      const lit = (1 + toShip.dot(towardSun(planetPosition(planet)))) / 2;
      expect(lit, planet).toBeGreaterThan(0.6);
      expect(lit, planet).toBeLessThan(0.75);
    }
  });
});
