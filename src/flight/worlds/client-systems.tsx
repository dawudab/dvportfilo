"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Shape,
  Vector3,
} from "three";
import type { Project } from "@/content/types";
import { useDispose } from "../dispose";
import { seeded } from "../random";
import { noiseVolume } from "../shaders/volume";
import type { WorldAssets } from "./assets";
import { WorldAir } from "./atmosphere";
import { type Placement, pieceHeight, pieces, Scatter } from "./models";
import { SignalBeam, useLandmark } from "./Landmark";
import { hazeColor, type Sky, SkyDome, skyGLSL, skyMaterial, skyUniforms } from "./sky";
import type { World } from "./types";

/**
 * Client Systems: a harbor city at dusk. The sea lies to the left, a lit
 * promenade runs along the quay, and the city climbs inland to the right
 * toward low mountains; across the bay, a far skyline. The landmark is a
 * ringed red tower at the water's edge. Near the ship the towers are real
 * models; farther off, lit blocks that the haze swallows. Units are meters.
 * The ship faces +z, so screen-right is -x.
 */

const LANDMARK = new Vector3(-95, 0, 190);
const SHIP_HOVER = new Vector3(0, 26, 0);
/** The quay stands this far above the sea. */
const QUAY = 6;
/** Model towers stand within this distance of the ship's hover point; blocks beyond. */
const NEAR = 1700;
/** The bay closes: past here the far shore rises out of the sea. */
const FAR_SHORE = [990, 1290] as const;

const SKY: Sky = {
  sun: new Vector3(0.62, 0.1, 0.78).normalize(),
  sunColor: new Color(1.5, 0.56, 0.26),
  horizon: new Color(0.46, 0.17, 0.13),
  zenith: new Color(0.03, 0.04, 0.125),
  haze: new Color(0.16, 0.085, 0.11),
  fogDensity: 0.00057,
  clouds: { scale: 2.1, cover: [0.02, 0.55], shade: new Color(0.035, 0.03, 0.06), lit: new Color(0.46, 0.19, 0.15), amount: 0.8 },
  stars: true,
  lamp: { position: LANDMARK.clone().add(new Vector3(0, 36, -12)), color: new Color(1.7, 0.17, 0.1) },
};

/** The shoreline: land lies at x below this line. One definition, for the scene and its shaders. */
const COAST = { offset: 87, waves: [[27, -0.007, 0.6], [15, -0.019, 0]] as const };
function coastX(z: number) {
  return -COAST.offset - COAST.waves.reduce((sum, [size, rate, phase]) => sum + size * Math.sin(z * rate + phase), 0);
}
const coastGLSL = /* glsl */ `
  float coastX(float z) {
    return -${COAST.offset.toFixed(1)}${COAST.waves.map(([size, rate, phase]) => ` - ${size.toFixed(1)} * sin(z * ${rate.toFixed(4)} + ${phase.toFixed(2)})`).join("")};
  }
`;

/** The ground's dark stone, and the warm glow of the promenade along the quay's edge. */
const groundGLSL = /* glsl */ `
  ${coastGLSL}
  vec3 ground(vec3 w, vec3 n) {
    float g = fractal(vec3(w.xz * 0.2, 0.8));
    vec3 albedo = mix(vec3(0.022, 0.024, 0.03), vec3(0.045, 0.042, 0.045), 0.5 + 0.5 * g);
    float inland = coastX(w.z) - w.x;
    return lightOn(albedo, n, w) + vec3(1.0, 0.6, 0.28) * exp(-abs(inland - 9.6) * 0.2) * 0.1;
  }
`;

function useVolume() {
  const gl = useThree((s) => s.gl);
  return useMemo(() => noiseVolume(gl), [gl]);
}

