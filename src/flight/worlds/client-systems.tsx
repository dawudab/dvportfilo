"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Euler,
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Shape,
  type Texture,
  Vector3,
} from "three";
import type { Project } from "@/content/types";
import { noiseGLSL } from "../shaders/noise";
import { useDispose } from "../dispose";
import { seeded } from "../random";
import { assetEntry, type WorldAssets } from "./assets";
import { type Atmosphere, atmosphereGLSL, atmosphereUniforms, SkyDome, WorldFog, worldMaterial as baseMaterial } from "./atmosphere";
import { LandmarkScreen, SignalBeam, useLandmark } from "./Landmark";
import type { World } from "./types";

/**
 * Client Systems: a lit coastal city at dusk under a real sky. The sea lies to
 * the left, the city climbs inland to the right, and each client is a distinct
 * building. Near the ship the towers are real models; farther off, lit blocks
 * that the haze swallows. Units are meters. The ship faces +z, so screen-right is -x.
 */

/** Toward the glow where the sun has set in the sky image (its brightest point, measured from the HDR). */
const SUN = new Vector3(0.824, 0.21, 0.526).normalize();
/** How bright the sky image shows: dimmed from the file, so the sky is deep dusk and the city's lights carry the scene. */
const SKY_GAIN = 0.55;
/** Colors read from the sky image (linear light), at the same brightness, so the haze and the sky agree. */
const AIR: Atmosphere = {
  sun: SUN,
  hazeCool: new Color(0.15, 0.13, 0.2).multiplyScalar(SKY_GAIN),
  hazeWarm: new Color(0.66, 0.4, 0.4).multiplyScalar(SKY_GAIN),
  fogDensity: 0.00042,
  zenith: new Color(0.19, 0.22, 0.41).multiplyScalar(SKY_GAIN),
  upper: new Color(0.26, 0.28, 0.45).multiplyScalar(SKY_GAIN),
  sunset: new Color(1, 0.76, 0.64).multiplyScalar(SKY_GAIN),
};
/** Model towers stand within this distance of the ship's hover point; blocks beyond. */
const NEAR = 1700;
const HALL_POSITION = new Vector3(-95, 0, 190);
const SHIP_HOVER = new Vector3(0, 26, 0);

/** The shoreline: land lies at x below this line. */
function coastX(z: number) {
  return -24 - 38 * Math.sin(z * 0.0021) - 12 * Math.sin(z * 0.009 + 1);
}



function worldMaterial(fragmentBody: string, extra: Record<string, { value: unknown }> = {}) {
  return baseMaterial(AIR, fragmentBody, extra);
}

/**
 * The sky image, looked up by direction: equirectangular, cropped below the
 * horizon by the build (assets.json `below`). Without the file, the plain sky.
 * Sampled at full size: a smooth sky needs no smaller copies, and their seam would show.
 */
const SKY_LOOKUP = /* glsl */ `
  uniform sampler2D uSky;
  uniform float uSkyBelow, uSkyGain, uHasSky;
  vec3 sky(vec3 dir) {
    if (uHasSky < 0.5) return skyColor(dir);
    float u = atan(dir.z, dir.x) / 6.2831853 + 0.5;
    float v = (0.5 - asin(clamp(dir.y, -1.0, 1.0)) / 3.1415927) / (0.5 + uSkyBelow);
    return textureLod(uSky, vec2(u, min(v, 1.0)), 0.0).rgb * uSkyGain;
  }
`;
function skyUniforms(texture: Texture | undefined) {
  return { uSky: { value: texture ?? null }, uSkyBelow: { value: assetEntry("client-systems", "sky")?.below ?? 0 }, uSkyGain: { value: SKY_GAIN }, uHasSky: { value: texture ? 1 : 0 } };
}

const SKY = /* glsl */ `
  ${SKY_LOOKUP}
  void main() {
    gl_FragColor = vec4(sky(normalize(vWorld - cameraPosition)), 1.0);
  }`;

