/**
 * The flight: scene layouts (where the sun, planet, moon and black hole sit for
 * each stop) and a renderer that composes cached pixel layers each frame.
 *
 * Depth layers, back to front, each with its own parallax speed:
 * deep space + nebula + far stars → sun → distant planets → near stars →
 * current planet + orbit stops → black hole → dust → window glass + cockpit frame.
 */
import {
  Buffer,
  C,
  type Rect,
  clamp,
  clientSystems,
  drawBackground,
  drawBlackHole,
  drawFrame,
  drawNebula,
  drawPlanet,
  drawStars,
  drawSun,
  farStyle,
  moonStyle,
  normalize,
  toCanvas,
} from "./art";
import { mulberry32 } from "./noise";

export type SceneKind = "home" | "planet" | "project" | "sun" | "index" | "blackhole";

/** Every field is a number so states can be tweened. */
export interface SceneState {
  sunX: number;
  sunY: number;
  sunR: number;
  sunGlow: number;
  planetX: number;
  planetY: number;
  planetR: number;
  /** Orbit size as a multiple of planetR. 0 hides the orbit and its stops. */
  orbit: number;
  /** Close-up of the project moon. closeR 0 hides it. */
  closeX: number;
  closeY: number;
  closeR: number;
  /** 1 = distant planets visible. */
  far: number;
  /** 0..1: warm light of the sun filling the cockpit. */
  warm: number;
  /** 0..1: quieter background for reading. */
  calm: number;
  bhX: number;
  bhY: number;
  bhR: number;
  /** 0..1: how strongly light bends toward the black hole. */
  bhPull: number;
  /** 0..1: star stretch during fast travel. */
  stretch: number;
  /** 0..1: black overlay. */
  fade: number;
}

export interface Viewport {
  W: number;
  H: number;
  win: Rect;
  compact: boolean;
}

/** Where things sit for a scene, in low-res pixels. */
export function layoutFor(kind: SceneKind, { win, compact }: Viewport): SceneState {
  const m = Math.min(win.w, win.h);
  const at = (fx: number, fy: number) => [win.x + win.w * fx, win.y + win.h * fy] as const;
  const s: SceneState = {
    sunX: 0, sunY: 0, sunR: 0, sunGlow: 3.6,
    planetX: 0, planetY: 0, planetR: 0, orbit: 0,
    closeX: 0, closeY: 0, closeR: 0,
    far: 1, warm: 0, calm: 0,
    bhX: win.x + win.w / 2, bhY: win.y + win.h * 0.45, bhR: 0, bhPull: 0,
    stretch: 0, fade: 0,
  };
  const sun = (fx: number, fy: number, r: number, glow: number) => {
    [s.sunX, s.sunY] = at(fx, fy);
    s.sunR = r;
    s.sunGlow = glow;
  };
  const planet = (fx: number, fy: number, r: number, orbit: number) => {
    [s.planetX, s.planetY] = at(fx, fy);
    s.planetR = Math.max(8, m * r);
    s.orbit = orbit;
  };
  // The close-up moon waits, hidden, where it will appear.
  [s.closeX, s.closeY] = at(compact ? 0.3 : 0.34, 0.52);

  switch (kind) {
    case "home":
      sun(0.5, 0.4, Math.max(4, m * 0.07), 3.6);
      planet(0.8, 0.78, 0.24, 1.55);
      break;
    case "planet":
      sun(0.12, 0.2, Math.max(3, m * 0.035), 4.2);
      planet(compact ? 0.6 : 0.64, 0.6, compact ? 0.46 : 0.5, 1.4);
      break;
    case "project":
      sun(0.08, 0.15, Math.max(3, m * 0.04), 4);
      planet(1.02, 0.7, 0.62, 0);
      s.closeR = Math.max(8, m * 0.3);
      s.calm = 1;
      s.far = 0;
      break;
    case "sun":
      sun(0.5, 0.55, Math.max(10, m * 0.24), 2.6);
      planet(-0.25, 1.1, 0.2, 0);
      s.warm = 1;
      s.far = 0;
      break;
    case "blackhole":
      sun(0.9, 0.12, Math.max(3, m * 0.03), 4);
      planet(-0.3, 1.2, 0.2, 0);
      s.bhR = Math.max(5, m * 0.1);
      s.bhPull = 0.35;
      s.far = 0;
      break;
    case "index":
    default:
      sun(0.86, 0.12, Math.max(3, m * 0.03), 4);
      planet(1.3, 1.3, 0.2, 0);
      s.calm = 1;
  }
  return s;
}