/** The bay: the sky and the sun on moving water, with the city's glow and the landmark's light drawn across it. */
function Sea() {
  const volume = useVolume();
  const material = useMemo(
    () =>
      skyMaterial(
        SKY,
        volume,
        /* glsl */ `
        void main() {
          vec3 r = vWorld - cameraPosition;
          float t = length(r);
          vec3 d = r / t;
          vec2 p = vWorld.xz;
          // Swells, waves and ripples, calming with distance.
          float near = exp(-t * 0.00117);
          vec3 a = warp(vec3(p * 0.0117 + vec2(uTime * 0.006, uTime * 0.004), uTime * 0.012));
          vec3 b = warp(vec3(p * 0.057 - vec2(uTime * 0.012, 0.0), uTime * 0.03));
          vec3 c = warp(vec3(p * 0.237 + vec2(0.0, uTime * 0.03), uTime * 0.05));
          vec3 n = normalize(vec3((a.xz * 0.035 + b.xz * 0.055 + c.xz * 0.045) * near, 1.0).xzy);
          vec3 bounce = reflect(d, n);
          bounce.y = abs(bounce.y) + 0.01;
          bounce = normalize(bounce);
          float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(n, -d), 0.0), 5.0);
          vec3 col = skyGlow(bounce) * fresnel + vec3(0.004, 0.016, 0.026);
          // The far city's lights, low along the horizon ahead.
          float across = -bounce.x / max(bounce.z, 0.05);
          float city = texture(uVolume, vec3(across * 1.7, 0.4, 0.2)).a * texture(uVolume, vec3(across * 9.0, 0.1, 0.6)).r;
          col += vec3(1.0, 0.58, 0.26) * smoothstep(0.13, 0.0, bounce.y) * city * city * 4.8 * step(0.0, bounce.z) * fresnel;
          // The landmark's light, a streak on the water.
          vec3 toLamp = normalize(uLampPos - vWorld);
          vec2 off = normalize(bounce.xz) - normalize(toLamp.xz);
          col += uLampColor * exp(-dot(off, off) * 900.0) * exp(-pow((bounce.y - toLamp.y) * 4.2, 2.0)) * 0.55;
          col += uSunColor * pow(max(dot(bounce, uSun), 0.0), 240.0) * 3.0;
          gl_FragColor = vec4(applyHaze(col, vWorld), 1.0);
        }`,
      ),
    [volume],
  );
  useDispose(material);
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });
  return (
    <mesh material={material} rotation-x={-Math.PI / 2} position={[0, -QUAY, 4000]}>
      <planeGeometry args={[40000, 40000]} />
    </mesh>
  );
}

