import definition from "./definition.json";


/** What the dashboard shows. Every value comes from the actual flight state. */
export type InstrumentReadout = {
  /** Each screen's power, left, center and right: they wake one after another at launch. */
  power: [number, number, number];
  /** The center screen's top line: the stop held at and its number, or the stop being flown to. */
  status: string;
  /** The stop being flown to, or held at a stop, the next one: never the one the window already names. */
  destination: string;
  /** The destination's proof label and stage, or its planet number. */
  detail: string | null;
  speed: { value: string; unit: string; fraction: number };
  altitude: string | null;
  heading: number;
  /** The system seen from above, in -1..1: the sun, planets and black hole, and the ship. */
  map: { points: { x: number; y: number; kind: "sun" | "planet" | "hole"; current: boolean }[]; ship: { x: number; y: number; angle: number } };
};

/**
 * The three screens share one texture; definition.json gives each screen's
 * area in it. The model's screens show the texture upside down, so each area
 * is drawn flipped.
 */
const SCREENS = definition.screens;

const SIZE = 1024;

export function createInstrumentCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  return canvas;
}

export function drawInstruments(canvas: HTMLCanvasElement, r: InstrumentReadout, font: string) {
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#020605";
  ctx.fillRect(0, 0, SIZE, SIZE);
  let power = 0;
  const ink = (alpha: number) => `rgba(156, 232, 221, ${alpha * (0.2 + power * 0.8)})`;

  const screen = (area: readonly number[], screenPower: number, draw: (w: number, h: number) => void) => {
    power = screenPower;
    if (power <= 0.02) return;
    const [x, y, w, h] = area.map((v) => v * SIZE);
    ctx.save();
    ctx.translate(x, y + h);
    ctx.scale(1, -1);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    // A faint glow from the panel itself.
    const glow = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
    glow.addColorStop(0, `rgba(30, 70, 64, ${power * 0.6})`);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    draw(w, h);
    ctx.restore();
  };

  /** The largest size, up to `px`, at which a line fits the width. */
  const fit = (s: string, width: number, px: number) => {
    ctx.font = `700 ${px}px ${font}`;
    return Math.min(px, Math.floor((px * width) / ctx.measureText(s).width));
  };

  const text = (s: string, x: number, y: number, px: number, alpha = 1, weight = 600, align: CanvasTextAlign = "left") => {
    ctx.font = `${weight} ${px}px ${font}`;
    ctx.textAlign = align;
    ctx.fillStyle = ink(alpha);
    ctx.fillText(s, x, y);
  };

  // Left: speed and altitude.
  screen(SCREENS.left, r.power[0], (w, h) => {
    text("SPEED", 28, 56, 26, 0.7);
    text(r.speed.value, 28, 150, 84, 1, 700);
    text(r.speed.unit, 30, 190, 26, 0.7);
    // The speed tape.
    ctx.fillStyle = ink(0.18);
    ctx.fillRect(w - 64, 40, 20, h - 80);
    ctx.fillStyle = ink(0.95);
    const filled = (h - 80) * r.speed.fraction;
    ctx.fillRect(w - 64, 40 + (h - 80) - filled, 20, filled);
    if (r.altitude) {
      text("ALTITUDE", 28, h - 120, 26, 0.7);
      text(r.altitude, 28, h - 60, 56, 1, 700);
    }
  });

  // Right: the system map and heading.
  screen(SCREENS.right, r.power[2], (w, h) => {
    text("SYSTEM", 28, 56, 26, 0.7);
    const cx = w / 2;
    const cy = h * 0.5;
    const scale = Math.min(w, h) * 0.36;
    const at = (p: { x: number; y: number }) => [cx + p.x * scale, cy - p.y * scale] as const;
    // The route, through every stop in order.
    ctx.strokeStyle = ink(0.22);
    ctx.lineWidth = 2;
    ctx.beginPath();
    r.map.points.forEach((p, i) => (i ? ctx.lineTo(...at(p)) : ctx.moveTo(...at(p))));
    ctx.stroke();
    for (const p of r.map.points) {
      const [x, y] = at(p);
      ctx.fillStyle = p.kind === "sun" ? `rgba(246, 183, 142, ${0.3 + power * 0.7})` : ink(p.current ? 1 : 0.55);
      ctx.beginPath();
      ctx.arc(x, y, p.kind === "sun" ? 13 : p.current ? 10 : 7, 0, Math.PI * 2);
      if (p.kind === "hole") {
        ctx.strokeStyle = ink(0.8);
        ctx.stroke();
      } else ctx.fill();
    }
    // The ship, pointing where it is heading.
    const [sx, sy] = at(r.map.ship);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(r.map.ship.angle);
    ctx.strokeStyle = ink(1);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(10, 10);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    text(`HEADING ${String(Math.round(r.heading)).padStart(3, "0")}°`, 28, h - 36, 28, 0.85);
  });

  // Center: where the ship is going.
  screen(SCREENS.center, r.power[1], (w, h) => {
    text(r.status, w / 2, 56, 24, 0.7, 600, "center");
    text(r.destination.toUpperCase(), w / 2, 128, fit(r.destination.toUpperCase(), w - 40, 54), 1, 700, "center");
    if (r.detail) text(r.detail.toUpperCase(), w / 2, h - 30, 26, 0.85, 600, "center");
  });
}