function Sea({ skyTexture }: { skyTexture?: Texture }) {
  const material = useMemo(
    () =>
      worldMaterial(
        /* glsl */ `
        ${SKY_LOOKUP}
        uniform float uTime;
        float waves(vec2 p) {
          return valueNoise(vec3(p * 0.06, uTime * 0.35)) * 0.6 + valueNoise(vec3(p * 0.21, uTime * 0.6)) * 0.4;
        }
        void main() {
          vec2 p = vWorld.xz;
          float h = waves(p);
          vec3 n = normalize(vec3((h - waves(p + vec2(0.8, 0.0))) * 2.2, 1.0, (h - waves(p + vec2(0.0, 0.8))) * 2.2));
          vec3 v = normalize(cameraPosition - vWorld);
          vec3 r = reflect(-v, n);
          r.y = abs(r.y);
          float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
          vec3 col = mix(vec3(0.012, 0.03, 0.05), sky(r), fresnel);
          gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
        }`,
        { uTime: { value: 0 }, ...skyUniforms(skyTexture) },
      ),
    [skyTexture],
  );
  useDispose(material);
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });
  return (
    <mesh material={material} rotation-x={-Math.PI / 2} position={[0, -0.5, 4000]}>
      <planeGeometry args={[40000, 40000]} />
    </mesh>
  );
}

function Land({ asphalt }: { asphalt?: Texture }) {
  const shape = useMemo(() => {
    // Shape space is (x, -z), then laid flat.
    const s = new Shape();
    s.moveTo(coastX(-2000), 2000);
    for (let z = -2000; z <= 12000; z += 25) s.lineTo(coastX(z), -z);
    s.lineTo(-14000, -12000);
    s.lineTo(-14000, 2000);
    s.closePath();
    return s;
  }, []);
  const material = useMemo(
    () =>
      worldMaterial(
        /* glsl */ `
        uniform sampler2D uAsphalt;
        uniform float uHasAsphalt;
        void main() {
          float ground = fbm(vec3(vWorld.xz * 0.004, 0.0));
          vec3 col = mix(vec3(0.018, 0.02, 0.025), vec3(0.045, 0.045, 0.045), ground);
          // Real asphalt, a tile every 30 m, in the dim light after sunset.
          if (uHasAsphalt > 0.5) col = texture2D(uAsphalt, vWorld.xz / 30.0).rgb * mix(0.22, 0.32, ground);
          // Streets every 60 m, lit warm along their edges.
          vec2 cell = abs(fract(vWorld.xz / 60.0) - 0.5) * 60.0;
          float street = 1.0 - smoothstep(4.0, 5.0, min(cell.x, cell.y));
          float edge = (1.0 - smoothstep(0.0, 1.2, abs(min(cell.x, cell.y) - 4.5))) * street;
          col = mix(col, vec3(0.05, 0.05, 0.055), street);
          col += vec3(1.0, 0.62, 0.32) * edge * 0.18;
          gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
        }`,
        { uAsphalt: { value: asphalt ?? null }, uHasAsphalt: { value: asphalt ? 1 : 0 } },
      ),
    [asphalt],
  );
  useDispose(material);
  return (
    <mesh material={material} rotation-x={-Math.PI / 2}>
      <shapeGeometry args={[shape, 1]} />
    </mesh>
  );
}

/** Low mountains far inland, mostly lost in the haze. */
function Hills() {
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(22000, 6000, 220, 60);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const ridge = Math.abs(Math.sin(x * 0.0011 + Math.sin(z * 0.0009) * 2)) * 0.6 + Math.abs(Math.sin(x * 0.0031 + z * 0.0013)) * 0.4;
      const edge = Math.min(1, Math.max(0, (z + 2600) / 2200));
      pos.setY(i, ridge * ridge * 900 * edge);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const material = useMemo(
    () =>
      worldMaterial(/* glsl */ `
        void main() {
          float lit = max(dot(normalize(vNormalW), uSun), 0.0);
          vec3 col = vec3(0.03, 0.04, 0.05) + vec3(0.35, 0.2, 0.12) * lit * 0.25;
          gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
        }`),
    [],
  );
  useDispose(geometry, material);
  return <mesh geometry={geometry} material={material} position={[-6000, 0, 9500]} />;
}

