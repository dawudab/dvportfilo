/**
 * Pixel-art primitives. Everything is drawn into low-resolution buffers
 * (one array cell = one art pixel) that are scaled up by a whole number with
 * nearest-neighbour sampling, so every layer shares one pixel grid.
 *
 * All artwork here is original and procedural: no image files, photos or copied art.
 */
import { bayer, fbm, hash2, mulberry32 } from "./noise";

// ---------- colour ----------

export type RGB = [number, number, number];

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function rgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Pack to the little-endian RGBA layout ImageData uses. */
export function pack([r, g, b]: RGB): number {
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

const P = (hex: string) => pack(rgb(hex));
const ramp = (...hexes: string[]) => hexes.map(P);

export const C = {
  space: rgb("#0b1020"),
  spaceWarm: rgb("#110f1d"),
  star: ramp("#f1f5ff", "#b7c6d7", "#7d8ea6", "#9ce8dd", "#f6b78e"),
  nebula: ramp("#0e1628", "#111c31", "#14223a"),
  nebulaWarm: ramp("#141223", "#1a1424", "#211726"),
  sunCore: ramp("#fffbf5", "#fff0e0", "#fde1c6", "#f9caa6", "#f6b78e"),
  corona: ramp("#151426", "#1e192b", "#2e1f2e", "#462a33", "#6a3d3d", "#98604f", "#cf8f6d"),
  // Client Systems: slate-teal mesas, terraced, with city lights on the night side.
  clientRamp: ramp("#070b16", "#0c1424", "#111d31", "#172a42", "#1f3b53", "#2a5164", "#3a6c76", "#559189", "#7fbcae", "#b6e8dc"),
  clientRim: P("#9ce8dd"),
  clientRimDim: P("#3f7d7a"),
  cityA: P("#9ce8dd"),
  cityB: P("#f6d6a8"),
  // The project moon: warm basalt, lit by the sun.
  moonRamp: ramp("#0d0b12", "#1c1820", "#2f272c", "#4a3d3d", "#6d5850", "#967a69", "#c4a08a", "#ecc9ad"),
  moonRim: P("#f6b78e"),
  // Distant, unfinished planets: faint and unlabelled.
  farRampA: ramp("#0a0f1d", "#0e1526", "#131c30", "#19253c", "#202f48"),
  farRampB: ramp("#0b0e1b", "#110f20", "#181528", "#211c32", "#2b243c"),
  farRampC: ramp("#0a101a", "#0e1720", "#132029", "#192a33", "#20343d"),
  farRim: P("#2d4059"),
  orbit: P("#2d4059"),
  orbitLit: P("#4a6585"),
  reticle: P("#9ce8dd"),
  dust: P("#2a3850"),
  // Cockpit frame.
  frameDark: P("#05080f"),
  frameBody: P("#101827"),
  frameMid: P("#162034"),
  frameEdge: P("#2d4059"),
  frameEdgeWarm: P("#6b4a3a"),
  rivet: P("#24344c"),
  rivetHi: P("#3c5474"),
  // Black hole: a dark horizon with a warm-to-mint accretion disc.
  horizon: P("#010208"),
  photon: P("#ffe6cc"),
  discBack: ramp("#2a1f2e", "#4a2f35", "#7a4a45", "#b8775c"),
  discFront: ramp("#3a2a33", "#7a4a45", "#c98466", "#f6b78e", "#ffe6cc"),
  discMint: P("#9ce8dd"),
};

export class Buffer {
  data: Uint32Array;
  constructor(public W: number, public H: number) {
    this.data = new Uint32Array(W * H);
  }
  set(x: number, y: number, c: number) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return;
    this.data[y * this.W + x] = c;
  }
  /** Blend a colour over the pixel at alpha a (0..1). */
  blend(x: number, y: number, [r, g, b]: RGB, a: number) {
    x |= 0;
    y |= 0;
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return;
    const i = y * this.W + x;
    const p = this.data[i];
    const pr = p & 255;
    const pg = (p >> 8) & 255;
    const pb = (p >> 16) & 255;
    this.data[i] = pack([pr + (r - pr) * a, pg + (g - pg) * a, pb + (b - pb) * a].map(Math.round) as RGB);
  }
}

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export function normalize(x: number, y: number, z: number): [number, number, number] {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

// ---------- layers ----------

export function drawBackground(buf: Buffer, warm: boolean) {
  const base = pack(warm ? C.spaceWarm : C.space);
  buf.data.fill(base);
}

export function drawNebula(buf: Buffer, seed: number, warm: boolean, strength: number) {
  const r = warm ? C.nebulaWarm : C.nebula;
  const { W, H } = buf;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n = fbm(x / 70, y / 46, seed, 4);
      const band = n * strength + (bayer(x, y) - 0.5) * 0.08;
      if (band > 0.56) buf.set(x, y, r[band > 0.66 ? 2 : band > 0.6 ? 1 : 0]);
    }
  }
}