/** The city's ground up to the far shore, and the quay wall along the water. */
function Land() {
  const volume = useVolume();
  const { shape, wall } = useMemo(() => {
    // Shape space is (x, -z), then laid flat.
    const shape = new Shape();
    shape.moveTo(coastX(-2000), 2000);
    for (let z = -2000; z <= 1200; z += 10) shape.lineTo(coastX(z), -z);
    shape.lineTo(-14000, -1200);
    shape.lineTo(-14000, 2000);
    shape.closePath();
    const points: number[] = [];
    const index: number[] = [];
    for (let z = -2000, i = 0; z <= 1200; z += 10, i++) {
      points.push(coastX(z), 0, z, coastX(z), -QUAY - 2, z);
      if (i > 0) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    const wall = new BufferGeometry();
    wall.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
    wall.setIndex(index);
    wall.computeVertexNormals();
    return { shape, wall };
  }, []);
  const material = useMemo(
    () =>
      skyMaterial(
        SKY,
        volume,
        /* glsl */ `
        ${groundGLSL}
        void main() {
          vec3 n = normalize(vNormalW);
          if (dot(n, cameraPosition - vWorld) < 0.0) n = -n;
          gl_FragColor = vec4(applyHaze(ground(vWorld, n), vWorld), 1.0);
        }`,
        {},
        { side: DoubleSide },
      ),
    [volume],
  );
  useDispose(wall, material);
  return (
    <>
      <mesh material={material} rotation-x={-Math.PI / 2}>
        <shapeGeometry args={[shape, 1]} />
      </mesh>
      <mesh geometry={wall} material={material} />
    </>
  );
}

/** Across the bay the far shore, and behind the city low mountains fading into the haze. */
function FarShore({ detail }: { detail: number }) {
  const volume = useVolume();
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(14000, 6600, Math.round(280 * detail), Math.round(130 * detail));
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, 900 + 3300);
    return g;
  }, [detail]);
  const material = useMemo(
    () =>
      skyMaterial(
        SKY,
        volume,
        /* glsl */ `
        ${groundGLSL}
        void main() {
          vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
          if (n.y < 0.0) n = -n;
          gl_FragColor = vec4(applyHaze(ground(vWorld, n), vWorld), 1.0);
        }`,
        {},
        {
          vertexShader: /* glsl */ `
            uniform highp sampler3D uVolume;
            varying vec3 vWorld;
            varying vec3 vNormalW;
            float fractalAt(vec2 p, float layer) { return textureLod(uVolume, vec3(p, layer), 0.0).a * 2.0 - 1.0; }
            void main() {
              vec4 w = modelMatrix * vec4(position, 1.0);
              float shore = smoothstep(${FAR_SHORE[0].toFixed(1)}, ${FAR_SHORE[1].toFixed(1)}, w.z);
              float hills = smoothstep(1700.0, 3200.0, w.z);
              w.y = -${QUAY.toFixed(1)} * (1.0 - shore) + hills * (210.0 + 330.0 * fractalAt(w.xz * 0.00037, 0.3) + 78.0 * fractalAt(w.xz * 0.0017, 0.6));
              vWorld = w.xyz;
              vNormalW = vec3(0.0, 1.0, 0.0);
              gl_Position = projectionMatrix * viewMatrix * w;
            }`,
        },
      ),
    [volume],
  );
  useDispose(geometry, material);
  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
}

type Tower = { position: Vector3; size: Vector3; seed: number };

/** Where the city's towers stand: rows inland from the quay, tallest in a cluster near the landmark, clear of it and the view to it. */
function cityPlan(count: number): Tower[] {
  const random = seeded(42);
  const toLandmark = LANDMARK.clone().sub(SHIP_HOVER).setY(0);
  const downtown = new Vector3(-900, 0, 2600);
  const towers: Tower[] = [];
  for (let tries = 0; towers.length < count && tries < count * 30; tries++) {
    const z = -500 + random() * 7500;
    const p = new Vector3(coastX(z) - 39 - Math.pow(random(), 1.4) * 4200, 0, z);
    if (p.distanceTo(LANDMARK) < 120) continue;
    // Keep the line of sight from the hover point to the landmark open.
    const rel = p.clone().sub(SHIP_HOVER).setY(0);
    const along = rel.dot(toLandmark) / toLandmark.lengthSq();
    if (along > 0 && along < 1.4 && rel.sub(toLandmark.clone().multiplyScalar(along)).length() < 75) continue;
    const cluster = Math.exp(-(((p.x + 300) / 180) ** 2) - (((p.z - 600) / 330) ** 2));
    const central = Math.exp(-p.distanceTo(downtown) / 900);
    if (random() > 0.25 + cluster + central) continue;
    const height = 18 + random() * 36 + cluster * (42 + 174 * Math.pow(random(), 1.6)) + central * Math.pow(random(), 1.5) * 200;
    towers.push({ position: p, size: new Vector3(21 + random() * 12, height, 21 + random() * 12), seed: random() });
  }
  return towers;
}

/** The skyline across the bay, on the far shore: tallest a little left of ahead. */
function farSkyline(count: number): Tower[] {
  const random = seeded(5);
  return Array.from({ length: count }, () => {
    const x = (random() - 0.5) * 1920;
    const tall = Math.exp(-(((x - 210) / 330) ** 2));
    const position = new Vector3(x, 0, FAR_SHORE[1] + 30 + random() * 270);
    return { position, size: new Vector3(30 + random() * 27, 27 + random() * 54 + tall * 240 * random(), 33), seed: random() };
  });
}

