"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  BackSide,
  Color,
  FogExp2,
  type Group,
  type Material,
  Mesh,
  type MeshStandardMaterial,
  type Object3D,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  Vector3,
  type WebGLRenderer,
} from "three";
import { useDispose } from "../dispose";
import { noiseVolume, volumeGLSL } from "../shaders/volume";

/**
 * A world's sky and air, drawn in code: the glow toward a low sun, the
 * colors from horizon to zenith, moving clouds lit from the sun's side, and
 * the haze that hides distance. Every material in the world reads the same
 * values, so the ground, the water and the sky always agree.
 */
export type Sky = {
  /** Toward the sun. */
  sun: Vector3;
  /** The sun's light, and its glow in the sky. */
  sunColor: Color;
  horizon: Color;
  zenith: Color;
  /** The haze low down; looking through it, it mixes with the sky behind. */
  haze: Color;
  /** How fast the haze thickens with distance, per meter. */
  fogDensity: number;
  clouds: {
    /** How small the clouds look: larger is smaller. */
    scale: number;
    /** The cloud noise from no cloud to full cloud. */
    cover: [number, number];
    /** The clouds' shaded and sunlit sides. */
    shade: Color;
    lit: Color;
    /** How much the clouds hide the sky. */
    amount: number;
  };
  /** Stars showing through, high up. */
  stars?: boolean;
  /** More to see in this sky (GLSL): changes the color `c` seen toward `d`. */
  over?: string;
  /** Each landmark's light, on everything near it; two at most. */
  lamps: { position: Vector3; color: Color }[];
};

const LAMPS = 2;
const NO_LAMP = { position: new Vector3(), color: new Color(0, 0, 0) };

export const skyGLSL = /* glsl */ `
  ${volumeGLSL}
  uniform vec3 uSun, uSunColor, uHorizon, uZenith, uHaze;
  uniform vec3 uLampPos[${LAMPS}], uLampColor[${LAMPS}];
  uniform float uFogDensity;
  /** The clear sky toward d: horizon to zenith, and the sun's glow. */
  vec3 skyGlow(vec3 d) {
    float h = max(d.y, 0.0);
    vec3 c = mix(uHorizon, uZenith, 1.0 - exp(-h * 3.4));
    float s = max(dot(d, uSun), 0.0);
    return c + uSunColor * (pow(s, 5.0) * 0.16 * (1.0 - h) + pow(s, 40.0) * 0.35 + pow(s, 700.0) * 2.0);
  }
  /** The haze seen toward d: the low haze, mixed with the sky at the horizon there. */
  vec3 hazeToward(vec3 d) {
    return mix(uHaze, skyGlow(normalize(vec3(d.x, 0.015, d.z))), 0.75);
  }
  /** A color at worldPos, seen through the haze; thinner higher up. */
  vec3 applyHaze(vec3 color, vec3 worldPos) {
    vec3 r = worldPos - cameraPosition;
    float t = length(r);
    float a = 1.0 - exp(-pow(t * uFogDensity, 1.35) * exp(-max(worldPos.y, 0.0) * 0.002));
    return mix(color, hazeToward(r / t), a);
  }
  /** Sunlight, skylight and the landmarks' light on a surface of this color at worldPos, facing n. */
  vec3 lightOn(vec3 albedo, vec3 n, vec3 worldPos) {
    float up = 0.5 + 0.5 * n.y;
    vec3 c = albedo * (uSunColor * max(dot(n, uSun), 0.0) * 1.25 + mix(uHorizon * 0.35, uZenith * 1.5 + uHorizon * 0.35, up) * 0.55);
    for (int i = 0; i < ${LAMPS}; i++) {
      vec3 toLamp = uLampPos[i] - worldPos;
      float d = length(toLamp);
      c += albedo * uLampColor[i] * max(dot(n, toLamp / d) * 0.6 + 0.4, 0.0) / (1.0 + d * d * 0.00024);
    }
    return c;
  }
`;

