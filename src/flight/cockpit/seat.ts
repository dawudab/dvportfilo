import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import type { Layout } from "@/ui/layout";
import type { PlateName } from "../state";
import definition from "./definition.json";
import { type Area, consoleLayout, plateNames } from "./layout";

/**
 * How the pilot sits, for the screen at hand: how wide the view is, where the
 * line of flight falls on it, where the console's plates stand, and which way
 * to turn to face each. On desktop the whole console is in view. On phones
 * the main display fits the screen, at its foot (upright) or its right
 * (sideways), the window takes the rest, and the side plates stand just out
 * of view, to be looked at by turning.
 *
 * Plates are in the pilot's space: from the eye, x right, y up, -z ahead.
 */
export type Seat = {
  /** The view's height, in degrees. */
  fov: number;
  /** Where straight ahead falls, from the middle of the screen, in pixels: right and down. */
  ahead: { x: number; y: number };
  /** Pixels per unit of tangent: how far things move on the screen as the pilot turns. */
  focal: number;
  /** How far the pilot looks down from the line of flight, and how far the cockpit is raised in the view, in radians. */
  gaze: number;
  cockpit: number;
  plates: Record<PlateName, Matrix4>;
  /** How far to turn to face each plate, in radians, to the right. */
  turn: Record<PlateName, number>;
  /** The window's part of the screen, in pixels from the top left. */
  window: { width: number; height: number };
};

/** The screen, in CSS pixels, and what its edges lose to the notch and the browser's bars. */
export type Screen = { width: number; height: number; right: number; bottom: number };

const { density } = definition.console;

const stand = (at: Vector3, tilt: number, yaw: number) => new Matrix4().compose(at, new Quaternion().setFromEuler(new Euler(-tilt, yaw, 0, "YXZ")), new Vector3(1, 1, 1));

export const seatFor = (layout: Layout, screen: Screen): Seat => (layout === "desktop" ? desktopSeat(screen) : phoneSeat(layout, screen));

/** How far the desktop console reaches to each side, as a share of its distance. */
const CONSOLE_REACH = 1.12;

/** 70 degrees, and more on narrower windows, so the whole console still fits across. */
function desktopSeat({ width, height }: Screen): Seat {
  const { plates } = definition.console.desktop;
  const fov = Math.min(92, Math.max(70, (Math.atan((CONSOLE_REACH * height) / width) * 360) / Math.PI));
  return {
    fov,
    ahead: { x: 0, y: 0 },
    focal: height / 2 / Math.tan((fov * Math.PI) / 360),
    gaze: definition.seat.gaze,
    cockpit: definition.seat.cockpit,
    plates: Object.fromEntries(plateNames.map((name) => [name, stand(new Vector3(...plates[name].at), plates[name].tilt, plates[name].yaw)])) as Seat["plates"],
    turn: { left: 0, center: 0, right: 0 },
    window: { width, height },
  };
}

/** The most of an upright screen's height the main display's plate takes, and of a sideways one's width. */
const UPRIGHT_SHARE = 0.57;
const SIDEWAYS_SHARE = 0.5;
/** Of the screen's width, for the plate in front; the ship shows around it. */
const PLATE_WIDTH = 0.97;
/** How far back the main plate leans, in radians: enough to stand in the ship, little enough to read. */
const PLATE_TILT = 0.12;
/** The view's reach, in pixels of focal length per pixel of window: a wide window. */
const REACH = { width: 0.78, height: 1.05 };
/** The side plates, once faced: how far they lean back and past the edge of the view ahead they stand (radians), and their share of the screen. */
const SIDE = { tilt: 0.24, clear: 0.05, width: 0.94, height: 0.86, middle: 0.52 };
/** Where the model's own dash begins: this far below straight ahead, with the cockpit level. */
const DASH_BELOW = 0.21;

function phoneSeat(layout: Layout, { width, height, right, bottom }: Screen): Seat {
  const console = consoleLayout("phone");
  const main = console.face("center");
  const face = { width: main.width * density, height: main.height * density };
  const foot = height - bottom;
  const edge = width - right;
  const upright = layout === "upright";

  const scale = upright
    ? Math.min((edge * PLATE_WIDTH) / face.width, (foot * UPRIGHT_SHARE) / face.height)
    : Math.min((edge * SIDEWAYS_SHARE) / face.width, foot / face.height);
  const plate = { width: face.width * scale, height: face.height * scale };
  const window = upright ? { width, height: foot - plate.height } : { width: edge - plate.width, height: foot };
  const focal = Math.min(window.width * REACH.width, window.height * REACH.height);
  const ahead = { x: window.width / 2, y: window.height / 2 };

  // The main plate fills its part of the screen.
  const space = { x: (upright ? width / 2 : edge - plate.width / 2) - ahead.x, y: foot - plate.height / 2 - ahead.y, ...plate };
  const center = fit(main, PLATE_TILT, space, focal);

  // The side plates: each fills the screen once faced, and stands just past what is in view ahead.
  const side = console.face("left");
  const sideScale = Math.min((edge * SIDE.width) / (side.width * density), (foot * SIDE.height) / (side.height * density));
  const faced = {
    x: edge / 2 - ahead.x,
    y: foot * SIDE.middle - ahead.y,
    width: side.width * density * sideScale,
    height: side.height * density * sideScale,
  };
  const standing = fit(side, SIDE.tilt, faced, focal);
  const near = Math.atan((faced.x - faced.width / 2) / focal);
  const far = Math.atan((faced.x + faced.width / 2) / focal);
  const turn = {
    left: -(Math.atan(ahead.x / focal) + SIDE.clear + far),
    center: 0,
    right: Math.atan((width - ahead.x) / focal) + SIDE.clear - near,
  };
  const beside = (angle: number) => new Matrix4().makeRotationY(-angle).multiply(standing);

  const dash = upright ? window.height : height * 0.86;
  return {
    fov: (Math.atan(height / 2 / focal) * 360) / Math.PI,
    ahead: { x: ahead.x - width / 2, y: ahead.y - height / 2 },
    focal,
    gaze: 0,
    cockpit: DASH_BELOW - Math.atan((dash - ahead.y) / focal),
    plates: { left: beside(turn.left), center, right: beside(turn.right) },
    turn,
    window,
  };
}

/** Stands a tilted plate where its outline, as seen, just fits a part of the screen (pixels from straight ahead, right and down). */
function fit(face: Area, tilt: number, space: Area, focal: number) {
  let distance = (focal * face.width) / space.width;
  const at = { x: space.x, y: space.y };
  let matrix = new Matrix4();
  // Each round corrects what leaning did to the outline; a few settle it to well under a pixel.
  for (let round = 0; round < 12; round++) {
    matrix = stand(new Vector3((at.x / focal) * distance, (-at.y / focal) * distance, -distance), tilt, 0);
    const [xs, ys]: number[][] = [[], []];
    for (const sx of [-0.5, 0.5])
      for (const sy of [-0.5, 0.5]) {
        const corner = new Vector3(face.x + sx * face.width, face.y + sy * face.height, 0).applyMatrix4(matrix);
        xs.push((corner.x / -corner.z) * focal);
        ys.push((-corner.y / -corner.z) * focal);
      }
    const seen = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    distance *= Math.max((seen.right - seen.left) / space.width, (seen.bottom - seen.top) / space.height);
    at.x += space.x - (seen.left + seen.right) / 2;
    at.y += space.y - (seen.top + seen.bottom) / 2;
  }
  return matrix;
}
