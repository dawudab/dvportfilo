"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  Color,
  DodecahedronGeometry,
  EdgesGeometry,
  type InstancedMesh,
  type Mesh,
  type MeshBasicMaterial,
  Matrix4,
  type Object3D,
  PlaneGeometry,
  type PointLight,
  Quaternion,
  ShaderMaterial,
  type Texture,
  Vector3,
} from "three";
import type { Project } from "@/content/types";
import { useDispose } from "../dispose";
import { seeded } from "../random";
import type { WorldAssets } from "./assets";
import { type Atmosphere, atmosphereUniforms, BLANK, type SkyImage, SkyDome, skyLookupGLSL, skyTurn, skyUniforms, triplanarGLSL, WorldAir, worldMaterial } from "./atmosphere";
import { Scatter, scatterAround } from "./models";
import { LandmarkScreen, SignalBeam, useLandmark } from "./Landmark";
import type { HoverView, World } from "./types";

/**
 * Concept Lab: a world still being formed, under a storm. Rock lifts off the
 * plain and gathers into land; lightning lights the clouds. Concepts stand as
 * translucent, unfinished structures. Units are meters; the ship faces +z, so
 * screen-left is +x.
 */

const SUN = new Vector3(0.4, 0.06, 1).normalize();
/** The overcast picture darkened and cooled: storm light. */
const STORM = new Color(0.32, 0.34, 0.4);
/** Its brightest patch, measured from the HDR; the picture turns to put it toward SUN. */
const SKY_IMAGE: SkyImage = { world: "concept-lab", sun: new Vector3(0.806, 0.568, -0.168), gain: STORM };
/** Colors read from the sky picture (linear light), darkened the same, so the haze meets the sky. */
const AIR: Atmosphere = {
  sun: SUN,
  hazeCool: new Color(0.188, 0.18, 0.171).multiply(STORM),
  hazeWarm: new Color(0.353, 0.282, 0.211).multiply(STORM),
  fogDensity: 0.0006,
  zenith: new Color(0.519, 0.518, 0.52).multiply(STORM),
  upper: new Color(0.331, 0.33, 0.329).multiply(STORM),
  sunset: new Color(0.383, 0.368, 0.351).multiply(STORM),
};

const MATTERLINE = new Vector3(70, 0, 240);
const AFTERHOP = new Vector3(-72, 0, 640);
const HOVER = [new Vector3(-6, 34, 90), new Vector3(8, 32, 500)];

/** One shared flash level, so the sky, ground and structures all light together. */
const flash = { value: 0 };
function stormFlash(t: number) {
  // Two quick strokes every few seconds, at uneven intervals.
  const cycle = t % 7.3;
  const a = Math.exp(-Math.pow((cycle - 0.4) * 14, 2));
  const b = Math.exp(-Math.pow((cycle - 0.62) * 18, 2)) * 0.7;
  const late = t % 11.1;
  const c = Math.exp(-Math.pow((late - 5.2) * 12, 2)) * 0.8;
  return Math.max(a, b, c);
}

function groundHeight(x: number, z: number) {
  const ridges = Math.abs(Math.sin(x * 0.006 + Math.sin(z * 0.002) * 2)) * 40 + Math.sin(z * 0.009 + x * 0.004) * 8;
  return Math.max(-2, ridges * Math.min(1, Math.abs(x) / 260) + Math.min(Math.abs(x) * 0.05, 40) - 4);
}

const SKY = /* glsl */ `
  ${skyLookupGLSL}
  uniform float uTime, uFlash;
  void main() {
    vec3 dir = normalize(vWorld - cameraPosition);
    vec3 col = sky(dir) * (1.0 + uFlash * 2.5);
    // A low storm deck, rolling slowly; lightning lights it from inside.
    vec3 q = vec3(dir.xz / (dir.y + 0.15) * 1.2 + vec2(uTime * 0.01, 0.0), uTime * 0.02);
    float deck = smoothstep(0.35, 0.75, fbm(q)) * smoothstep(0.0, 0.12, dir.y);
    float cell = smoothstep(0.55, 0.9, fbm(q * 0.6 + 7.0));
    vec3 cloud = mix(vec3(0.05, 0.06, 0.08), vec3(0.24, 0.24, 0.27), fbm(q * 2.0));
    cloud += vec3(0.7, 0.78, 1.0) * uFlash * (0.4 + cell * 2.0);
    col = mix(col, cloud, deck * 0.7);
    gl_FragColor = vec4(col, 1.0);
  }`;

