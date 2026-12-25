"use client";

import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo } from "react";
import {
  type BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  PlaneGeometry,
  RepeatWrapping,
  Shape,
  SRGBColorSpace,
  TorusGeometry,
} from "three";
import { journey } from "@/content/journey";
import { useDispose } from "../dispose";
import { palette } from "../palette";
import { seeded } from "../random";
import { flight, getShared } from "../state";
import { getSpeed } from "../throttle";
import { settings } from "../settings";
import { SPEEDS } from "../timing";
import definition from "./definition.json";
import { drawDestination, drawSpeed, type InstrumentReadout, SCREEN_SCALE } from "./instruments";
import { type Area, type ConsoleKind, consoleLayout, plateNames } from "./layout";
import type { Seat } from "./seat";

/**
 * The console around the pilot, drawn in code from definition.json: the main
 * display and the course slider on the middle plate, the speed screen and
 * throttle on the left, the star-map dial on the right, and the keys. Where
 * the plates stand is the seat's (seat.ts). The page's text and controls lie over it (surfaces.ts); this is the
 * hardware they work, and it moves as they are used.
 */

/** How often the screens redraw, in seconds. */
const REDRAW = 0.1;
/** Seconds after launch until the first key lights, between keys, and each key's flash. */
const KEY_WAKE = { start: 0.8, step: 0.12, flash: 0.4 };
/** How far a key travels when pressed, or latched on. */
const KEY_TRAVEL = 0.0022;
const KEY_HEIGHT = 0.0045;
const PLATE_DEPTH = 0.03;
/** The course knob and the throttle's lever: [width, height] on the plate. */
const KNOB = [0.0125, 0.0165];
const LEVER = [0.026, 0.0135];
/** The throttle's slot, from the left of its area: its labels take the rest. */
const SLOT_X = 0.015;

const outline = <T extends Path>(path: T, { x, y, width, height }: Area, radius: number) => {
  const [l, r, b, t] = [x - width / 2, x + width / 2, y - height / 2, y + height / 2];
  path.moveTo(l + radius, b);
  path.lineTo(r - radius, b).quadraticCurveTo(r, b, r, b + radius);
  path.lineTo(r, t - radius).quadraticCurveTo(r, t, r - radius, t);
  path.lineTo(l + radius, t).quadraticCurveTo(l, t, l, t - radius);
  path.lineTo(l, b + radius).quadraticCurveTo(l, b, l + radius, b);
  return path;
};
const grown = (a: Area, by: number): Area => ({ ...a, width: a.width + by * 2, height: a.height + by * 2 });

/** A slab with rounded corners and soft edges, its face at z = `top`. */
function slab(face: Area, radius: number, depth: number, top: number, holes: Path[] = [], bevel = 0.0012) {
  const shape = outline(new Shape(), grown(face, -bevel), radius);
  shape.holes = holes;
  return new ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 40 }).translate(0, 0, top - depth + bevel);
}

/** Fine, uneven wear for the metal: it breaks up the reflections. */
function wearTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const random = seeded(41);
  ctx.fillStyle = "#b4b4b4";
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 9000; i++) {
    const v = 130 + random() * 110;
    ctx.fillStyle = `rgba(${v}, ${v}, ${v}, 0.25)`;
    ctx.fillRect(random() * size, random() * size, 1 + random() * 7, 1);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(14, 14);
  return texture;
}

function screen(area: Area) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(area.width * definition.console.density) * SCREEN_SCALE;
  canvas.height = Math.round(area.height * definition.console.density) * SCREEN_SCALE;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const mesh = new Mesh(new PlaneGeometry(area.width, area.height).translate(area.x, area.y, -0.002), new MeshBasicMaterial({ map: texture, toneMapped: false }));
  return { canvas, texture, mesh, drawn: "" };
}