export function drawStars(buf: Buffer, seed: number, density: number) {
  const rand = mulberry32(seed);
  const { W, H } = buf;
  const count = Math.round((W * H) / density);
  for (let i = 0; i < count; i++) {
    const x = Math.floor(rand() * W);
    const y = Math.floor(rand() * H);
    const t = rand();
    // Mostly cool white and grey; a few mint and peach.
    const c = t < 0.55 ? C.star[2] : t < 0.85 ? C.star[1] : t < 0.95 ? C.star[0] : t < 0.98 ? C.star[3] : C.star[4];
    buf.set(x, y, c);
    // A handful of brighter stars get a 1px cross.
    if (rand() < 0.025) {
      buf.set(x, y, C.star[0]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) buf.set(x + dx, y + dy, C.star[2]);
    }
  }
}

export function drawSun(buf: Buffer, cx: number, cy: number, r: number, glow: number) {
  const rc = r * glow + 8;
  const x0 = Math.floor(cx - rc);
  const x1 = Math.ceil(cx + rc);
  const y0 = Math.floor(cy - rc);
  const y1 = Math.ceil(cy + rc);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const b = bayer(x, y);
      if (d <= r) {
        const t = Math.pow(d / r, 1.8);
        const i = clamp(Math.floor(t * (C.sunCore.length - 1) + b * 0.9), 0, C.sunCore.length - 1);
        buf.set(x, y, C.sunCore[i]);
      } else if (d < rc) {
        const t = (d - r) / (rc - r);
        const intensity = Math.pow(1 - t, 2.4);
        const level = intensity * C.corona.length + (b - 0.5) * 0.9 - 0.15;
        if (level >= 0) buf.set(x, y, C.corona[clamp(Math.floor(level), 0, C.corona.length - 1)]);
      }
    }
  }
  // Pixel flare spikes, fading by dither.
  const len = Math.round(r * 1.6 + 4);
  for (let i = 1; i <= len; i++) {
    const fade = 1 - i / len;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = Math.round(cx + dx * (r + i)) - (dx < 0 ? 1 : 0);
      const y = Math.round(cy + dy * (r + i)) - (dy < 0 ? 1 : 0);
      if (fade > bayer(x, y) * 0.9) buf.set(x, y, fade > 0.55 ? C.sunCore[3] : C.corona[6]);
    }
  }
}

export interface PlanetStyle {
  ramp: number[];
  rim?: number;
  rimDim?: number;
  /** Terrain height in [0,1] for a point on the visible hemisphere. */
  height: (u: number, v: number) => number;
  terraces?: number;
  /** City lights on the night side. */
  lights?: (u: number, v: number, x: number, y: number) => number | null;
  /** How much terrain height shifts the shade. */
  relief: number;
}

/**
 * Draw a lit sphere. light is a unit vector pointing from the planet toward
 * the sun (screen x right, y down, z toward the viewer).
 */