function Plain({ basalt }: { basalt?: Texture }) {
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(4000, 7000, 140, 220);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, 1600);
    const pos = g.attributes.position as BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, groundHeight(pos.getX(i), pos.getZ(i)));
    g.computeVertexNormals();
    return g;
  }, []);
  const material = useMemo(
    () =>
      worldMaterial(
        AIR,
        /* glsl */ `
        ${triplanarGLSL}
        uniform float uFlash, uTime, uHasMaps;
        uniform sampler2D uBasalt;
        void main() {
          vec3 n = normalize(vNormalW);
          float rock = fbm(vWorld * 0.03);
          vec3 col = mix(vec3(0.05, 0.05, 0.06), vec3(0.16, 0.15, 0.15), rock);
          // The grain of the basalt scans.
          if (uHasMaps > 0.5) col *= triplanarDetail(uBasalt, vWorld, n, 1.0 / 9.0);
          col *= 0.35 + max(dot(n, uSun), 0.0) * 0.9 + uFlash * 1.6;
          // Seams where the land is still being joined, glowing faintly.
          float seam = 1.0 - smoothstep(0.0, 0.025, abs(fbm(vWorld * 0.006) - 0.5));
          col += vec3(0.45, 0.85, 0.95) * seam * (0.12 + 0.08 * sin(uTime * 1.4 + vWorld.z * 0.02));
          gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
        }`,
        { uFlash: flash, uTime: { value: 0 }, uBasalt: { value: basalt ?? BLANK }, uHasMaps: { value: basalt ? 1 : 0 } },
      ),
    [basalt],
  );
  useDispose(geometry, material);
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });
  return <mesh geometry={geometry} material={material} />;
}

/** Rock rising from the plain toward the clouds, turning as it goes. */
function Fragments({ count }: { count: number }) {
  const mesh = useRef<InstancedMesh>(null);
  const built = useMemo(() => {
    const random = seeded(53);
    const geometry = new DodecahedronGeometry(1, 0);
    const rocks = [];
    for (let tries = 0; rocks.length < count && tries < count * 10; tries++) {
      const x = (random() - 0.5) * 1600;
      const z = -300 + random() * 2600;
      if (Math.abs(x) < 50) continue;
      rocks.push({ x, z, size: 2 + Math.pow(random(), 3) * 18, speed: 1.5 + random() * 4, phase: random(), spin: new Vector3(random(), random(), random()).normalize() });
    }
    return { geometry, rocks };
  }, [count]);
  const material = useMemo(
    () =>
      worldMaterial(
        AIR,
        /* glsl */ `
        uniform float uFlash;
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 col = vec3(0.1, 0.1, 0.11) * (0.4 + max(dot(n, uSun), 0.0) + uFlash * 2.0);
          // The undersides still glow where they tore loose.
          col += vec3(0.4, 0.8, 0.95) * smoothstep(-0.4, -0.9, n.y) * 0.5;
          gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
        }`,
        { uFlash: flash },
      ),
    [],
  );
  useDispose(built.geometry, material);
  const m = useMemo(() => new Matrix4(), []);
  const q = useMemo(() => new Quaternion(), []);
  const at = useMemo(() => new Vector3(), []);
  const s = useMemo(() => new Vector3(), []);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    built.rocks.forEach((r, i) => {
      // Each rises 500 m over its life, then starts again from the ground.
      const life = (t * r.speed / 500 + r.phase) % 1;
      const fade = Math.min(1, life * 8) * Math.min(1, (1 - life) * 4);
      at.set(r.x, groundHeight(r.x, r.z) + life * 500, r.z);
      q.setFromAxisAngle(r.spin, t * 0.2 + r.phase * 6);
      m.compose(at, q, s.setScalar(r.size * fade));
      mesh.current?.setMatrixAt(i, m);
    });
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={mesh} args={[built.geometry, material, built.rocks.length]} frustumCulled={false} />;
}

