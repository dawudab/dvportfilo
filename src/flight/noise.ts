/**
 * The noise volume's own noise (shaders/volume.ts), worked out on the CPU
 * from the same cells and seeds: ground shaped here lines up with what the
 * shaders draw on it, and rocks and buildings can be stood on it.
 */

const multiply = Math.imul;

/** The direction at each cell corner, for a noise that repeats every `period` cells. */
function directions(period: number, seed: number) {
  const out = new Float32Array(period ** 3 * 3);
  for (let z = 0; z < period; z++)
    for (let y = 0; y < period; y++)
      for (let x = 0; x < period; x++) {
        let a = (multiply(x + seed * 17, 1664525) + 1013904223) | 0;
        let b = (multiply(y + seed * 59, 1664525) + 1013904223) | 0;
        let c = (multiply(z + seed * 83, 1664525) + 1013904223) | 0;
        a = (a + multiply(b, c)) | 0;
        b = (b + multiply(c, a)) | 0;
        c = (c + multiply(a, b)) | 0;
        a ^= a >>> 16;
        b ^= b >>> 16;
        c ^= c >>> 16;
        a = (a + multiply(b, c)) | 0;
        b = (b + multiply(c, a)) | 0;
        c = (c + multiply(a, b)) | 0;
        const d = [a, b, c].map((v) => ((v >>> 0) / 4294967295) * 2 - 1);
        const length = Math.hypot(d[0], d[1], d[2]);
        out.set(d.map((v) => v / length), (x + period * (y + period * z)) * 3);
      }
  return out;
}

function gradientNoise(period: number, seed: number) {
  const cells = directions(period, seed);
  const wrap = (i: number) => ((i % period) + period) % period;
  const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  return (px: number, py: number, pz: number) => {
    const x = px * period;
    const y = py * period;
    const z = pz * period;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fy = y - iy;
    const fz = z - iz;
    const wx = ease(fx);
    const wy = ease(fy);
    const wz = ease(fz);
    let sum = 0;
    for (let c = 0; c < 8; c++) {
      const dx = c & 1;
      const dy = (c >> 1) & 1;
      const dz = c >> 2;
      const k = (wrap(ix + dx) + period * (wrap(iy + dy) + period * wrap(iz + dz))) * 3;
      const weight = (dx ? wx : 1 - wx) * (dy ? wy : 1 - wy) * (dz ? wz : 1 - wz);
      sum += weight * (cells[k] * (fx - dx) + cells[k + 1] * (fy - dy) + cells[k + 2] * (fz - dz));
    }
    return sum;
  };
}

const octaves = [gradientNoise(4, 3), gradientNoise(8, 4), gradientNoise(16, 5)];
const first = gradientNoise(4, 1);
const second = gradientNoise(4, 2);

/** Fractal noise, about -1..1: the shaders' `fractal`. */
export const fractal = (x: number, y: number, z: number) => 1.2 * (octaves[0](x, y, z) + 0.5 * octaves[1](x, y, z) + 0.25 * octaves[2](x, y, z));

/** The volume's two smooth noises, about 0..1: its red and green channels. */
export const smoothNoise = (x: number, y: number, z: number, channel: "red" | "green") => (channel === "red" ? first : second)(x, y, z) * 0.8 + 0.5;

/** 0 below `a`, 1 above `b`, eased between, as in GLSL. */
export function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
