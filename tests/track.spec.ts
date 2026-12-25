import { expect, test } from "@playwright/test";
import { journey } from "../src/content/journey";
import type { CategoryId } from "../src/content/types";
import { BLACK_HOLE_POSITION, planetPosition, SUN_POSITION, towardSun } from "../src/flight/layout";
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

  test("around the sun the ship keeps its distance, and swings back clear of everything", () => {
    const track = buildTrack(STOPS);
    const pose = createPose();
    const sun = STOPS.findIndex((s) => s.key === "derrick");
    expect(track.orbitHold(sun)).toBe(1);
    expect(track.orbitHold(sun - 0.5)).toBe(0);
    expect(track.orbitHold(sun + 0.5)).toBe(0);
    for (let angle = -Math.PI; angle <= Math.PI; angle += Math.PI / 12) {
      for (let f = sun - 0.5; f <= sun + 0.5; f += 0.01) {
        track.pose(f, pose);
        track.orbit(angle * track.orbitHold(f), pose);
        if (pose.scene !== "space" || pose.cloud > 0) continue;
        const at = `at ${f.toFixed(2)}, ${angle.toFixed(1)} around`;
        expect(pose.position.distanceTo(SUN_POSITION), `${at}, from the sun`).toBeGreaterThan(2000);
        expect(pose.position.distanceTo(BLACK_HOLE_POSITION), `${at}, from the black hole`).toBeGreaterThan(5000);
        for (const planet of PLANETS) expect(pose.position.distanceTo(planetPosition(planet)) - worlds[planet].planet.radius, `${at}, from ${planet}`).toBeGreaterThan(0);
      }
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