/** Far towers: blocks with rows of lit windows, drawn in one batch; with distance their windows blend into a glow. */
function Blocks({ towers }: { towers: Tower[] }) {
  const mesh = useRef<InstancedMesh>(null);
  const volume = useVolume();
  const { geometry, matrices } = useMemo(() => {
    const box = new BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    const flat = new Quaternion();
    box.setAttribute("aScale", new InstancedBufferAttribute(new Float32Array(towers.flatMap((t) => t.size.toArray())), 3));
    box.setAttribute("aSeed", new InstancedBufferAttribute(new Float32Array(towers.map((t) => t.seed)), 1));
    return { geometry: box, matrices: towers.map((t) => new Matrix4().compose(t.position, flat, t.size)) };
  }, [towers]);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: skyUniforms(SKY, volume),
        vertexShader: /* glsl */ `
          attribute vec3 aScale;
          attribute float aSeed;
          varying vec3 vLocal;
          varying vec3 vNormalL;
          varying vec3 vWorld;
          varying float vSeed;
          void main() {
            vLocal = position * aScale;
            vNormalL = normal;
            vSeed = aSeed;
            vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
            vWorld = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          ${skyGLSL}
          varying vec3 vLocal;
          varying vec3 vNormalL;
          varying vec3 vWorld;
          varying float vSeed;
          void main() {
            vec3 d = normalize(vWorld - cameraPosition);
            float t = length(vWorld - cameraPosition);
            vec3 n = vNormalL;
            float wall = 1.0 - step(0.5, n.y);
            float across = abs(n.x) > 0.5 ? vLocal.z : vLocal.x;
            vec2 cell = vec2(across / 3.75, vLocal.y / 5.1);
            vec2 f = fract(cell);
            float pick = fract(sin(dot(floor(cell) + vSeed * 91.0, vec2(12.98, 78.23))) * 43758.5);
            float floorPick = fract(sin(floor(cell.y) * 7.1 + vSeed * 33.0) * 917.0);
            float window = step(0.16, f.x) * step(f.x, 0.84) * step(0.28, f.y) * step(f.y, 0.8) * wall;
            // Up close each window; far off, their average glow.
            float sharp = smoothstep(1260.0, 330.0, t);
            float on = step(0.64, pick * 0.75 + floorPick * 0.35);
            vec3 glow = mix(vec3(1.0, 0.62, 0.28), vec3(0.72, 0.86, 1.0), step(0.78, pick));
            vec3 lights = glow * mix(0.13, window * on * (0.25 + pick * pick * 1.1), sharp) * 0.85 * wall * smoothstep(0.0, 18.0, vWorld.y + 6.0);
            vec3 albedo = mix(vec3(0.075, 0.085, 0.12), vec3(0.015, 0.02, 0.03), window * sharp);
            vec3 col = lightOn(albedo, n, vWorld) + lights;
            col += uSunColor * 0.35 * window * pow(max(dot(n, normalize(uSun - d)), 0.0), 60.0);
            gl_FragColor = vec4(applyHaze(col, vWorld), 1.0);
          }`,
      }),
    [volume],
  );

  useDispose(geometry, material);
  useLayoutEffect(() => {
    if (!mesh.current) return;
    matrices.forEach((m, i) => mesh.current!.setMatrixAt(i, m));
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [matrices]);

  return <instancedMesh ref={mesh} args={[geometry, material, matrices.length]} frustumCulled={false} />;
}

/**
 * Near towers: the skyline model's buildings, each standing in for a planned
 * tower of about its height, turned and tinted so repeats don't show.
 */
function towerPlacements(towers: Tower[], model: Object3D): Placement[] {
  const heights = pieces(model).map(pieceHeight);
  const random = seeded(11);
  return towers.map((t) => {
    // The building nearest in height, scaled the rest of the way.
    let piece = 0;
    for (let i = 1; i < heights.length; i++) if (Math.abs(heights[i] - t.size.y) < Math.abs(heights[piece] - t.size.y)) piece = i;
    const scale = Math.min(1.5, Math.max(0.35, t.size.y / heights[piece]));
    return { piece, position: t.position, turn: Math.floor(random() * 4) * (Math.PI / 2), scale, tint: new Color().setHSL(0.6 + random() * 0.1, 0.08, 0.75 + random() * 0.3) };
  });
}