const domeBody = (over: string) => /* glsl */ `
  uniform float uCloudScale, uCloudAmount, uStars;
  uniform vec2 uCloudCover;
  uniform vec3 uCloudShade, uCloudLit;
  float cloud(vec2 p) {
    vec3 a = vec3(p * 0.07, uTime * 0.0016);
    vec3 w = warp(a * 0.6);
    return fractal(a + w * 0.1) + 0.36 * fractal(a * 4.1 + w * 0.2) + 0.12 * fractal(a * 15.0);
  }
  void main() {
    vec3 d = normalize(vWorld - cameraPosition);
    vec3 c = skyGlow(d);
    if (uStars > 0.5) {
      vec3 g = d * 150.0;
      vec3 f = fract(g) - 0.5;
      float h = fract(sin(dot(floor(g), vec3(12.98, 78.23, 37.71))) * 43758.5);
      c += step(0.988, h) * exp(-dot(f, f) * 40.0) * vec3(0.9, 0.95, 1.0) * 0.9 * smoothstep(0.12, 0.5, d.y);
    }
    if (d.y > 0.0) {
      vec2 p = d.xz / (d.y + 0.1) * uCloudScale;
      float n = cloud(p);
      float m = smoothstep(uCloudCover.x, uCloudCover.y, n);
      // Lit where the cloud thins toward the sun.
      float lit = clamp01(0.55 + (n - cloud(p + uSun.xz * 0.55)) * 1.5);
      float s = pow(max(dot(d, uSun), 0.0), 3.0);
      vec3 cc = mix(uCloudShade, uCloudLit, lit * (0.55 + 0.6 * s)) + uSunColor * s * m * (1.0 - m) * 0.7;
      c = mix(c, cc, m * smoothstep(0.0, 0.16, d.y) * uCloudAmount);
    }
    ${over}
    // Below the horizon, the dark of the ground: hidden in the view, but part of the light.
    gl_FragColor = vec4(c * mix(1.0, 0.3, smoothstep(-0.25, -0.6, d.y)), 1.0);
  }
`;