function buildConsole(kind: ConsoleKind) {
  const { face: plateFace, part, keys: consoleKeys } = consoleLayout(kind);
  const wear = wearTexture();
  const metal = (color: string, roughness: number, metalness: number) => new MeshStandardMaterial({ color, roughness, metalness, roughnessMap: wear, bumpMap: wear, bumpScale: 0.15 });
  const painted = metal("#23292b", 0.78, 0.35);
  const trim = metal("#5c6463", 0.5, 0.8);
  const rubber = new MeshStandardMaterial({ color: "#0a0c0d", roughness: 0.9 });
  const glowing = (color: string) => new MeshStandardMaterial({ color: "#0c1112", emissive: new Color(color), emissiveIntensity: 0, roughness: 0.5 });

  const root = new Group();
  const plates = Object.fromEntries(
    plateNames.map((name) => {
      const group = new Group();
      group.matrixAutoUpdate = false;
      root.add(group);
      return [name, group];
    }),
  ) as Record<(typeof plateNames)[number], Group>;
  const add = (plate: Group, geometry: BufferGeometry, material: MeshStandardMaterial | MeshBasicMaterial) => {
    const mesh = new Mesh(geometry, material);
    plate.add(mesh);
    return mesh;
  };

  // ---------- What is set into each plate ----------
  const display = part("screen");
  const course = part("course");
  const speed = part("speed");
  const throttle = part("throttle");
  const dial = part("dial");
  const courseSlot: Area = { ...course, height: 0.0042 };
  const throttleSlot: Area = { x: throttle.x - throttle.width / 2 + SLOT_X, y: throttle.y, width: 0.0052, height: throttle.height - 0.016 };
  const round = (radius: number) => new Path().absarc(dial.x, dial.y, radius, 0, Math.PI * 2);
  const holes = {
    center: [outline(new Path(), display, 0.005), outline(new Path(), courseSlot, 0.002)],
    left: [outline(new Path(), speed, 0.004), outline(new Path(), throttleSlot, 0.0025)],
    right: [round(dial.width / 2)],
  };
  for (const name of plateNames) {
    const face = plateFace(name);
    add(plates[name], slab(face, 0.012, PLATE_DEPTH, 0, holes[name], 0.0022), painted);
    // The dark inside of its slots and screens, and a screw at each corner.
    add(plates[name], new PlaneGeometry(face.width - 0.012, face.height - 0.012).translate(face.x, face.y, -0.006), rubber);
    for (const sx of [-1, 1])
      for (const sy of [-1, 1]) {
        const at = [face.x + sx * (face.width / 2 - 0.0085), face.y + sy * (face.height / 2 - 0.0085)] as const;
        add(plates[name], new CylinderGeometry(0.0026, 0.0028, 0.0012, 20).rotateX(Math.PI / 2).translate(at[0], at[1], 0.0005), trim);
        add(plates[name], new PlaneGeometry(0.0042, 0.0006).rotateZ(at[0] * 40 + sy).translate(at[0], at[1], 0.00115), rubber);
      }
  }

  // Raised frames around the screens, the slots and the dial.
  const frame = (plate: Group, area: Area, radius: number, width: number, height: number, material = trim) =>
    add(plate, slab(grown(area, width), radius + width, height + 0.003, height, [outline(new Path(), area, radius)], 0.0009), material);
  frame(plates.center, display, 0.005, 0.0055, 0.0032);
  frame(plates.center, courseSlot, 0.002, 0.0016, 0.001);
  frame(plates.left, speed, 0.004, 0.004, 0.0024);
  frame(plates.left, throttleSlot, 0.0025, 0.0018, 0.001);
  add(plates.right, new CircleGeometry(dial.width / 2, 64).translate(dial.x, dial.y, -0.003), new MeshBasicMaterial({ color: "#050b0d", toneMapped: false }));
  add(plates.right, new TorusGeometry(dial.width / 2 + 0.0032, 0.0036, 14, 96).translate(dial.x, dial.y, 0.0008), trim);

  const main = screen(display);
  const speedScreen = screen(speed);
  plates.center.add(main.mesh);
  plates.left.add(speedScreen.mesh);

  // ---------- What moves ----------
  const grip = (plate: Group, [width, height]: number[], line: [number, number]) => {
    const knob = new Group();
    knob.add(new Mesh(slab({ x: 0, y: 0, width, height }, 0.0025, 0.0085, 0.0085, [], 0.0014), trim));
    knob.add(new Mesh(new PlaneGeometry(...line).translate(0, 0, 0.0087), new MeshBasicMaterial({ color: palette.mint, toneMapped: false })));
    plate.add(knob);
    return knob;
  };
  const knob = grip(plates.center, KNOB, [0.0011, 0.0105]);
  knob.position.y = course.y;
  const lever = grip(plates.left, LEVER, [0.018, 0.0011]);
  lever.position.x = throttleSlot.x;

  // A mark under the course slider for each stop, longer for the planets, in the stop's own color.
  const stops = journey();
  /** The knob's travel: the slider's own, which stops half a knob short of each end. */
  const along = (stop: number) => course.x + (stop / (stops.length - 1) - 0.5) * (course.width - KNOB[0]);
  const marks = stops.map((stop, i) => {
    const long = stop.scene !== "project";
    const mark = add(plates.center, new PlaneGeometry(0.0011, long ? 0.0042 : 0.0026).translate(along(i), course.y - (long ? 0.0094 : 0.0086), 0.0003), glowing(stop.color));
    return mark.material as MeshStandardMaterial;
  });

  const keys = consoleKeys.map(({ control, plate, area }) => {
    add(plates[plate], slab(grown(area, 0.0012), 0.0038, 0.002, 0.0002, [], 0.0002), rubber);
    const material = new MeshStandardMaterial({ color: "#1b2123", roughness: 0.6, metalness: 0.2, emissive: new Color(palette.mint), emissiveIntensity: 0 });
    const mesh = add(plates[plate], slab({ ...area, width: area.width - 0.001, height: area.height - 0.001 }, 0.003, KEY_HEIGHT + 0.004, KEY_HEIGHT, [], 0.0012), material);
    return { control, mesh, material, glow: 0, travel: 0 };
  });

  const dispose = () =>
    root.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.geometry.dispose();
      (object.material as MeshStandardMaterial).map?.dispose();
      (object.material as MeshStandardMaterial).dispose();
    });
  return { root, plates, main, speedScreen, knob, lever, marks, keys, along, throttle, wear, dispose };
}