/** The city: model towers near the ship, blocks beyond and across the bay. */
function City({ count, towers: model }: { count: number; towers?: Object3D }) {
  const { near, far } = useMemo(() => {
    const plan = cityPlan(count);
    const isNear = (t: Tower) => !!model && t.position.distanceTo(SHIP_HOVER) < NEAR;
    const near = plan.filter(isNear);
    return {
      near: model && near.length ? towerPlacements(near, model) : [],
      far: [...plan.filter((t) => !isNear(t)), ...farSkyline(Math.round(count / 10))],
    };
  }, [count, model]);
  return (
    <>
      <Blocks towers={far} />
      {model && near.length > 0 && <Scatter model={model} placements={near} />}
    </>
  );
}

/** The promenade's lamps along the quay, and thousands of small warm street lights that give the city its scale. */
function StreetLights({ count }: { count: number }) {
  const geometry = useMemo(() => {
    const random = seeded(7);
    const points: number[] = [];
    for (let z = -400; z < 1200; z += 15) points.push(coastX(z) - 9.6, 1.5, z);
    while (points.length / 3 < count) {
      const z = -400 + random() * 2000;
      const street = Math.round((coastX(z) - 40 - random() * 3800) / 60) * 60;
      points.push(street + (random() - 0.5) * 2, 1.2, Math.round(z / 6) * 6);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(points), 3));
    return g;
  }, [count]);
  const pixelRatio = useThree((s) => s.viewport.dpr);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uPixelRatio: { value: pixelRatio }, uFogDensity: { value: SKY.fogDensity } },
        vertexShader: /* glsl */ `
          uniform float uPixelRatio;
          varying vec3 vWorld;
          void main() {
            vec4 w = modelMatrix * vec4(position, 1.0);
            vWorld = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
            gl_PointSize = clamp(900.0 / gl_Position.w, 1.2, 5.0) * uPixelRatio;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uFogDensity;
          varying vec3 vWorld;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float a = smoothstep(1.0, 0.0, d);
            float fade = exp(-pow(length(vWorld - cameraPosition) * uFogDensity, 1.35));
            gl_FragColor = vec4(vec3(1.0, 0.62, 0.3) * a * a * fade * 1.6, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [pixelRatio],
  );
  useDispose(geometry, material);
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

/** The ringed tower's neon: four rings (height, radius) stepping in as they rise. */
const RINGS = [
  [13.2, 42.6],
  [25.2, 37.5],
  [37.2, 32.7],
  [47.4, 28.2],
] as const;
const NEON = new Color(2.6, 0.14, 0.08);
const NEON_LIT = NEON.clone().multiplyScalar(1.6);

/**
 * MPK Fitness Club: a ringed tower at the water's edge, its ribs leaning in
 * to a crown of red neon. Hovering or focusing its link brightens the rings
 * and sends up a signal beam; selecting it flies there.
 */
function RingedTower({ project }: { project: Project }) {
  const { lit, bind } = useLandmark(project);
  const volume = useVolume();
  const neon = useMemo(() => new MeshBasicMaterial({ color: NEON.clone() }), []);
  // Dark metal under the dusk sky, caught by the neon's own red light.
  const [base, core, rib] = useMemo(
    () =>
      [new Color(0.09, 0.09, 0.1), new Color(0.05, 0.05, 0.06), new Color(0.13, 0.13, 0.15)].map((color) =>
        skyMaterial(
          SKY,
          volume,
          /* glsl */ `
          uniform vec3 uColor;
          void main() {
            vec3 n = normalize(vNormalW);
            vec3 d = normalize(vWorld - cameraPosition);
            vec3 col = lightOn(uColor, n, vWorld) + uSunColor * 0.3 * pow(max(dot(n, normalize(uSun - d)), 0.0), 40.0);
            gl_FragColor = vec4(applyHaze(col, vWorld), 1.0);
          }`,
          { uColor: { value: color } },
        ),
      ),
    [volume],
  );
  useDispose(neon, base, core, rib);
  const ribs = useMemo(() => {
    const up = new Vector3(0, 1, 0);
    return Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2;
      const from = new Vector3(Math.cos(a) * 46.2, 3, Math.sin(a) * 46.2);
      const to = new Vector3(Math.cos(a) * 28.5, 46.5, Math.sin(a) * 28.5);
      const along = to.clone().sub(from);
      return { position: from.clone().add(to).multiplyScalar(0.5), length: along.length(), turn: new Quaternion().setFromUnitVectors(up, along.normalize()) };
    });
  }, []);
  useFrame((_, delta) => {
    neon.color.lerp(lit ? NEON_LIT : NEON, Math.min(1, delta * 6));
  });
  return (
    <group position={LANDMARK} {...bind}>
      <mesh position={[0, 1.65, 0]} material={base}>
        <cylinderGeometry args={[51, 51, 9.3, 64]} />
      </mesh>
      <mesh position={[0, 21.9, 0]} material={core}>
        <cylinderGeometry args={[28.8, 28.8, 43.8, 48]} />
      </mesh>
      {ribs.map((r, i) => (
        <mesh key={i} position={r.position} quaternion={r.turn} material={rib}>
          <boxGeometry args={[1.65, r.length, 1.65]} />
        </mesh>
      ))}
      {RINGS.map(([y, radius]) => (
        <mesh key={y} position={[0, y, 0]} rotation-x={Math.PI / 2} material={neon}>
          <torusGeometry args={[radius, 0.9, 8, 96]} />
        </mesh>
      ))}
      <pointLight position={[0, 36, -60]} color="#ff3a2a" intensity={3000} distance={260} decay={2} />
      <SignalBeam position={[0, 50, 0]} lit={lit} />
    </group>
  );
}

function ClientSystemsSurface({ projects, detail, assets }: { projects: Project[]; detail: number; assets: WorldAssets }) {
  const { models, environment } = assets;
  const haze = useMemo(() => hazeColor(SKY), []);
  return (
    <>
      <SkyDome sky={SKY} />
      <WorldAir haze={haze} density={SKY.fogDensity * 1.2} environment={environment} intensity={1} />
      <Sea />
      <Land />
      <FarShore detail={detail} />
      <City count={Math.round(1800 * detail)} towers={models.towers} />
      <StreetLights count={Math.round(4000 * detail)} />
      {projects[0] && <RingedTower project={projects[0]} />}
      {/* Dusk: the deep blue overhead, the low red sun ahead. */}
      <hemisphereLight args={["#2a3a7a", "#1a1016", 0.45]} />
      <directionalLight position={SKY.sun.clone().multiplyScalar(1000)} intensity={1.3} color="#ff8a5a" />
    </>
  );
}

export const clientSystems: World = {
  planet: {
    radius: 1150,
    look: {
      surface: "ocean",
      air: [0.3, 0.58, 1.15],
      spin: 1.9,
    },
    nebula: [0.05, 0.1, 0.22, 0.5],
  },
  Surface: ClientSystemsSurface,
  exposure: 0.8,
  sun: SKY.sun,
  hoverViews: [{ position: [SHIP_HOVER.x, SHIP_HOVER.y, SHIP_HOVER.z], lookAt: [-40, 16, 190], lookAtCentered: [-95, 22, 190] }],
  // Down out of the clouds over the sea, then in along the shore to the tower.
  entryPath: [
    [700, 950, -2000],
    [330, 420, -1000],
    [95, 120, -340],
  ],
  // Up past the tower and out over the bay, back into the clouds.
  exitPath: [
    [40, 70, 140],
    [160, 280, 560],
    [300, 720, 1250],
    [450, 1150, 1950],
  ],
};
