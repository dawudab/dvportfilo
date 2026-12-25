/**
 * The five planet surfaces, each drawn from the noise volume (volumeGLSL) at
 * every pixel, so they stay sharp however close the ship flies. Every surface
 * defines, for a point `p` on the unit sphere:
 * - `height(p)`: its relief, for lighting the bumps;
 * - `surface(p, ...)`: its color, how much its relief shows (`bump`), how much
 *   it glints (`shine`), what glows on its night side (`glow`) and its cloud cover;
 * - `cloudShadow(p, light)`: how much clouds darken the ground beneath them;
 * - `flashes(p, cloud)`: light from inside its clouds;
 * - `CLOUD_TINT`: the color of its clouds in full sun.
 */
export type PlanetSurface = "ocean" | "rust" | "living" | "basalt" | "ice";

const noClouds = /* glsl */ `
  float cloudShadow(vec3 p, vec3 light) { return 1.0; }
  vec3 flashes(vec3 p, float cloud) { return vec3(0.0); }
`;

export const planetSurfaceGLSL: Record<PlanetSurface, string> = {
  // Deep seas, continents with deserts and ice caps, and city lights along the coasts at night.
  ocean: /* glsl */ `
    float height(vec3 p) {
      vec3 w = warp(p * 0.31 + 0.1);
      return fractal(p * 0.37 + w * 0.13) + fractal(p * 2.9 + w * 0.1) * 0.17 + fractal(p * 17.0) * 0.035;
    }
    float cloudCover(vec3 p) {
      vec3 w = warp(p * 0.6 + 0.5);
      float s = fractal(p * 0.8 + w * 0.22 + vec3(uTime * 0.0016, 0.0, 0.0)) + 0.32 * fractal(p * 5.3 + w * 0.3) + 0.09 * fractal(p * 31.0);
      return smoothstep(-0.02, 0.42, s);
    }
    void surface(vec3 p, out vec3 albedo, out float bump, out float shine, out vec3 glow, out float cloud) {
      float h = height(p);
      float land = smoothstep(0.055, 0.075, h);
      float latitude = abs(p.y);
      vec3 sea = mix(vec3(0.008, 0.035, 0.10), vec3(0.02, 0.17, 0.21), smoothstep(-0.12, 0.055, h));
      float dry = clamp01(0.5 + fractal(p * 1.7 + 3.0) * 1.2 + 0.25 * sin(latitude * 9.0));
      vec3 ground = mix(vec3(0.05, 0.095, 0.035), vec3(0.34, 0.24, 0.13), dry);
      ground = mix(ground, vec3(0.22, 0.19, 0.16), smoothstep(0.22, 0.42, h));
      ground = mix(vec3(0.42, 0.36, 0.24), ground, smoothstep(0.07, 0.10, h));
      float ice = smoothstep(0.80, 0.88, latitude + 0.10 * fractal(p * 4.0));
      ground = mix(ground, vec3(0.75, 0.8, 0.86), max(ice, smoothstep(0.42, 0.55, h)));
      albedo = mix(sea, ground, land);
      albedo = mix(albedo, vec3(0.72, 0.8, 0.88), ice * 0.9);
      bump = 0.075 * land;
      shine = (1.0 - land) * (1.0 - ice);
      float roads = pow(1.0 - abs(fractal(p * 5.1)), 9.0) + pow(1.0 - abs(fractal(p.yzx * 11.0)), 12.0) * 0.8;
      float grain = smoothstep(0.46, 0.72, texture(uVolume, p * 37.0).r) + 0.25;
      glow = vec3(1.0, 0.60, 0.24) * land * (1.0 - ice) * roads * grain * smoothstep(-0.12, 0.3, fractal(p * 1.1 + 7.0)) * 1.5;
      cloud = cloudCover(p);
    }
    float cloudShadow(vec3 p, vec3 light) { return 1.0 - 0.65 * cloudCover(p + light * 0.014); }
    vec3 flashes(vec3 p, float cloud) { return vec3(0.0); }
    const vec3 CLOUD_TINT = vec3(0.92, 0.95, 1.0);
  `,
  // Rust deserts cut by long canyons and cratered, with thin dust clouds and a little polar ice.
  rust: /* glsl */ `
    float craters(vec3 p) {
      float d = texture(uVolume, p).b;
      return smoothstep(0.0, 0.23, d) * 0.5 - 0.5 + 0.30 * exp(-pow((d - 0.25) * 16.0, 2.0));
    }
    float height(vec3 p) {
      vec3 w = warp(p * 0.4);
      float h = fractal(p * 0.36 + w * 0.1);
      float ridge = abs(fractal(p * 0.62 + w * 0.22 + 2.0));
      return h * 0.8 - 0.55 * exp(-ridge * ridge * 500.0) + fractal(p * 3.3 + w * 0.2) * 0.2 + fractal(p * 21.0) * 0.05 + craters(p * 0.9) * 0.09 + craters(p * 2.3 + 0.4) * 0.05;
    }
    void surface(vec3 p, out vec3 albedo, out float bump, out float shine, out vec3 glow, out float cloud) {
      float h = height(p);
      vec3 w = warp(p * 0.5 + 0.3);
      float dust = smoothstep(-0.18, 0.22, fractal(p * 0.55 + w * 0.3 + 1.3) + 0.3 * fractal(p * 4.0));
      albedo = mix(vec3(0.13, 0.055, 0.038), vec3(0.55, 0.20, 0.075), dust);
      albedo = mix(albedo, vec3(0.78, 0.44, 0.22), smoothstep(0.12, 0.5, h + 0.2 * fractal(p * 9.0)));
      albedo *= 0.82 + 0.45 * fractal(p * 27.0);
      float ice = smoothstep(0.885, 0.905, abs(p.y) + 0.05 * fractal(p * 3.0));
      albedo = mix(albedo, vec3(0.86, 0.83, 0.8), ice);
      bump = 0.10;
      shine = 0.0;
      glow = vec3(0.0);
      cloud = smoothstep(0.32, 0.8, fractal(p * 0.7 + w * 0.4 + vec3(uTime * 0.002, 0.0, 0.5))) * 0.35;
    }
    ${noClouds}
    const vec3 CLOUD_TINT = vec3(0.75, 0.42, 0.24);
  `,
  // A living world: dark jungle, glowing veins of life that show at night, and shallow green seas.
  living: /* glsl */ `
    float veins(vec3 p) {
      vec3 w = warp(p * 0.7);
      float a = abs(fractal(p * 1.1 + w * 0.3));
      float b = abs(fractal(p * 3.7 + w * 0.3 + 2.0));
      return exp(-a * a * 900.0) + 0.6 * exp(-b * b * 700.0);
    }
    float height(vec3 p) {
      vec3 w = warp(p * 0.45 + 0.2);
      return fractal(p * 0.5 + w * 0.3) + fractal(p * 3.7 + w * 0.2) * 0.2 + fractal(p * 23.0) * 0.05 - veins(p) * 0.10;
    }
    void surface(vec3 p, out vec3 albedo, out float bump, out float shine, out vec3 glow, out float cloud) {
      float h = height(p);
      vec3 w = warp(p * 0.4 + 0.9);
      float moss = smoothstep(-0.25, 0.3, fractal(p * 0.8 + w * 0.45) + 0.25 * fractal(p * 6.0));
      albedo = mix(vec3(0.012, 0.085, 0.075), vec3(0.12, 0.27, 0.07), moss);
      albedo = mix(albedo, vec3(0.46, 0.50, 0.18), smoothstep(0.2, 0.55, h));
      albedo = mix(albedo, vec3(0.02, 0.12, 0.14), smoothstep(-0.1, -0.3, h));
      albedo *= 0.8 + 0.5 * fractal(p * 19.0);
      float spores = smoothstep(0.55, 0.8, texture(uVolume, p * 29.0).g);
      glow = vec3(0.25, 1.0, 0.55) * veins(p) * 0.9 + vec3(0.6, 1.0, 0.3) * spores * 0.35 * smoothstep(0.1, 0.35, h);
      bump = 0.09;
      shine = smoothstep(-0.1, -0.3, h) * 0.6;
      cloud = smoothstep(0.1, 0.6, fractal(p * 0.9 + w * 0.5 + vec3(uTime * 0.0015, 0.0, 2.0)) + 0.25 * fractal(p * 7.0)) * 0.55;
    }
    ${noClouds}
    const vec3 CLOUD_TINT = vec3(0.62, 0.80, 0.62);
  `,
  // Dark basalt, cratered and split by glowing cyan fissures, under storm clouds lit by lightning.
  basalt: /* glsl */ `
    float craters(vec3 p) {
      float d = texture(uVolume, p).b;
      return smoothstep(0.0, 0.25, d) * 0.6 - 0.6 + 0.35 * exp(-pow((d - 0.27) * 14.0, 2.0));
    }
    float fissures(vec3 p) {
      vec3 w = warp(p * 0.8);
      float a = abs(fractal(p * 0.9 + w * 0.25 + 4.0));
      float b = abs(fractal(p * 2.6 + w * 0.25));
      return exp(-a * a * 2600.0) + 0.45 * exp(-b * b * 2600.0) * smoothstep(-0.1, 0.3, fractal(p * 0.7));
    }
    float height(vec3 p) {
      return fractal(p * 0.6) * 0.6 + fractal(p * 4.3) * 0.22 + fractal(p * 25.0) * 0.07 + craters(p * 0.75) * 0.16 + craters(p * 1.9 + 0.3) * 0.09 + craters(p * 4.7 + 0.6) * 0.04 - fissures(p) * 0.08;
    }
    void surface(vec3 p, out vec3 albedo, out float bump, out float shine, out vec3 glow, out float cloud) {
      float h = height(p);
      float tone = smoothstep(-0.3, 0.35, fractal(p * 0.7 + 2.0) + 0.3 * fractal(p * 5.0));
      albedo = mix(vec3(0.05, 0.052, 0.062), vec3(0.29, 0.28, 0.30), tone);
      albedo = mix(albedo, vec3(0.5, 0.49, 0.5), smoothstep(0.15, 0.45, h) * 0.6);
      albedo *= 0.8 + 0.5 * fractal(p * 33.0);
      glow = vec3(0.2, 0.95, 1.0) * fissures(p) * 1.5;
      bump = 0.13;
      shine = 0.05;
      vec3 w = warp(p * 0.5);
      cloud = smoothstep(0.12, 0.55, fractal(p * 0.75 + w * 0.5 + vec3(uTime * 0.002, 0.0, 1.0)) + 0.2 * fractal(p * 6.0)) * 0.5;
    }
    float cloudShadow(vec3 p, vec3 light) { return 1.0; }
    // Now and then a bolt lights a patch of cloud from inside.
    vec3 flashes(vec3 p, float cloud) {
      float beat = floor(uTime * 1.7);
      vec3 at = normalize(vec3(sin(beat * 9.0), 0.3, cos(beat * 7.0)));
      float flash = step(0.985, hash1(floor(uTime * 9.0))) * exp(-dot(p - at, p - at) * 26.0);
      return vec3(0.5, 0.8, 1.0) * flash * cloud * 2.0;
    }
    const vec3 CLOUD_TINT = vec3(0.55, 0.60, 0.68);
  `,
  // An ice giant: bands of blue and slate drifting in its winds, and one pale storm.
  ice: /* glsl */ `
    float height(vec3 p) { return 0.0; }
    void surface(vec3 p, out vec3 albedo, out float bump, out float shine, out vec3 glow, out float cloud) {
      vec3 w = warp(p * vec3(0.7, 1.4, 0.7) + vec3(uTime * 0.0012, 0.0, 0.0));
      float y = p.y + w.x * 0.045 + fractal(p * vec3(1.6, 5.0, 1.6)) * 0.035 + fractal(p * vec3(9.0, 30.0, 9.0)) * 0.006;
      float band = texture(uVolume, vec3(0.31, y * 0.9, 0.7)).a + 0.5 * texture(uVolume, vec3(0.1, y * 3.7, 0.2)).r;
      band = smoothstep(0.45, 1.05, band);
      albedo = mix(vec3(0.10, 0.20, 0.36), vec3(0.52, 0.62, 0.72), band);
      albedo = mix(albedo, vec3(0.34, 0.35, 0.55), smoothstep(0.5, 0.9, texture(uVolume, vec3(0.8, y * 2.1, 0.4)).g) * 0.7);
      float storm = length((p - normalize(vec3(0.55, -0.35, -0.75))) * vec3(1.0, 1.9, 1.0));
      albedo = mix(albedo, vec3(0.72, 0.78, 0.86), exp(-storm * storm * 60.0) * 0.8);
      bump = 0.0;
      shine = 0.0;
      glow = vec3(0.0);
      cloud = 0.0;
    }
    ${noClouds}
    const vec3 CLOUD_TINT = vec3(0.55, 0.60, 0.68);
  `,
};

/**
 * Rings, in planet radii from the center: many fine bands of differing
 * density, with one clear gap. Returns (density, raw band value).
 */
export const RINGS = { inner: 1.28, outer: 2.42 };

export const ringGLSL = /* glsl */ `
  const float RING_INNER = ${RINGS.inner.toFixed(3)};
  const float RING_OUTER = ${RINGS.outer.toFixed(3)};
  vec2 ring(float r) {
    float edge = smoothstep(RING_INNER, RING_INNER + 0.06, r) * smoothstep(RING_OUTER, RING_OUTER - 0.06, r);
    float n = texture(uVolume, vec3(r * 2.3, 0.3, 0.6)).a * 0.75 + texture(uVolume, vec3(r * 9.0, 0.7, 0.1)).r * 0.35 + texture(uVolume, vec3(r * 31.0, 0.2, 0.9)).r * 0.15;
    float density = smoothstep(0.30, 0.85, n);
    density *= 1.0 - 0.93 * smoothstep(1.90, 1.915, r) * smoothstep(1.995, 1.98, r);
    return vec2(edge * density, n);
  }
`;