/** The lightning itself: a jagged bolt that strikes the far plain on each flash. */
function Lightning() {
  const bolt = useRef<Mesh>(null);
  const glow = useRef<PointLight>(null);
  const geometry = useMemo(() => {
    const random = seeded(61);
    const points: number[] = [];
    let x = 0;
    for (let i = 0; i <= 24; i++) {
      x += (random() - 0.5) * 40;
      points.push(x, 900 - i * 38, 0);
    }
    const strip = new Float32Array(points.length * 2);
    for (let i = 0; i < points.length / 3; i++) {
      const w = 2.5 * (1 - i / 30);
      strip.set([points[i * 3] - w, points[i * 3 + 1], 0, points[i * 3] + w, points[i * 3 + 1], 0], i * 6);
    }
    const g = new PlaneGeometry(1, 1, 1, 24);
    g.setAttribute("position", new BufferAttribute(strip, 3));
    return g;
  }, []);
  useDispose(geometry);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    flash.value = stormFlash(t);
    if (bolt.current) {
      (bolt.current.material as MeshBasicMaterial).opacity = flash.value > 0.35 ? flash.value : 0;
      // A new spot for each strike.
      const strike = Math.floor(t / 7.3);
      bolt.current.position.set(Math.sin(strike * 12.3) * 900, 0, 1400 + Math.cos(strike * 4.1) * 500);
    }
    if (glow.current) glow.current.intensity = flash.value * 3;
  });
  return (
    <>
      <mesh ref={bolt} geometry={geometry}>
        <meshBasicMaterial color="#dfe9ff" transparent opacity={0} depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </mesh>
      <directionalLight ref={glow} position={[300, 900, 1200]} color="#bcd0ff" intensity={0} />
    </>
  );
}

