import { Euler, Quaternion, Vector3 } from "three";
import { getLayout } from "@/ui/layout";
import { consoleLayout } from "./cockpit/layout";
import type { Seat } from "./cockpit/seat";
import { getMotion } from "./motion";
import { getShared, type PlateName, setShared } from "./state";
import { getTilt, setTilt, subscribeTilt } from "./tilt";

/**
 * Looking around the cockpit on phones, where the console reaches past the
 * screen's sides. Three ways, one view: turn the phone (unless Gyro is off), swipe sideways, or
 * use the buttons at the window's edges (`face`). Up and down swipes stay the
 * page's own scroll, which flies the ship. Moving to a control with the
 * keyboard or a screen reader turns to it too.
 */

/** Turning the phone: small movements only stir the view, so the display holds still to be read; past `still`, the view turns faster than the hand. */
const TILT = { still: 0.09, stir: 0.2, gain: 2.2, up: 0.35, settle: 0.25 };
/** A sideways swipe counts from here, in pixels; past this share of the way, or this fast (pixels per ms), it carries on to the next plate. */
const SWIPE = { from: 10, share: 0.3, flick: 0.35 };

const ORDER: PlateName[] = ["left", "center", "right"];
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

/** From how far the phone has turned to how far the view does. */
export function tiltToView(angle: number) {
  const past = Math.max(0, Math.abs(angle) - TILT.still);
  return Math.sign(angle) * (Math.min(Math.abs(angle), TILT.still) * TILT.stir + past * TILT.gain);
}

/** How the phone is held: which way its back faces, whichever way up the screen is. */
export function heldAt(alpha: number, beta: number, gamma: number, screenAngle: number) {
  const rad = Math.PI / 180;
  return new Quaternion()
    .setFromEuler(new Euler(beta * rad, alpha * rad, -gamma * rad, "YXZ"))
    .multiply(new Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2))
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -screenAngle * rad));
}

/** How far the phone has turned from `rest`, in radians: right and up. */
export function turnedFrom(rest: Quaternion, now: Quaternion) {
  const ahead = new Vector3(0, 0, -1).applyQuaternion(rest.clone().invert().multiply(now));
  return { right: Math.atan2(ahead.x, -ahead.z), up: Math.asin(clamp(ahead.y, -1, 1)) };
}

let seat: Seat | null = null;
/** The plate last turned to; tilting and swiping look around from there. */
let toward: PlateName = "center";
let rest: Quaternion | null = null;
let held: Quaternion | null = null;
let swiped = 0;

/** Turns the pilot to a plate. However the phone is held now becomes straight ahead. */
export function face(plate: PlateName) {
  rest = null;
  toward = plate;
}

/** Where the pilot looks now, in radians right and up. Read every frame by the flight. */
export function lookNow(now: Seat, dt: number) {
  seat = now;
  const look = lookFrom(now, now.turn[toward], dt);
  const facing = ORDER.reduce((a, b) => (Math.abs(now.turn[b] - look.right) < Math.abs(now.turn[a] - look.right) ? b : a));
  if (getShared().facing !== facing) setShared({ facing });
  return look;
}

function lookFrom(now: Seat, base: number, dt: number) {
  // Motion off: a swipe turns straight to the next plate, without following the finger.
  let right = getMotion() === "off" ? base : base + swiped;
  let up = 0;
  if (held && getTilt() === "on") {
    rest ??= held.clone();
    const turned = turnedFrom(rest, held);
    // Held about still, a new posture slowly becomes straight ahead.
    if (Math.abs(turned.right) < TILT.still && Math.abs(turned.up) < TILT.still * 2) rest.slerp(held, 1 - Math.exp(-TILT.settle * dt));
    right += tiltToView(turned.right);
    up = clamp(tiltToView(turned.up) * 0.5, -TILT.up, TILT.up);
  }
  return { right: clamp(right, now.turn.left - 0.15, now.turn.right + 0.15), up };
}

type AsksPermission = { requestPermission?: () => Promise<"granted" | "denied"> };

/** Starts listening, on phones; returns how to stop. */
export function startLooking() {
  if (getLayout() === "desktop") return () => {};
  const plateOf = new Map(consoleLayout("phone").surfaces.map((s) => [s.name, s.plate]));

  // ---------- turning the phone ----------
  const onTilt = (e: DeviceOrientationEvent) => {
    if (e.alpha === null || e.beta === null || e.gamma === null) return;
    held = heldAt(e.alpha, e.beta, e.gamma, window.screen.orientation?.angle ?? 0);
  };
  window.addEventListener("deviceorientation", onTilt);
  const onTurned = () => (rest = null);
  window.addEventListener("orientationchange", onTurned);

  // iPhones ask the visitor first, and only on a tap: the first that flies or looks somewhere, or turning Gyro on.
  const asks = typeof DeviceOrientationEvent === "undefined" ? undefined : (DeviceOrientationEvent as unknown as AsksPermission).requestPermission;
  let asked = false;
  const ask = () => {
    if (!asks || asked || getTilt() === "off") return;
    asked = true;
    // Declined, the key says so; swiping and the buttons still look around.
    asks.call(DeviceOrientationEvent).then(
      (answer) => answer === "denied" && setTilt("off"),
      () => (asked = false),
    );
  };
  const onTap = (e: MouseEvent) => (e.target as Element).closest("[data-fly], [data-look]") && ask();
  document.addEventListener("click", onTap);
  // Turned on again, however the phone is held now is straight ahead.
  const unsubscribeTilt = subscribeTilt(() => {
    rest = null;
    if (getTilt() === "off") asked = false;
    else ask();
  });

  // ---------- swiping ----------
  let from: { id: number; x: number; y: number; at: number; facing: PlateName } | null = null;
  let swiping = false;
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" || !e.isPrimary || (e.target as Element).closest("input")) return;
    from = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, facing: getShared().facing };
    swiping = false;
  };
  const onMove = (e: PointerEvent) => {
    if (!from || e.pointerId !== from.id || !seat) return;
    const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
    if (!swiping && Math.abs(dx) > SWIPE.from && Math.abs(dx) > Math.abs(dy)) swiping = true;
    if (swiping) swiped = -dx / seat.focal;
  };
  const onUp = (e: PointerEvent) => {
    if (!from || e.pointerId !== from.id) return;
    if (swiping && seat && e.type === "pointerup") {
      const dx = e.clientX - from.x;
      const step = dx < 0 ? 1 : -1;
      const { facing } = from;
      const next = ORDER[ORDER.indexOf(facing) + step];
      const share = next ? Math.abs(swiped) / Math.abs(seat.turn[next] - seat.turn[facing]) : 0;
      if (share > SWIPE.share || (next && Math.abs(dx) / (e.timeStamp - from.at) > SWIPE.flick)) face(next);
    }
    from = null;
    swiping = false;
    swiped = 0;
  };
  window.addEventListener("pointerdown", onDown);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);

  // ---------- moving by keyboard or screen reader ----------
  const onFocus = (e: FocusEvent) => {
    const surface = (e.target as Element).closest<HTMLElement>("[data-surface]")?.dataset.surface;
    const plate = surface && plateOf.get(surface);
    if (plate && plate !== getShared().facing) face(plate);
  };
  document.addEventListener("focusin", onFocus);

  return () => {
    window.removeEventListener("deviceorientation", onTilt);
    window.removeEventListener("orientationchange", onTurned);
    document.removeEventListener("click", onTap);
    unsubscribeTilt();
    window.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    document.removeEventListener("focusin", onFocus);
    held = rest = null;
    swiped = 0;
    toward = "center";
    setShared({ facing: "center" });
  };
}