export function drawPlanet(
  buf: Buffer,
  cx: number,
  cy: number,
  R: number,
  light: [number, number, number],
  style: PlanetStyle,
) {
  const [lx, ly, lz] = light;
  const n = style.ramp.length;
  const x0 = Math.floor(cx - R - 2);
  const x1 = Math.ceil(cx + R + 2);
  const y0 = Math.floor(cy - R - 2);
  const y1 = Math.ceil(cy + R + 2);
  for (let y = y0; y <= y1; y++) {
    if (y < 0 || y >= buf.H) continue;
    for (let x = x0; x <= x1; x++) {
      if (x < 0 || x >= buf.W) continue;
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.hypot(dx, dy);
      const b = bayer(x, y);
      if (d <= R) {
        const nx = dx / R;
        const ny = dy / R;
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const lambert = nx * lx + ny * ly + nz * lz;
        const u = Math.atan2(nx, nz);
        const v = Math.asin(clamp(ny, -1, 1));
        let h = style.height(u, v);
        let contour = false;
        if (style.terraces) {
          const s = h * style.terraces;
          contour = s - Math.floor(s) < 0.14;
          h = Math.floor(s) / style.terraces;
        }
        const shade = Math.pow(clamp(lambert, 0, 1), 0.75);
        let value = shade * 0.92 + (h - 0.5) * style.relief * (0.35 + shade);
        if (contour && shade > 0.12) value -= 0.09;
        if (nz < 0.22) value -= 0.06; // limb darkening
        const idx = clamp(Math.floor(value * (n - 1) + b * 0.95), 0, n - 1);
        let c = style.ramp[idx];
        if (style.lights && lambert < -0.06) {
          const lc = style.lights(u, v, x, y);
          if (lc !== null) c = lc;
        }
        buf.set(x, y, c);
      } else if (style.rim && d <= R + 1.6) {
        // Thin atmosphere on the sunward limb.
        const rl = (dx / d) * lx + (dy / d) * ly + 0.25 * lz;
        if (rl > 0.35) buf.set(x, y, d <= R + 0.9 ? style.rim : style.rimDim ?? style.rim);
        else if (rl > 0.05 && d <= R + 0.9 && b < 0.5) buf.set(x, y, style.rimDim ?? style.rim);
      }
    }
  }
}

export const clientSystems = (seed: number): PlanetStyle => ({
  ramp: C.clientRamp,
  rim: C.clientRim,
  rimDim: C.clientRimDim,
  relief: 0.55,
  terraces: 6,
  height: (u, v) => fbm(u * 2.1 + 10, v * 2.6 + 4, seed, 4),
  // Grid-planned "plots" glow on the night side: built systems.
  // Lights sit on a regular lattice inside a few plots, so they read as made, not noise.
  lights: (u, v, x, y) => {
    const cu = Math.floor((u + 2) * 9);
    const cv = Math.floor((v + 2) * 7);
    if (hash2(cu, cv, seed + 3) < 0.66) return null;
    if (x % 3 !== 0 || y % 3 !== 0) return null;
    const p = hash2(x, y, seed + 9);
    if (p < 0.35) return null;
    return p > 0.9 ? C.cityB : C.cityA;
  },
});

export const moonStyle = (seed: number): PlanetStyle => ({
  ramp: C.moonRamp,
  rim: C.moonRim,
  relief: 0.7,
  height: (u, v) => {
    // Craters: dips around a few seeded centres.
    let h = fbm(u * 3 + 2, v * 3, seed, 3);
    const rand = mulberry32(seed);
    for (let i = 0; i < 6; i++) {
      const cu = rand() * 2.4 - 1.2;
      const cv = rand() * 2 - 1;
      const cr = 0.18 + rand() * 0.25;
      const dd = Math.hypot(u - cu, v - cv) / cr;
      if (dd < 1) h -= (1 - dd) * 0.35;
      else if (dd < 1.25) h += 0.08;
    }
    return clamp(h, 0, 1);
  },
});

export const farStyle = (r: number[], seed: number): PlanetStyle => ({
  ramp: r,
  rim: C.farRim,
  relief: 0.4,
  height: (u, v) => fbm(u * 2 + seed, v * 6, seed, 2),
});

