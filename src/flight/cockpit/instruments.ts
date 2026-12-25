/**
 * The console's two drawn screens: the main display's flight page, which shows
 * between stops (at a stop its card, in the page, covers it), and the speed
 * screen beside the throttle.
 */

/** What they show. Every value comes from the actual flight state. */
export type InstrumentReadout = {
  /** Each screen's power, 0..1: they wake one after another at launch. */
  power: { speed: number; screen: number };
  /** Where the ship is going. */
  destination: { place: string; name: string; detail: string | null; color: string };
  speed: { value: string; unit: string; fraction: number };
  altitude: string | null;
};

/** Canvas pixels per CSS pixel of the page laid over the screens. */
export const SCREEN_SCALE = 2;

const INK = "#eef6f4";
const SOFT = "#a9bab7";
const MINT = "#9ce8dd";

/** Clears a screen and draws on it in CSS pixels, dimmed by its power. */
function drawScreen(canvas: HTMLCanvasElement, power: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(SCREEN_SCALE, 0, 0, SCREEN_SCALE, 0, 0);
  const [w, h] = [canvas.width / SCREEN_SCALE, canvas.height / SCREEN_SCALE];
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#04080a";
  ctx.fillRect(0, 0, w, h);
  // A faint glow from the panel itself.
  const glow = ctx.createRadialGradient(w / 2, 0, 0, w / 2, 0, Math.max(w, h));
  glow.addColorStop(0, `rgba(40, 78, 74, ${power * 0.5})`);
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = power;
  draw(ctx, w, h);
}

export function drawDestination(canvas: HTMLCanvasElement, r: InstrumentReadout, font: string, display: string) {
  const { place, name, detail, color } = r.destination;
  drawScreen(canvas, r.power.screen, (ctx, w, h) => {
    ctx.textAlign = "center";
    ctx.fillStyle = color;
    ctx.font = `600 15px ${font}`;
    ctx.fillText(place, w / 2, h * 0.32);
    ctx.fillStyle = INK;
    // As large as the longest name fits: 38px across the desktop display.
    ctx.font = `700 ${Math.min(38, w * 0.07)}px ${display}`;
    ctx.fillText(name, w / 2, h * 0.53);
    if (!detail) return;
    ctx.fillStyle = SOFT;
    ctx.font = `500 16px ${font}`;
    ctx.fillText(detail, w / 2, h * 0.66);
  });
}

export function drawSpeed(canvas: HTMLCanvasElement, r: InstrumentReadout, font: string) {
  drawScreen(canvas, r.power.speed, (ctx, w, h) => {
    const text = (s: string, y: number, size: number, weight: number, color: string) => {
      ctx.fillStyle = color;
      ctx.font = `${weight} ${size}px ${font}`;
      ctx.fillText(s, 12, y);
    };
    ctx.textAlign = "left";
    text("Speed", 26, 13, 600, SOFT);
    text(r.speed.value, 66, r.speed.value.length > 3 ? 29 : 38, 700, INK);
    text(r.speed.unit, 86, 12, 500, SOFT);
    // The speed bar.
    ctx.fillStyle = "rgba(156, 232, 221, 0.18)";
    ctx.fillRect(12, 102, w - 24, 5);
    ctx.fillStyle = MINT;
    ctx.fillRect(12, 102, (w - 24) * r.speed.fraction, 5);
    if (!r.altitude) return;
    text("Altitude", h - 52, 13, 600, SOFT);
    text(r.altitude, h - 20, 26, 700, INK);
  });
}