/** Glass that shows its own frame: faces barely there, edges drawn bright. */
function glassMaterial(tint: string) {
  return new ShaderMaterial({
    uniforms: { ...atmosphereUniforms(AIR), uTint: { value: new Color(tint) }, uFlash: flash, uBuild: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vNormalW;
      void main() {
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      uniform float uFlash, uBuild;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      void main() {
        // Unfinished: the upper part is not built yet.
        if (vWorld.y > uBuild) discard;
        vec3 n = normalize(vNormalW);
        vec3 v = normalize(cameraPosition - vWorld);
        float rim = pow(1.0 - abs(dot(n, v)), 3.0);
        float edge = smoothstep(uBuild - 3.0, uBuild, vWorld.y);
        vec3 col = uTint * (0.12 + rim * 0.9 + uFlash * 0.4) + vec3(0.7, 0.95, 1.0) * edge;
        gl_FragColor = vec4(col, 0.18 + rim * 0.5 + edge * 0.6);
      }`,
    transparent: true,
    depthWrite: false,
  });
}

/** A see-through block with its edges drawn, built up to a height that rises and falls. */
function Unfinished({ size, position, tint, built, rate = 0.15 }: { size: [number, number, number]; position: [number, number, number]; tint: string; built: number; rate?: number }) {
  const geometry = useMemo(() => new BoxGeometry(...size), [size]);
  const edges = useMemo(() => new EdgesGeometry(geometry), [geometry]);
  const material = useMemo(() => glassMaterial(tint), [tint]);
  useDispose(geometry, edges, material);
  const base = position[1] - size[1] / 2;
  useFrame((state) => {
    // Rises to its planned height, holds, then is rebuilt, never quite done.
    const cycle = (state.clock.elapsedTime * rate + position[0] * 0.01) % 1;
    const grow = Math.min(1, cycle * 2.2);
    material.uniforms.uBuild.value = base + size[1] * built * (0.55 + 0.45 * grow);
  });
  return (
    <group position={position}>
      <mesh geometry={geometry} material={material} />
      <lineSegments geometry={edges}>
        <lineBasicMaterial color="#9ce8dd" transparent opacity={0.55} />
      </lineSegments>
    </group>
  );
}

/**
 * Matterline: two glass structures, a portal and a workspace, joined by a
 * bridge of light still being laid. The guided demo shows on the workspace.
 */
function MatterlineStructure({ project }: { project: Project }) {
  const { lit, bind } = useLandmark(project);
  const bridge = useRef<Mesh>(null);
  useFrame((state) => {
    if (bridge.current) bridge.current.scale.x = 0.3 + 0.7 * ((state.clock.elapsedTime * 0.2) % 1);
  });
  const facing = Math.atan2(HOVER[0].x - MATTERLINE.x, HOVER[0].z - MATTERLINE.z);
  return (
    <group position={[MATTERLINE.x, groundHeight(MATTERLINE.x, MATTERLINE.z), MATTERLINE.z]} rotation-y={facing}>
      <Unfinished size={[22, 70, 22]} position={[34, 35, 0]} tint="#5fb6d6" built={0.9} />
      <Unfinished size={[38, 48, 26]} position={[-30, 24, 0]} tint="#7fd0c4" built={0.95} rate={0.11} />
      <mesh ref={bridge} position={[2, 40, 0]}>
        <boxGeometry args={[42, 1.2, 4]} />
        <meshBasicMaterial color="#9ce8dd" transparent opacity={0.8} toneMapped={false} />
      </mesh>
      <group position={[-4, 74, 16]} {...bind}>
        <LandmarkScreen project={project} width={56} lit={lit} />
      </group>
      <pointLight position={[0, 30, 30]} color="#8fd8e6" intensity={3000} distance={160} decay={2} />
      <SignalBeam position={[0, 100, 0]} lit={lit} />
    </group>
  );
}

/**
 * Afterhop: three translucent standing slabs, phone-shaped, with a light
 * hopping from one to the next. The concept page shows on the middle one.
 */
function AfterhopStructure({ project }: { project: Project }) {
  const { lit, bind } = useLandmark(project);
  const hop = useRef<Mesh>(null);
  const slabs: [number, number, number][] = [
    [-34, 30, 6],
    [0, 34, 0],
    [34, 30, 6],
  ];
  useFrame((state) => {
    const t = (state.clock.elapsedTime * 0.5) % 3;
    const from = Math.floor(t);
    const u = t - from;
    const a = slabs[from];
    const b = slabs[(from + 1) % 3];
    hop.current?.position.set(a[0] + (b[0] - a[0]) * u, 62 + Math.sin(u * Math.PI) * 14, a[2] + (b[2] - a[2]) * u + 6);
  });
  const facing = Math.atan2(HOVER[1].x - AFTERHOP.x, HOVER[1].z - AFTERHOP.z);
  return (
    <group position={[AFTERHOP.x, groundHeight(AFTERHOP.x, AFTERHOP.z), AFTERHOP.z]} rotation-y={facing}>
      {slabs.map((p, i) => (
        <Unfinished key={i} size={[20, 60, 3]} position={p} tint={i === 1 ? "#9ce8dd" : "#6fa8c8"} built={1} rate={0.09 + i * 0.03} />
      ))}
      <group position={[0, 82, 4]} {...bind}>
        <LandmarkScreen project={project} width={44} lit={lit} />
      </group>
      <mesh ref={hop}>
        <sphereGeometry args={[2.4, 16, 12]} />
        <meshBasicMaterial color="#e8fbff" toneMapped={false} />
      </mesh>
      <pointLight position={[0, 40, 30]} color="#8fd8e6" intensity={2500} distance={140} decay={2} />
      <SignalBeam position={[0, 110, 0]} lit={lit} />
    </group>
  );
}

/** Keeps the views from each hover point to its structure clear. */
function clearOfViews(x: number, z: number) {
  return [
    [HOVER[0], MATTERLINE],
    [HOVER[1], AFTERHOP],
  ].every(([a, b]) => {
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const t = Math.min(1.2, Math.max(-0.3, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz)));
    return Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t)) > 60;
  });
}

/** The basalt scans as outcrops breaking through the plain around the structures. */
function Outcrops({ ground, columns, detail }: { ground?: Object3D; columns?: Object3D; detail: number }) {
  const placements = useMemo(() => {
    const tint = (random: () => number) => new Color().setHSL(0.6, 0.05, 0.45 + random() * 0.3);
    const near = (model: Object3D, count: number, size: [number, number], seed: number) =>
      HOVER.flatMap((h, i) => scatterAround({ model, count, center: new Vector3(h.x, 0, h.z + 120), inner: 70, outer: 520, size, height: groundHeight, keep: clearOfViews, tint, seed: seed + i, lean: 0.5 }));
    return {
      ground: ground ? near(ground, Math.round(12 * detail) + 5, [1.5, 5], 61) : [],
      columns: columns ? near(columns, Math.round(16 * detail) + 6, [2.5, 8], 67) : [],
    };
  }, [ground, columns, detail]);
  return (
    <>
      {ground && <Scatter model={ground} placements={placements.ground} />}
      {columns && <Scatter model={columns} placements={placements.columns} />}
    </>
  );
}

function ConceptLabSurface({ projects, detail, assets }: { projects: Project[]; detail: number; assets: WorldAssets }) {
  const matterline = projects.find((p) => p.slug === "matterline");
  const afterhop = projects.find((p) => p.slug === "afterhop");
  const { textures, models, environment } = assets;
  const sky = useMemo(() => ({ uFlash: flash, uTime: { value: 0 }, ...skyUniforms(AIR, SKY_IMAGE, textures.sky) }), [textures.sky]);
  return (
    <>
      <SkyDome a={AIR} body={SKY} extra={sky} />
      <WorldAir a={AIR} environment={environment} turn={skyTurn(AIR, SKY_IMAGE)} intensity={0.6} />
      <Plain basalt={textures["basalt-color"]} />
      <Outcrops ground={models["basalt-ground"]} columns={models["basalt-columns"]} detail={detail} />
      <Fragments count={Math.round(260 * detail)} />
      <Lightning />
      {matterline && <MatterlineStructure project={matterline} />}
      {afterhop && <AfterhopStructure project={afterhop} />}
      <hemisphereLight args={["#4a5468", "#0a0a0c", 0.35]} />
      <directionalLight position={SUN.clone().multiplyScalar(1000)} intensity={0.9} color="#e0b090" />
    </>
  );
}

function view(at: Vector3, target: Vector3, lift: number): HoverView {
  const y = groundHeight(target.x, target.z) + lift;
  return {
    position: [at.x, at.y, at.z],
    lookAt: [target.x + (at.x - target.x) * 0.35, y, target.z],
    lookAtCentered: [target.x, y - 6, target.z],
  };
}

export const conceptLab: World = {
  planet: {
    radius: 1000,
    look: {
      seed: 11.7,
      land: 0.7,
      ocean: ["#05070b", "#1a2230"],
      ground: ["#15171c", "#3a3c42"],
      cityLights: 0.5,
      cityColor: "#9ce8dd",
      clouds: 0.75,
      storm: 1,
      atmosphere: "#9fb4d0",
    },
    maps: { day: "planet-day" },
  },
  Surface: ConceptLabSurface,
  exposure: 1.05,
  sun: SUN,
  hoverViews: [view(HOVER[0], MATTERLINE, 46), view(HOVER[1], AFTERHOP, 44)],
  // Down through the storm deck.
  entryPath: [
    [-200, 1000, -2100],
    [-80, 460, -1100],
    [0, 120, -300],
  ],
  exitPath: [
    [0, 60, 680],
    [-40, 300, 1100],
    [-90, 720, 1700],
    [-130, 1150, 2400],
  ],
};