/** Where the city's towers stand: densest downtown, clear of the landmark and the view to it. */
function cityPlan(count: number) {
  const random = seeded(42);
  const downtown = new Vector3(-900, 0, 2600);
  const toHall = HALL_POSITION.clone().sub(SHIP_HOVER).setY(0);
  const towers: { position: Vector3; size: Vector3; seed: number }[] = [];
  for (let tries = 0; towers.length < count && tries < count * 30; tries++) {
    const z = -500 + random() * 7500;
    const p = new Vector3(coastX(z) - 30 - Math.pow(random(), 1.4) * 4200, 0, z);
    if (p.distanceTo(HALL_POSITION) < 120) continue;
    // Keep the line of sight from the hover point to the hall open.
    const rel = p.clone().sub(SHIP_HOVER).setY(0);
    const along = rel.dot(toHall) / toHall.lengthSq();
    if (along > 0 && along < 1.4 && rel.sub(toHall.clone().multiplyScalar(along)).length() < 75) continue;
    const nearDowntown = Math.exp(-p.distanceTo(downtown) / 900);
    if (random() > 0.25 + nearDowntown) continue;
    const height = 9 + Math.pow(random(), 2.2) * 45 + nearDowntown * Math.pow(random(), 1.5) * 230;
    towers.push({ position: p, size: new Vector3(14 + random() * 22, height, 14 + random() * 22), seed: random() });
  }
  return towers;
}