const worldVertex = /* glsl */ `
  varying vec3 vWorld;
  varying vec3 vNormalW;
  void main() {
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec4 w = modelMatrix * vec4(position, 1.0);
    vWorld = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

/** The noise volume the world's materials draw from. */
export function useVolume() {
  const gl = useThree((s) => s.gl);
  return useMemo(() => noiseVolume(gl), [gl]);
}

/** The uniforms skyGLSL reads, plus `extra`. */
export function skyUniforms(sky: Sky, volume: Texture, extra: Record<string, { value: unknown }> = {}) {
  const lamps = Array.from({ length: LAMPS }, (_, i) => sky.lamps[i] ?? NO_LAMP);
  return {
    uVolume: { value: volume },
    uTime: { value: 0 },
    uSun: { value: sky.sun },
    uSunColor: { value: sky.sunColor },
    uHorizon: { value: sky.horizon },
    uZenith: { value: sky.zenith },
    uHaze: { value: sky.haze },
    uFogDensity: { value: sky.fogDensity },
    uLampPos: { value: lamps.map((l) => l.position) },
    uLampColor: { value: lamps.map((l) => l.color) },
    ...extra,
  };
}

/** A material under the world's sky. `fragmentBody` writes gl_FragColor from vWorld and vNormalW. */
export function skyMaterial(sky: Sky, volume: Texture, fragmentBody: string, extra: Record<string, { value: unknown }> = {}, options: Partial<ShaderMaterial> = {}) {
  return new ShaderMaterial({
    uniforms: skyUniforms(sky, volume, extra),
    vertexShader: worldVertex,
    fragmentShader: `${skyGLSL}\nvarying vec3 vWorld;\nvarying vec3 vNormalW;\n${fragmentBody}`,
    ...options,
  });
}

/** The whole sky, on the inside of a sphere around the ship. */
function domeMaterial(sky: Sky, volume: Texture) {
  return skyMaterial(
    sky,
    volume,
    domeBody(sky.over ?? ""),
    {
      uCloudScale: { value: sky.clouds.scale },
      uCloudCover: { value: sky.clouds.cover },
      uCloudShade: { value: sky.clouds.shade },
      uCloudLit: { value: sky.clouds.lit },
      uCloudAmount: { value: sky.clouds.amount },
      uStars: { value: sky.stars ? 1 : 0 },
    },
    { side: BackSide, depthWrite: false },
  );
}

/** The world's sky: a dome that travels with the ship, drawn behind everything. */
export function SkyDome({ sky }: { sky: Sky }) {
  const group = useRef<Group>(null);
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  // Made once: a world's sky doesn't change while it is mounted.
  const [material] = useState(() => domeMaterial(sky, noiseVolume(gl)));
  useDispose(material);
  useFrame((state) => {
    group.current?.position.copy(camera.position);
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });
  return (
    <group ref={group}>
      <mesh material={material} renderOrder={-10}>
        <sphereGeometry args={[9000, 48, 32]} />
      </mesh>
    </group>
  );
}

/** The light the sky gives, for three's own materials: the sky itself, drawn once into a reflection map. */
function skyLight(gl: WebGLRenderer, sky: Sky) {
  const scene = new Scene();
  const dome = new Mesh(new SphereGeometry(10, 32, 16), domeMaterial(sky, noiseVolume(gl)));
  scene.add(dome);
  const generator = new PMREMGenerator(gl);
  const target = generator.fromScene(scene, 0, 0.1, 100);
  generator.dispose();
  dome.geometry.dispose();
  dome.material.dispose();
  return target;
}

/**
 * The world's air for its standard materials (loaded models), which three
 * lights and fogs itself: the scene's fog while the world shows (none in
 * space), and the sky's light on every standard material in the world that
 * has no light of its own. `intensity` scales that light.
 */
export function WorldAir({ sky, intensity = 1 }: { sky: Sky; intensity?: number }) {
  const marker = useRef<Group>(null);
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  // The haze at the horizon, away from the sun; three's fog thickens a little differently, so its density is matched by eye.
  const fog = useMemo(() => new FogExp2(sky.haze.clone().lerp(sky.horizon, 0.75).getHex(), sky.fogDensity * 1.2), [sky]);
  useEffect(() => () => void (scene.fog === fog && (scene.fog = null)), [scene, fog]);
  const light = useRef<Texture>(null);
  // The world's materials, lit once they have mounted (a few frames, for parts that mount late).
  const lighting = useRef(0);
  useEffect(() => {
    const target = skyLight(gl, sky);
    light.current = target.texture;
    lighting.current = 3;
    return () => target.dispose();
  }, [gl, sky]);
  useFrame(() => {
    let shown = true;
    marker.current?.traverseAncestors((o) => void (shown &&= o.visible));
    if (shown) scene.fog = fog;
    else if (scene.fog === fog) scene.fog = null;
    if (lighting.current > 0 && light.current && marker.current?.parent) {
      lighting.current--;
      shine(marker.current.parent, light.current, intensity);
    }
  });
  return <group ref={marker} />;
}

function shine(root: Object3D, light: Texture, intensity: number) {
  root.traverse((o) => {
    const materials = ((o as { material?: Material | Material[] }).material ?? []) as Material | Material[];
    for (const m of Array.isArray(materials) ? materials : [materials]) {
      const standard = m as MeshStandardMaterial;
      if (!standard.isMeshStandardMaterial || (standard.envMap && !standard.userData.worldLit)) continue;
      standard.envMap = light;
      standard.envMapIntensity = intensity;
      standard.userData.worldLit = true;
    }
  });
}