/** Cockpit window pillars and corner braces, drawn on the same grid. */
export function drawFrame(buf: Buffer, compact: boolean, warm: boolean) {
  const { W, H } = buf;
  const pw = compact ? 3 : 7;
  const slant = compact ? 2 : 6;
  const gus = compact ? 9 : 20;
  const edge = warm ? C.frameEdgeWarm : C.frameEdge;

  const side = (mirror: boolean) => {
    const X = (x: number) => (mirror ? W - 1 - x : x);
    for (let y = 0; y < H; y++) {
      const inner = pw + Math.round(slant * (1 - y / H));
      const brace = Math.max(0, gus - y);
      const edgeX = inner + brace;
      for (let x = 0; x < edgeX; x++) {
        let c = C.frameBody;
        if (x === 0) c = C.frameDark;
        else if (x === 1 && !compact) c = C.frameMid;
        else if (x >= inner) c = C.frameMid; // brace face
        buf.set(X(x), y, c);
      }
      buf.set(X(edgeX), y, edge);
      buf.set(X(edgeX + 1), y, C.frameDark);
    }
    // Rivets down the pillar.
    if (!compact) {
      for (let y = gus + 10; y < H - 4; y += 22) {
        const x = Math.floor(pw / 2) + 1;
        buf.set(X(x), y, C.rivetHi);
        buf.set(X(x + (mirror ? -1 : 1)), y, C.rivet);
        buf.set(X(x), y + 1, C.rivet);
        buf.set(X(x + (mirror ? -1 : 1)), y + 1, C.frameDark);
      }
    }
  };
  side(false);
  side(true);
}


/**
 * Black hole sprite: event horizon, a lensed arc over the top, and an
 * accretion disc whose front half passes in front of the horizon.
 */
export function drawBlackHole(buf: Buffer, cx: number, cy: number, r: number) {
  const rx = r * 2.5;
  const ry = r * 0.62;
  const ring = (front: boolean) => {
    const x0 = Math.floor(cx - rx - 2);
    const x1 = Math.ceil(cx + rx + 2);
    const y0 = Math.floor(cy - ry - 2);
    const y1 = Math.ceil(cy + ry + 2);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        const e = Math.hypot(dx, dy);
        const inner = r / rx + 0.18;
        if (e > 1 || e < inner) continue;
        const isFront = y + 0.5 >= cy;
        if (isFront !== front) continue;
        const t = (e - inner) / (1 - inner); // 0 inner .. 1 outer
        const heat = 1 - t;
        const b = bayer(x, y);
        const ramp = front ? C.discFront : C.discBack;
        const lvl = heat * ramp.length + (b - 0.5) * 1.1 - 0.4;
        if (lvl < 0) continue;
        // A thin cool band near the outer edge: the DV mint signature.
        if (front && t > 0.78 && t < 0.84 && b < 0.6) {
          buf.set(x, y, C.discMint);
          continue;
        }
        buf.set(x, y, ramp[clamp(Math.floor(lvl), 0, ramp.length - 1)]);
      }
    }
  };
  ring(false);
  // Lensed light bending over the top of the horizon.
  const ar = r * 1.28;
  for (let y = Math.floor(cy - ar - 2); y <= cy; y++) {
    for (let x = Math.floor(cx - ar - 2); x <= Math.ceil(cx + ar + 2); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d > ar - 0.9 && d <= ar + 0.6) buf.set(x, y, C.discBack[3]);
      else if (d > ar + 0.6 && d <= ar + 1.6 && bayer(x, y) < 0.5) buf.set(x, y, C.discBack[1]);
    }
  }
  for (let y = Math.floor(cy - r - 2); y <= Math.ceil(cy + r + 2); y++) {
    for (let x = Math.floor(cx - r - 2); x <= Math.ceil(cx + r + 2); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (d <= r) buf.set(x, y, C.horizon);
      else if (d <= r + 1) buf.set(x, y, C.photon);
    }
  }
  ring(true);
}

/** Copy a buffer into a canvas element (for caching layers and sprites). */
export function toCanvas(buf: Buffer): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = buf.W;
  c.height = buf.H;
  const ctx = c.getContext("2d");
  if (ctx) ctx.putImageData(new ImageData(new Uint8ClampedArray(buf.data.buffer as ArrayBuffer), buf.W, buf.H), 0, 0);
  return c;
}