/** Far towers: lit blocks, drawn in one batch. */
function Blocks({ towers }: { towers: ReturnType<typeof cityPlan> }) {
  const mesh = useRef<InstancedMesh>(null);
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
        uniforms: atmosphereUniforms(AIR),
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
          ${noiseGLSL}
          ${atmosphereGLSL}
          varying vec3 vLocal;
          varying vec3 vNormalL;
          varying vec3 vWorld;
          varying float vSeed;
          void main() {
            vec3 wall = mix(vec3(0.05, 0.055, 0.065), vec3(0.09, 0.09, 0.1), vSeed);
            float sunLit = max(dot(vNormalL, uSun), 0.0);
            vec3 col = wall * (0.35 + sunLit * vec3(1.6, 1.0, 0.7));
            if (vNormalL.y < 0.5) {
              float u = abs(vNormalL.x) > 0.5 ? vLocal.z : vLocal.x;
              float face = abs(vNormalL.x) > 0.5 ? sign(vNormalL.x) : 2.0 + sign(vNormalL.z);
              vec2 cell = vec2(u / 3.2, vLocal.y / 3.6);
              vec2 f = fract(cell);
              float window = step(0.2, f.x) * step(f.x, 0.8) * step(0.28, f.y) * step(f.y, 0.78) * step(1.0, cell.y);
              float h = hash13(vec3(floor(cell), vSeed * 97.0 + face));
              float lit = step(0.5 + vSeed * 0.25, h);
              vec3 glow = mix(vec3(1.0, 0.72, 0.42), vec3(0.75, 0.88, 1.0), step(0.8, hash13(vec3(floor(cell) + 7.0, face))));
              vec3 glass = vec3(0.025, 0.04, 0.06);
              col = mix(col, mix(glass, glow * (0.55 + h * 0.9), lit), window);
            }
            gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
          }`,
      }),
    [],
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
 * tower of about its height, turned and tinted so repeats don't show. One
 * batch per building.
 */
function ModelTowers({ towers, model, environment }: { towers: ReturnType<typeof cityPlan>; model: Object3D; environment: Texture | null }) {
  const batches = useMemo(() => {
    const kinds = model.children.filter((o): o is Mesh => (o as Mesh).isMesh);
    const heights = kinds.map((m) => {
      m.geometry.computeBoundingBox();
      return m.geometry.boundingBox!.max.y;
    });
    const placed = kinds.map(() => [] as { matrix: Matrix4; tint: Color }[]);
    const random = seeded(11);
    for (const t of towers) {
      // The building nearest in height, scaled the rest of the way.
      let k = 0;
      for (let i = 1; i < kinds.length; i++) if (Math.abs(heights[i] - t.size.y) < Math.abs(heights[k] - t.size.y)) k = i;
      const scale = Math.min(1.5, Math.max(0.35, t.size.y / heights[k]));
      const turn = new Quaternion().setFromEuler(new Euler(0, Math.floor(random() * 4) * (Math.PI / 2), 0));
      const tint = new Color().setHSL(0.6 + random() * 0.1, 0.08, 0.75 + random() * 0.3);
      placed[k].push({ matrix: new Matrix4().compose(t.position, turn, new Vector3(scale, scale, scale)), tint });
    }
    return kinds.flatMap((mesh, k) => {
      if (!placed[k].length) return [];
      const material = (mesh.material as MeshStandardMaterial).clone();
      material.envMap = environment;
      material.envMapIntensity = 0.8;
      const batch = new InstancedMesh(mesh.geometry, material, placed[k].length);
      placed[k].forEach((p, i) => {
        batch.setMatrixAt(i, p.matrix);
        batch.setColorAt(i, p.tint);
      });
      batch.computeBoundingSphere();
      return [batch];
    });
  }, [towers, model, environment]);
  // The geometry belongs to the loaded model, freed with the world's files; the material copies are this city's.
  useEffect(() => () => batches.forEach((b) => (b.material as Material).dispose()), [batches]);
  return (
    <>
      {batches.map((b) => (
        <primitive key={b.uuid} object={b} />
      ))}
    </>
  );
}

/** The city: model towers near the ship, blocks beyond. */
function City({ count, towers: model, environment }: { count: number; towers?: Object3D; environment: Texture | null }) {
  const { near, far } = useMemo(() => {
    const plan = cityPlan(count);
    const isNear = (t: (typeof plan)[number]) => !!model && t.position.distanceTo(SHIP_HOVER) < NEAR;
    return { near: plan.filter(isNear), far: plan.filter((t) => !isNear(t)) };
  }, [count, model]);
  return (
    <>
      <Blocks towers={far} />
      {model && near.length > 0 && <ModelTowers towers={near} model={model} environment={environment} />}
    </>
  );
}

/** Street and promenade lights: thousands of small warm points that give the city its scale. */
function StreetLights({ count }: { count: number }) {
  const geometry = useMemo(() => {
    const random = seeded(7);
    const points: number[] = [];
    // The promenade follows the shore.
    for (let z = -400; z < 7000; z += 12) points.push(coastX(z) - 8, 1.5, z);
    // A loose street grid inland.
    while (points.length / 3 < count) {
      const z = -400 + random() * 7200;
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
        uniforms: { uPixelRatio: { value: pixelRatio }, ...atmosphereUniforms(AIR) },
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
          ${atmosphereGLSL}
          varying vec3 vWorld;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float a = smoothstep(1.0, 0.0, d);
            float dist = length(vWorld - cameraPosition);
            float fade = exp(-pow(dist * uFogDensity * 0.8, 2.0));
            gl_FragColor = vec4(vec3(1.0, 0.7, 0.38) * a * a * fade * 1.4, 1.0);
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

/**
 * MPK Fitness Club: a monumental training hall under a vaulted roof, its
 * real site shown on a giant facade screen. Hovering or focusing its link
 * lights it and sends up a signal beam; selecting it flies there.
 */
function TrainingHall({ project, assets }: { project: Project; assets: WorldAssets }) {
  const facing = Math.atan2(SHIP_HOVER.x - HALL_POSITION.x, SHIP_HOVER.z - HALL_POSITION.z);
  const { lit, bind } = useLandmark(project);
  const ribs = useMemo(() => Array.from({ length: 12 }, (_, i) => -60 + i * (120 / 11)), []);
  const { textures: t, environment } = assets;
  // Cast concrete, a texture tile every 8 m on every face.
  const body = useMemo(() => tiledBox(130, 64, 76, 8), []);
  const plaza = useMemo(() => tiledPlane(110, 30, 30), []);
  useDispose(body, plaza);
  return (
    <group position={HALL_POSITION} rotation-y={facing}>
      {/* The hall's body and vaulted roof. */}
      <mesh position={[0, 32, -38]} geometry={body}>
        <meshStandardMaterial
          color="#8a8f99"
          map={t["concrete-color"]}
          normalMap={t["concrete-normal"]}
          aoMap={t["concrete-arm"]}
          roughnessMap={t["concrete-arm"]}
          roughness={1}
          metalness={0}
          envMap={environment}
          envMapIntensity={0.7}
        />
      </mesh>
      <mesh position={[0, 64, -38]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[38, 38, 130, 48, 1, true, 0, Math.PI]} />
        <meshStandardMaterial color="#5a616c" roughness={0.38} metalness={0.8} side={2} />
      </mesh>
      {ribs.map((x) => (
        <mesh key={x} position={[x, 64, -38]} rotation-y={Math.PI / 2}>
          <torusGeometry args={[38.6, 0.7, 8, 32, Math.PI]} />
          <meshStandardMaterial color="#3a3f47" roughness={0.4} metalness={0.8} />
        </mesh>
      ))}
      {/* Two slender pylons frame the facade. */}
      {[-70, 70].map((x) => (
        <group key={x} position={[x, 0, 2]}>
          <mesh position={[0, 55, 0]}>
            <boxGeometry args={[5, 110, 5]} />
            <meshStandardMaterial color="#14171b" roughness={0.6} metalness={0.5} />
          </mesh>
          <mesh position={[0, 111, 0]}>
            <sphereGeometry args={[1.2, 12, 8]} />
            <meshBasicMaterial color="#ff5a4a" toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* The facade screen and its frame. */}
      <group position={[0, 36, 0.8]} {...bind}>
        <LandmarkScreen project={project} width={96} lit={lit} />
        <mesh position={[0, 0, -0.6]}>
          <boxGeometry args={[100, 64, 1]} />
          <meshStandardMaterial color="#0d0f12" roughness={0.5} metalness={0.6} />
        </mesh>
      </group>
      {/* The entrance and the plaza it lights. */}
      <mesh position={[0, 2.5, 1]}>
        <boxGeometry args={[40, 1, 2]} />
        <meshBasicMaterial color="#ffd7ad" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.05, 16]} rotation-x={-Math.PI / 2} geometry={plaza}>
        <meshStandardMaterial color="#8a8c92" map={t["asphalt-color"]} roughness={0.35} metalness={0.1} envMap={environment} envMapIntensity={0.9} />
      </mesh>
      <pointLight position={[0, 24, 30]} color="#ff6a52" intensity={3500} distance={200} decay={2} />
      <SignalBeam position={[0, 102, -38]} lit={lit} />
    </group>
  );
}

/** A box whose texture repeats every `tile` meters on each face, rather than stretching once across it. */
function tiledBox(width: number, height: number, depth: number, tile: number) {
  const g = new BoxGeometry(width, height, depth);
  // Faces in order +x, -x, +y, -y, +z, -z; four corners each, spanning these sizes.
  const spans = [[depth, height], [depth, height], [width, depth], [width, depth], [width, height], [width, height]];
  const uv = g.attributes.uv as BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const [su, sv] = spans[Math.floor(i / 4)];
    uv.setXY(i, (uv.getX(i) * su) / tile, (uv.getY(i) * sv) / tile);
  }
  return g;
}

function tiledPlane(width: number, height: number, tile: number) {
  const g = new PlaneGeometry(width, height);
  const uv = g.attributes.uv as BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * width) / tile, (uv.getY(i) * height) / tile);
  return g;
}

function ClientSystemsSurface({ projects, detail, assets }: { projects: Project[]; detail: number; assets: WorldAssets }) {
  const { textures, models, environment } = assets;
  const sky = useMemo(() => skyUniforms(textures.sky), [textures.sky]);
  return (
    <>
      <SkyDome a={AIR} body={SKY} extra={sky} />
      <WorldFog a={AIR} />
      <Sea skyTexture={textures.sky} />
      <Land asphalt={textures["asphalt-color"]} />
      <Hills />
      <City count={Math.round(1800 * detail)} towers={models.towers} environment={environment} />
      <StreetLights count={Math.round(5000 * detail)} />
      {projects[0] && <TrainingHall project={projects[0]} assets={assets} />}
      {/* The last light: the lavender sky overhead, the glow low in the west. */}
      <hemisphereLight args={["#8d8fc4", "#141218", 0.35]} />
      <directionalLight position={SUN.clone().multiplyScalar(1000)} intensity={1.1} color="#ffc4a0" />
    </>
  );
}

export const clientSystems: World = {
  planet: {
    radius: 1150,
    look: {
      seed: 3.7,
      land: 0.42,
      ocean: ["#03141f", "#0b4a57"],
      ground: ["#2b2a22", "#5a5443"],
      cityLights: 1,
      cityColor: "#ffc27a",
      clouds: 0.55,
      atmosphere: "#7cc9ff",
    },
    maps: { day: "earth-day", night: "earth-night", clouds: "earth-clouds" },
  },
  Surface: ClientSystemsSurface,
  exposure: 1.2,
  sun: SUN,
  hoverViews: [{ position: [SHIP_HOVER.x, SHIP_HOVER.y, SHIP_HOVER.z], lookAt: [-40, 9, 190], lookAtCentered: [-92, 2, 190] }],
  // Down out of the clouds over the sea, then in along the shore to the hall.
  entryPath: [
    [700, 950, -2000],
    [330, 420, -1000],
    [95, 120, -340],
  ],
  // Up past the hall and out over the bay, back into the clouds.
  exitPath: [
    [40, 70, 140],
    [160, 280, 560],
    [300, 720, 1250],
    [450, 1150, 1950],
  ],
};
