import {
  BufferAttribute,
  BufferGeometry,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OrthographicCamera,
  RawShaderMaterial,
  RepeatWrapping,
  type Texture,
  WebGL3DRenderTarget,
  type WebGLRenderer,
} from "three";

/** The volume's edge, in texels. It tiles, so any scale of it is seamless. */
const SIZE = 64;

/**
 * The noise every space surface is drawn from: a tiling 64³ volume, made once
 * on the GPU when the flight starts. Its channels: r and g, two gradient
 * noises; b, cellular distance (craters, cells); a, three-octave fractal noise.
 * A texture lookup is far cheaper than computing noise per pixel, so planets,
 * the sun and the nebula can afford many layers of it.
 */
const made = new WeakMap<WebGLRenderer, Texture>();

export function noiseVolume(renderer: WebGLRenderer): Texture {
  const existing = made.get(renderer);
  if (existing) return existing;

  const target = new WebGL3DRenderTarget(SIZE, SIZE, SIZE, { type: HalfFloatType, depthBuffer: false });
  const texture = target.texture;
  texture.wrapS = texture.wrapT = texture.wrapR = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;

  const triangle = new BufferGeometry();
  triangle.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    uniforms: { uSlice: { value: 0 } },
    vertexShader: /* glsl */ `
      in vec3 position;
      out vec2 vCoord;
      void main() { vCoord = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      precision highp int;
      in vec2 vCoord;
      out vec4 color;
      uniform float uSlice;
      uvec3 pcg(uvec3 v) {
        v = v * 1664525u + 1013904223u;
        v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
        v ^= v >> 16u;
        v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
        return v;
      }
      // A random point in a cell, wrapping every period cells so the volume tiles.
      vec3 cellRandom(ivec3 p, int period, uint seed) {
        p = ((p % period) + period) % period;
        return vec3(pcg(uvec3(p) + seed * uvec3(17u, 59u, 83u))) * (1.0 / 4294967295.0);
      }
      float corner(ivec3 i, ivec3 c, vec3 f, int period, uint seed) {
        return dot(normalize(cellRandom(i + c, period, seed) * 2.0 - 1.0), f - vec3(c));
      }
      float gradientNoise(vec3 x, int period, uint seed) {
        ivec3 i = ivec3(floor(x));
        vec3 f = fract(x);
        vec3 w = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        ivec2 e = ivec2(0, 1);
        return mix(
          mix(mix(corner(i, e.xxx, f, period, seed), corner(i, e.yxx, f, period, seed), w.x), mix(corner(i, e.xyx, f, period, seed), corner(i, e.yyx, f, period, seed), w.x), w.y),
          mix(mix(corner(i, e.xxy, f, period, seed), corner(i, e.yxy, f, period, seed), w.x), mix(corner(i, e.xyy, f, period, seed), corner(i, e.yyy, f, period, seed), w.x), w.y),
          w.z);
      }
      float cellular(vec3 x, int period, uint seed) {
        ivec3 i = ivec3(floor(x));
        vec3 f = fract(x);
        float d = 9.0;
        for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++) for (int c = -1; c < 2; c++) {
          vec3 r = vec3(a, b, c) + cellRandom(i + ivec3(a, b, c), period, seed) - f;
          d = min(d, dot(r, r));
        }
        return sqrt(d);
      }
      void main() {
        vec3 p = vec3(vCoord, uSlice);
        float fractal = gradientNoise(p * 4.0, 4, 3u) + 0.5 * gradientNoise(p * 8.0, 8, 4u) + 0.25 * gradientNoise(p * 16.0, 16, 5u);
        color = vec4(gradientNoise(p * 4.0, 4, 1u) * 0.8 + 0.5, gradientNoise(p * 4.0, 4, 2u) * 0.8 + 0.5, cellular(p * 6.0, 6, 7u), fractal * 0.6 + 0.5);
      }`,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new Mesh(triangle, material);
  quad.frustumCulled = false;
  const camera = new OrthographicCamera();

  const previous = renderer.getRenderTarget();
  const autoClear = renderer.autoClear;
  renderer.autoClear = false;
  for (let z = 0; z < SIZE; z++) {
    // The smaller levels are made once, after the last slice.
    texture.mipmapsAutoUpdate = z === SIZE - 1;
    material.uniforms.uSlice.value = (z + 0.5) / SIZE;
    renderer.setRenderTarget(target, z);
    renderer.render(quad, camera);
  }
  renderer.setRenderTarget(previous);
  renderer.autoClear = autoClear;
  triangle.dispose();
  material.dispose();

  made.set(renderer, texture);
  return texture;
}

/**
 * Lookups into the noise volume, for any shader that binds it as `uVolume`
 * (and the time as `uTime`).
 */
export const volumeGLSL = /* glsl */ `
  uniform highp sampler3D uVolume;
  uniform float uTime;
  /** Fractal noise, -1..1. */
  float fractal(vec3 p) { return texture(uVolume, p).a * 2.0 - 1.0; }
  /** Three noises at once, -1..1: for warping coordinates. */
  vec3 warp(vec3 p) { return texture(uVolume, p).rga * 2.0 - 1.0; }
  float clamp01(float x) { return clamp(x, 0.0, 1.0); }
  float hash1(float n) { return fract(sin(n) * 43758.5453); }
`;