export function lerpState(a: SceneState, b: SceneState, t: number): SceneState {
  const out = { ...a };
  for (const k of Object.keys(a) as (keyof SceneState)[]) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

interface Star {
  x: number;
  y: number;
  c: string;
}

const hex = (packed: number) => {
  const r = packed & 255;
  const g = (packed >> 8) & 255;
  const b = (packed >> 16) & 255;
  return `rgb(${r},${g},${b})`;
};

const MARGIN = 12; // extra pixels around the background for parallax

export class FlightRenderer {
  private ctx: CanvasRenderingContext2D;
  private vp!: Viewport;
  private bgCold!: HTMLCanvasElement;
  private bgWarm!: HTMLCanvasElement;
  private frameCold!: HTMLCanvasElement;
  private frameWarm!: HTMLCanvasElement;
  private stars: Star[] = [];
  private dust: { x: number; y: number }[] = [];
  private farPlanets: { x: number; y: number; r: number; ramp: number[]; seed: number }[] = [];
  private sprites = new Map<string, HTMLCanvasElement>();
  /** Fewer layers when the device struggles. */
  lowQuality = false;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;
  }

  resize(vp: Viewport) {
    this.vp = vp;
    const { W, H, win, compact } = vp;
    this.canvas.width = W;
    this.canvas.height = H;
    this.ctx.imageSmoothingEnabled = false;
    this.sprites.clear();

    const bw = W + MARGIN * 2;
    const bh = H + MARGIN * 2;
    const build = (warm: boolean) => {
      const b = new Buffer(bw, bh);
      drawBackground(b, warm);
      drawNebula(b, 11, warm, 1);
      drawStars(b, 7, 260);
      return toCanvas(b);
    };
    this.bgCold = build(false);
    this.bgWarm = build(true);

    const frame = (warm: boolean) => {
      const b = new Buffer(W, H);
      drawFrame(b, compact, warm);
      return toCanvas(b);
    };
    this.frameCold = frame(false);
    this.frameWarm = frame(true);

    const rand = mulberry32(31);
    const nStars = Math.round((W * H) / (compact ? 520 : 420));
    // Mostly white and grey; mint and peach are rare accents.
    const palette = [C.star[0], C.star[0], C.star[1], C.star[1], C.star[1], C.star[2], C.star[2], C.star[3], C.star[4]];
    this.stars = Array.from({ length: nStars }, () => ({
      x: rand() * W,
      y: rand() * H,
      c: hex(palette[Math.floor(rand() * palette.length)]),
    }));
    this.dust = Array.from({ length: Math.round((W * H) / 2600) }, () => ({ x: rand() * W, y: rand() * H }));

    const m = Math.min(win.w, win.h);
    const at = (fx: number, fy: number) => [win.x + win.w * fx, win.y + win.h * fy];
    this.farPlanets = [
      { f: [0.15, 0.28], r: 0.05, ramp: C.farRampA, seed: 21 },
      { f: [0.33, 0.82], r: 0.032, ramp: C.farRampB, seed: 33 },
      { f: [0.68, 0.16], r: 0.026, ramp: C.farRampC, seed: 45 },
    ].map((p) => {
      const [x, y] = at(p.f[0], p.f[1]);
      return { x, y, r: Math.max(2, Math.round(m * p.r)), ramp: p.ramp, seed: p.seed };
    });
  }

  // ---------- sprite cache ----------

  private sprite(key: string, size: number, paint: (b: Buffer, c: number) => void) {
    let s = this.sprites.get(key);
    if (!s) {
      if (this.sprites.size > 80) this.sprites.clear();
      const b = new Buffer(size, size);
      paint(b, size / 2);
      s = toCanvas(b);
      this.sprites.set(key, s);
    }
    return s;
  }

  /** Light direction from a body toward the sun, quantised so sprites can be cached. */
  private light(x: number, y: number, st: SceneState, z: number) {
    const a = Math.round((Math.atan2(st.sunY - y, st.sunX - x) / (Math.PI * 2)) * 32);
    const ang = (a / 32) * Math.PI * 2;
    return { key: `${a}:${z}`, dir: normalize(Math.cos(ang), Math.sin(ang), z) };
  }

  private drawBody(
    kind: "planet" | "moon" | `far${number}`,
    x: number,
    y: number,
    R: number,
    st: SceneState,
    z: number,
    styleFor: () => Parameters<typeof drawPlanet>[5],
  ) {
    const r = Math.max(1, Math.round(R));
    const L = this.light(x, y, st, z);
    const size = r * 2 + 6;
    const img = this.sprite(`${kind}:${r}:${L.key}`, size, (b, c) => drawPlanet(b, c, c, r, L.dir, styleFor()));
    this.ctx.drawImage(img, Math.round(x - size / 2), Math.round(y - size / 2));
  }

  // ---------- frame ----------

  draw(st: SceneState, time: number, cam: { x: number; y: number }) {
    const { ctx } = this;
    const { W, H, win } = this.vp;
    const camX = this.lowQuality ? 0 : cam.x;
    const camY = this.lowQuality ? 0 : cam.y;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;

    // 1. Deep space. Bends toward the black hole when it pulls.
    const bgX = Math.round(-MARGIN + camX);
    const bgY = Math.round(-MARGIN + camY);
    if (st.bhPull > 0.01 && st.bhR > 0) {
      ctx.fillStyle = "#05070f";
      ctx.fillRect(0, 0, W, H);
      // Swirl the deep layer around the hole. Scale up enough that the
      // rotated layer still covers the window corners.
      const k = 1 + 0.34 * st.bhPull;
      ctx.translate(st.bhX, st.bhY);
      ctx.rotate(st.bhPull * 0.2);
      ctx.scale(k, k);
      ctx.translate(-st.bhX, -st.bhY);
    }
    ctx.drawImage(this.bgCold, bgX, bgY);
    if (st.warm > 0.01) {
      ctx.globalAlpha = st.warm;
      ctx.drawImage(this.bgWarm, bgX, bgY);
      ctx.globalAlpha = 1;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // 2. The sun: the light source for everything.
    if (st.sunR > 0.5) {
      const r = Math.round(st.sunR);
      const glow = Math.round(st.sunGlow * 10) / 10;
      const size = Math.ceil((r * glow + 8 + r * 1.6 + 6) * 2) + 4;
      const img = this.sprite(`sun:${r}:${glow}`, size, (b, c) => drawSun(b, c, c, r, glow));
      ctx.drawImage(img, Math.round(st.sunX + camX * 0.6 - size / 2), Math.round(st.sunY + camY * 0.6 - size / 2));
    }

    // 3. Distant planets: faint, unlabelled, not destinations yet.
    if (st.far > 0.5) {
      for (const p of this.farPlanets) {
        if (Math.hypot(p.x - st.sunX, p.y - st.sunY) < st.sunR * st.sunGlow + 10) continue;
        this.drawBody(`far${p.seed}`, p.x + camX * 1.4, p.y + camY * 1.4, p.r, st, 0.15, () => farStyle(p.ramp, p.seed));
      }
    }

    // 4. Near stars: stretch during travel, bend near a black hole.
    const vx = win.x + win.w / 2;
    const vy = win.y + win.h / 2;
    const stretch = this.lowQuality ? 0 : st.stretch;
    const nStars = st.calm > 0.5 ? Math.floor(this.stars.length * 0.5) : this.stars.length;
    for (let i = 0; i < nStars; i++) {
      const s = this.stars[i];
      let x = s.x + camX * 2;
      let y = s.y + camY * 2;
      if (st.bhR > 0 && st.bhPull > 0) {
        const dx = x - st.bhX;
        const dy = y - st.bhY;
        const d = Math.hypot(dx, dy);
        if (d < st.bhR * 1.1) continue;
        const pull = clamp((st.bhPull * st.bhR * 5) / (d + st.bhR), 0, 0.85);
        const a = pull * 0.9;
        const k = 1 - pull * 0.6;
        x = st.bhX + (dx * Math.cos(a) - dy * Math.sin(a)) * k;
        y = st.bhY + (dx * Math.sin(a) + dy * Math.cos(a)) * k;
      }
      ctx.fillStyle = s.c;
      if (stretch > 0.02) {
        const dx = x - vx;
        const dy = y - vy;
        const d = Math.hypot(dx, dy) || 1;
        const len = Math.round(stretch * (2 + d * 0.14));
        for (let j = 0; j <= len; j++) ctx.fillRect(Math.round(x + (dx / d) * j), Math.round(y + (dy / d) * j), 1, 1);
      } else {
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
    }

    // 5. The current planet, its orbit and its orbit stops.
    if (st.planetR > 1) {
      const px = st.planetX + camX * 2.5;
      const py = st.planetY + camY * 2.5;
      const R = st.planetR;
      const rx = R * st.orbit;
      const ry = rx * 0.26;
      const moonA = 2.2 + time * 0.05;
      const moonX = px + Math.cos(moonA) * rx;
      const moonY = py + Math.sin(moonA) * ry;
      const moonR = Math.max(3, R * 0.12);
      const moonBehind = Math.sin(moonA) < 0;
      const orbitOn = st.orbit > 0.2;

      if (orbitOn) {
        this.orbit(px, py, rx, ry, "back");
        if (moonBehind) this.drawBody("moon", moonX, moonY, moonR, st, 0.2, () => moonStyle(8));
      }
      this.drawBody("planet", px, py, R, st, 0.25, () => clientSystems(5));
      if (orbitOn) {
        this.orbit(px, py, rx, ry, "front");
        if (!moonBehind) this.drawBody("moon", moonX, moonY, moonR, st, 0.2, () => moonStyle(8));
        this.reticle(moonX, moonY, moonR);
      }
    }

    // 6. Project stop: the moon itself, close and calm.
    if (st.closeR > 1.5) {
      this.drawBody("moon", st.closeX + camX * 3, st.closeY + camY * 3, st.closeR, st, 0.3, () => moonStyle(8));
    }

    // 7. Black hole.
    if (st.bhR > 0.5) {
      // Sprites above 48px are scaled up from the 48px one, so the finale stays fast.
      const base = Math.min(48, Math.round(st.bhR));
      const size = Math.ceil(base * 5.4) + 6;
      const img = this.sprite(`bh:${base}`, size, (b, c) => drawBlackHole(b, c, c, base));
      const k = st.bhR / base;
      const w = Math.round(size * k);
      ctx.drawImage(img, Math.round(st.bhX - w / 2), Math.round(st.bhY - w / 2), w, w);
      if (k > 3) {
        // When the horizon covers the window, fill the rest with dark.
        ctx.globalAlpha = clamp((k - 3) / 4, 0, 1);
        ctx.fillStyle = "#010208";
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
    }

    // 8. Dust, closest and fastest.
    if (!this.lowQuality && st.calm < 0.5) {
      ctx.fillStyle = "#2a3850";
      for (const d of this.dust) {
        const x = Math.round(d.x + camX * 4);
        const y = Math.round(d.y + camY * 4);
        if (Math.hypot(x - st.sunX, y - st.sunY) < st.sunR * 3) continue;
        ctx.fillRect(x, y, 1, 1);
      }
    }

    // 9. Faint reflections on the window glass, then the cockpit frame.
    ctx.fillStyle = "#f1f5ff";
    ctx.globalAlpha = 0.035;
    for (const g of [
      { x: win.x + win.w * 0.08, y: win.y + win.h * 0.55, len: win.h * 0.5, w: 2 },
      { x: win.x + win.w * 0.12, y: win.y + win.h * 0.6, len: win.h * 0.35, w: 1 },
    ]) {
      for (let i = 0; i < g.len; i++) ctx.fillRect(Math.round(g.x + i), Math.round(g.y - i), g.w, 1);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(this.frameCold, 0, 0);
    if (st.warm > 0.01) {
      ctx.globalAlpha = st.warm;
      ctx.drawImage(this.frameWarm, 0, 0);
      ctx.globalAlpha = 1;
    }

    // 10. Fade to black (arrival through the black hole).
    if (st.fade > 0.01) {
      ctx.globalAlpha = clamp(st.fade, 0, 1);
      ctx.fillStyle = "#010208";
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  private orbit(cx: number, cy: number, rx: number, ry: number, half: "back" | "front") {
    const { ctx } = this;
    ctx.fillStyle = half === "front" ? hex(C.orbitLit) : hex(C.orbit);
    const steps = Math.ceil(Math.PI * (rx + ry));
    let k = 0;
    for (let i = 0; i < steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const s = Math.sin(t);
      if ((half === "back" && s >= 0) || (half === "front" && s < 0)) continue;
      if (++k % 3 !== 0) continue;
      ctx.fillRect(Math.round(cx + Math.cos(t) * rx), Math.round(cy + s * ry), 1, 1);
    }
  }

  private reticle(cx: number, cy: number, r: number) {
    const { ctx } = this;
    ctx.fillStyle = hex(C.reticle);
    const o = Math.round(r + 3);
    const L = Math.max(2, Math.round(r * 0.6));
    const x = Math.round(cx);
    const y = Math.round(cy);
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        ctx.fillRect(sx > 0 ? x + o - L + 1 : x - o, y + sy * o, L, 1);
        ctx.fillRect(x + sx * o, sy > 0 ? y + o - L + 1 : y - o, 1, L);
      }
    }
  }
}
