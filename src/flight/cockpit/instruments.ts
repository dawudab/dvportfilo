
/** What the dashboard shows. Every value comes from the actual flight state. */
export type InstrumentReadout = {
  /** 0 = powered down, 1 = all systems on. */
  power: number;
  destination: string;
  stopNumber: number;
  stopCount: number;
  speed: { value: string; unit: string; fraction: number };
  altitude: string | null;
  heading: number;
  /** The system map: planets by angle around the sun, and the ship. */
  planets: { label: string; angle: number; current: boolean }[];
  shipAngle: number;
  shipRadius: number;
};

/**
 * The three screens share one texture. Their areas in it, as fractions:
 * [left, top, width, height]. The model's screens show the texture upside
 * down, so each area is drawn flipped.
 */
const SCREENS = {
  left: [0.002, 0.002, 0.392, 0.573],
  right: [0.41, 0.002, 0.392, 0.573],
  center: [0.004, 0.591, 0.588, 0.243],
} as const;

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
  const ink = (alpha: number) => `rgba(156, 232, 221, ${alpha * (0.25 + r.power * 0.75)})`;

  const screen = (area: readonly number[], draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = area.map((v) => v * SIZE);
    ctx.save();
    ctx.translate(x, y + h);
    ctx.scale(1, -1);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    // A faint glow from the panel itself.
    const glow = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
    glow.addColorStop(0, `rgba(30, 70, 64, ${0.25 + r.power * 0.35})`);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    draw(w, h);
    ctx.restore();
  };

  const text = (s: string, x: number, y: number, px: number, alpha = 1, weight = 600, align: CanvasTextAlign = "left") => {
    ctx.font = `${weight} ${px}px ${font}`;
    ctx.textAlign = align;
    ctx.fillStyle = ink(alpha);
    ctx.fillText(s, x, y);
  };

  // Left: speed and altitude.
  screen(SCREENS.left, (w, h) => {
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
  screen(SCREENS.right, (w, h) => {
    text("SYSTEM", 28, 56, 26, 0.7);
    const cx = w / 2;
    const cy = h * 0.48;
    const max = w * 0.4;
    ctx.strokeStyle = ink(0.25);
    ctx.lineWidth = 2;
    r.planets.forEach((_, i) => {
      ctx.beginPath();
      ctx.arc(cx, cy, max * ((i + 1) / (r.planets.length + 1)), 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.fillStyle = `rgba(246, 183, 142, ${0.4 + r.power * 0.6})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
    r.planets.forEach((p, i) => {
      const rad = max * ((i + 1) / (r.planets.length + 1));
      const x = cx + Math.cos(p.angle) * rad;
      const y = cy + Math.sin(p.angle) * rad;
      ctx.fillStyle = ink(p.current ? 1 : 0.6);
      ctx.beginPath();
      ctx.arc(x, y, p.current ? 11 : 8, 0, Math.PI * 2);
      ctx.fill();
    });
    // The ship.
    const sx = cx + Math.cos(r.shipAngle) * max * r.shipRadius;
    const sy = cy + Math.sin(r.shipAngle) * max * r.shipRadius;
    ctx.strokeStyle = ink(1);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 12);
    ctx.lineTo(sx + 10, sy + 10);
    ctx.lineTo(sx - 10, sy + 10);
    ctx.closePath();
    ctx.stroke();
    text(`HEADING ${String(Math.round(r.heading)).padStart(3, "0")}°`, 28, h - 36, 28, 0.85);
  });

  // Center: where the ship is going.
  screen(SCREENS.center, (w, h) => {
    text(r.power < 0.5 ? "STANDBY" : "DESTINATION", w / 2, 62, 26, 0.7, 600, "center");
    text(r.destination.toUpperCase(), w / 2, 140, 54, 1, 700, "center");
    text(`STOP ${r.stopNumber} OF ${r.stopCount}`, w / 2, h - 30, 26, 0.7, 600, "center");
  });
}