export function Console({ kind, seat, readout }: { kind: ConsoleKind; seat: Seat; readout: () => InstrumentReadout }) {
  const parts = useMemo(() => buildConsole(kind), [kind]);
  useLayoutEffect(() => {
    for (const name of plateNames) {
      parts.plates[name].matrix.copy(seat.plates[name]);
      parts.plates[name].matrixWorldNeedsUpdate = true;
    }
  }, [parts, seat]);
  useDispose(parts, parts.wear);
  const [font, display] = useMemo(() => {
    const root = getComputedStyle(document.documentElement);
    return ["--font-text", "--font-display"].map((face) => root.getPropertyValue(face).trim() || "sans-serif");
  }, []);
  const drawing = useMemo(() => ({ due: 0 }), []);

  useFrame((state, delta) => {
    const ease = flight.motion ? 1 - Math.exp(-14 * Math.min(delta, 0.1)) : 1;
    const { page } = getShared();

    // Keys: backlit with the ship's power, bright when lit, pressed in while held or latched on.
    // At launch they wake one after another, left to right.
    parts.keys.forEach((key, i) => {
      const { control } = key;
      const on = (control.kind === "page" && control.page === page) || (control.kind === "switch" && settings[control.setting].get() === "on");
      const glow = flight.keys.lit === control.id ? 0.5 : on ? 0.22 : 0.06;
      const wake = flight.launch >= 0 ? flight.launch - KEY_WAKE.start - i * KEY_WAKE.step : 1;
      const flash = wake > 0 && wake < KEY_WAKE.flash ? Math.sin((Math.PI * wake) / KEY_WAKE.flash) : 0;
      key.glow += (Math.max(glow * (wake < 0 ? 0.15 : flight.power), flash * 0.6) - key.glow) * ease;
      key.travel += ((flight.keys.pressed === control.id || on ? 1 : 0) - key.travel) * ease;
      key.material.emissiveIntensity = key.glow;
      key.mesh.position.z = -key.travel * KEY_TRAVEL;
    });

    // The course slider rides with the ship, or under the pilot's hand. Marks light once passed; the stop flown to lights up.
    const { f, hand, course } = flight;
    const last = parts.marks.length - 1;
    parts.knob.position.x += (parts.along(hand ?? Math.min(f, last)) - parts.knob.position.x) * (hand === null && Math.abs(parts.along(f) - parts.knob.position.x) < 0.002 ? 1 : ease);
    parts.marks.forEach((mark, i) => (mark.emissiveIntensity = flight.power * (i === (hand ?? course) ? 1.8 : i <= f + 0.02 ? 0.9 : 0.3)));

    const detent = getSpeed() / (SPEEDS.length - 1) - 0.5;
    parts.lever.position.y += (parts.throttle.y + detent * (parts.throttle.height - LEVER[1] - 0.012) - parts.lever.position.y) * ease;

    drawing.due -= delta;
    if (drawing.due > 0) return;
    drawing.due = REDRAW;
    const r = readout();
    for (const [target, draw, shown] of [
      [parts.main, drawDestination, [r.power.screen, r.destination]],
      [parts.speedScreen, drawSpeed, [r.power.speed, r.speed, r.altitude]],
    ] as const) {
      const key = JSON.stringify(shown);
      if (key === target.drawn) continue;
      target.drawn = key;
      draw(target.canvas, r, font, display);
      target.texture.needsUpdate = true;
    }
  });

  return <primitive object={parts.root} />;
}
