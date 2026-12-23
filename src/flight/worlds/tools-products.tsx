"use client";

import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import {
  BufferAttribute,
  Color,
  type Group,
  InstancedBufferAttribute,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  type Object3D,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Vector3,
} from "three";
import type { Project } from "@/content/types";
import { useDispose } from "../dispose";
import { seeded } from "../random";
import { noiseGLSL } from "../shaders/noise";
import type { WorldAssets } from "./assets";
import { type Atmosphere, atmosphereGLSL, atmosphereUniforms, BLANK, type SkyImage, SkyDome, skyLookupGLSL, skyTurn, skyUniforms, triplanarGLSL, WorldAir, worldMaterial } from "./atmosphere";
import { type Placement, pieceHeight, pieces, Scatter, scatterAround } from "./models";
import { LandmarkScreen, SignalBeam, useLandmark } from "./Landmark";
import type { World } from "./types";

/**
 * Tools & Products: a winding canyon of layered rock in late, dusty light,
 * crystal growing from its walls and vast machinery working in its cliffs.
 * Each product is a running machine on the canyon floor. Units are meters;
 * the ship faces +z, so screen-left is +x.
 */

const SUN = new Vector3(0.55, 0.16, 1).normalize();
/** The sunset picture warmed toward the canyon's dust. */
const WARM = new Color(1.25, 0.95, 0.7);
/** Its sun, measured from the HDR; the picture turns to put it at SUN. */
const SKY_IMAGE: SkyImage = { world: "tools-products", sun: new Vector3(0.803, 0.071, 0.592), gain: WARM };
/** Colors read from the sky picture (linear light), warmed the same, so the haze meets the sky. */
const AIR: Atmosphere = {
  sun: SUN,
  hazeCool: new Color(0.214, 0.294, 0.383).multiply(WARM),
  hazeWarm: new Color(0.514, 0.44, 0.367).multiply(WARM),
  fogDensity: 0.00055,
  zenith: new Color(0.251, 0.29, 0.367).multiply(WARM),
  upper: new Color(0.261, 0.352, 0.471).multiply(WARM),
  sunset: new Color(0.661, 0.546, 0.402).multiply(WARM),
};

const ENGINE = new Vector3(-70, 0, 230);
const PRESS = new Vector3(78, 0, 640);
const HOVER = [new Vector3(-10, 24, 110), new Vector3(10, 44, 520)];

/** The canyon winds gently; this is its center line. */
const canyonCenter = (z: number) => 24 * Math.sin(z * 0.0016) + 60 * Math.sin(z * 0.00045);

function smooth(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Terraced walls rising from a flat floor, with ledges every so often. */
function canyonHeight(x: number, z: number) {
  const d = Math.abs(x - canyonCenter(z));
  const rise = smooth(120, 460, d + 40 * Math.sin(z * 0.004 + x * 0.002));
  const raw = rise * (360 + 120 * Math.sin(z * 0.0021 + (x > 0 ? 1 : 3)));
  const terrace = Math.floor(raw / 26) * 26;
  return terrace + (raw - terrace) * 0.35;
}

const SKY = /* glsl */ `
  ${skyLookupGLSL}
  void main() {
    vec3 dir = normalize(vWorld - cameraPosition);
    vec3 col = sky(dir);
    // Dust hanging in the light: brightest toward the sun, low over the rim.
    float toSun = max(dot(dir, uSun), 0.0);
    float dust = fbm(vec3(dir.xz / (dir.y + 0.15) * 1.3, 2.0));
    col += vec3(0.85, 0.55, 0.3) * dust * pow(toSun, 3.0) * (1.0 - smoothstep(0.0, 0.4, dir.y)) * 0.35;
    gl_FragColor = vec4(col, 1.0);
  }`;

/** Keeps rocks out of the view from each hover point to its machine. */
function clearOfViews(x: number, z: number) {
  const p = new Vector3(x, 0, z);
  return [
    [HOVER[0], ENGINE],
    [HOVER[1], PRESS],
  ].every(([a, b]) => {
    const ab = new Vector3(b.x - a.x, 0, b.z - a.z);
    const t = Math.min(1.3, Math.max(-0.3, new Vector3(p.x - a.x, 0, p.z - a.z).dot(ab) / ab.lengthSq()));
    return p.distanceTo(new Vector3(a.x + ab.x * t, 0, a.z + ab.z * t)) > 55;
  });
}

function Canyon({ textures }: { textures: WorldAssets["textures"] }) {
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(2600, 7000, 170, 380);
    g.rotateX(-Math.PI / 2);
    g.translate(0, 0, 1700);
    const pos = g.attributes.position as BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, canyonHeight(pos.getX(i), pos.getZ(i)));
    g.computeVertexNormals();
    return g;
  }, []);
  const material = useMemo(
    () =>
      worldMaterial(
        AIR,
        /* glsl */ `
        ${triplanarGLSL}
        uniform sampler2D uRock, uRockNormal, uSand, uSandNormal;
        uniform float uHasMaps;
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 flat_n = n;
          // Real rock on the walls and sand on the flats: their grain and relief.
          vec3 rockGrain = vec3(1.0), sandGrain = vec3(1.0);
          if (uHasMaps > 0.5) {
            float flats = smoothstep(0.75, 0.95, n.y);
            rockGrain = triplanarDetail(uRock, vWorld, n, 1.0 / 14.0);
            sandGrain = triplanarDetail(uSand, vWorld, n, 1.0 / 5.0);
            n = normalize(mix(triplanarNormal(uRockNormal, vWorld, n, 1.0 / 14.0, 1.2), triplanarNormal(uSandNormal, vWorld, n, 1.0 / 5.0, 0.8), flats));
          }
          // Strata: bands of rock in rust, ochre and sand, broken up by noise.
          float y = vWorld.y + fbm(vWorld * 0.012) * 18.0;
          float band = fract(y / 23.0);
          vec3 rock = mix(vec3(0.34, 0.17, 0.09), vec3(0.6, 0.38, 0.22), smoothstep(0.2, 0.8, band));
          rock = mix(rock, vec3(0.72, 0.56, 0.4), step(0.86, band) * 0.6);
          float grain = fbm(vWorld * 0.08);
          rock *= (0.7 + grain * 0.5) * rockGrain;
          // Sand gathers on the floor and the flat ledges.
          float ledge = smoothstep(0.75, 0.95, flat_n.y);
          rock = mix(rock, vec3(0.55, 0.4, 0.27) * (0.8 + grain * 0.3) * sandGrain, ledge);
          float sun = max(dot(n, uSun), 0.0);
          vec3 col = rock * (0.16 + vec3(1.5, 1.15, 0.85) * sun);
          // Light bounced off the far wall fills the shadows warmly.
          col += rock * vec3(0.35, 0.2, 0.12) * (1.0 - sun) * 0.35;
          gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
        }`,
        {
          uRock: { value: textures["rock-color"] ?? BLANK },
          uRockNormal: { value: textures["rock-normal"] ?? BLANK },
          uSand: { value: textures["sand-color"] ?? BLANK },
          uSandNormal: { value: textures["sand-normal"] ?? BLANK },
          uHasMaps: { value: textures["rock-color"] && textures["rock-normal"] && textures["sand-color"] && textures["sand-normal"] ? 1 : 0 },
        },
      ),
    [textures],
  );
  useDispose(geometry, material);
  return <mesh geometry={geometry} material={material} />;
}

/**
 * Real rock: great cliff boulders along the canyon floor and at the feet of
 * its walls, smaller boulders scattered near the ship. Kept out of the views
 * to the machines.
 */
function Rocks({ cliff, boulders, detail }: { cliff?: Object3D; boulders?: Object3D; detail: number }) {
  const tint = (random: () => number) => new Color().setHSL(0.06 + random() * 0.03, 0.25, 0.55 + random() * 0.25);
  const placements = useMemo(() => {
    const along = (seed: number, count: number, model: Object3D, size: [number, number], inner: number, outer: number) =>
      [HOVER[0], HOVER[1], new Vector3(0, 0, 1100)].flatMap((h, i) =>
        scatterAround({ model, count, center: new Vector3(canyonCenter(h.z), 0, h.z + 60), inner, outer, size, height: canyonHeight, keep: clearOfViews, tint, seed: seed + i, lean: 0.25 }),
      );
    return {
      cliff: cliff ? along(31, Math.round(16 * detail) + 6, cliff, [14, 55], 60, 420) : [],
      boulders: boulders ? along(37, Math.round(60 * detail) + 12, boulders, [1.5, 7], 15, 260) : [],
    };
  }, [cliff, boulders, detail]);
  return (
    <>
      {cliff && <Scatter model={cliff} placements={placements.cliff} />}
      {boulders && <Scatter model={boulders} placements={placements.boulders} />}
    </>
  );
}

/** Machinery: the generator model, set on the canyon floor and a ledge, humming beside the products. */
function Generators({ model }: { model: Object3D }) {
  const placements = useMemo<Placement[]>(() => {
    const height = pieceHeight(pieces(model)[0]);
    const at = (x: number, z: number, tall: number, turn: number): Placement => ({ piece: 0, position: new Vector3(x, canyonHeight(x, z), z), turn, scale: tall / height });
    return [at(ENGINE.x - 95, ENGINE.z + 40, 34, 0.9), at(PRESS.x + 100, PRESS.z + 30, 30, -1.2), at(canyonCenter(900) - 40, 900, 40, 0.3)];
  }, [model]);
  return <Scatter model={model} placements={placements} />;
}

/** Crystal growing from the canyon walls: clusters of pale cyan points that glow from inside. */
function Crystals({ count }: { count: number }) {
  const mesh = useRef<InstancedMesh>(null);
  const { geometry, matrices } = useMemo(() => {
    const g = new OctahedronGeometry(1, 0);
    g.scale(0.35, 1.6, 0.35);
    g.translate(0, 1.2, 0);
    const random = seeded(19);
    const list: Matrix4[] = [];
    const seeds: number[] = [];
    const up = new Vector3(0, 1, 0);
    for (let tries = 0; list.length < count && tries < count * 40; tries++) {
      const z = -800 + random() * 4200;
      const side = random() < 0.5 ? -1 : 1;
      const x = canyonCenter(z) + side * (110 + random() * 260);
      const y = canyonHeight(x, z);
      if (y < 4 && random() < 0.8) continue;
      // Keep the views from each hover point to its machine clear.
      if (z > HOVER[0].z - 90 && z < ENGINE.z + 80 && side < 0) continue;
      if (z > HOVER[1].z - 90 && z < PRESS.z + 80 && side > 0) continue;
      const clusterSize = 2 + Math.floor(random() * 5);
      const base = new Vector3(x, y - 2, z);
      for (let k = 0; k < clusterSize && list.length < count; k++) {
        const tilt = new Vector3((random() - 0.5) * 1.4 - side * 0.5, 1, (random() - 0.5) * 1.2).normalize();
        const q = new Quaternion().setFromUnitVectors(up, tilt);
        const s = 3 + Math.pow(random(), 2.5) * 34;
        const p = base.clone().add(new Vector3((random() - 0.5) * s, 0, (random() - 0.5) * s));
        list.push(new Matrix4().compose(p, q, new Vector3(s, s, s)));
        seeds.push(random());
      }
    }
    g.setAttribute("aSeed", new InstancedBufferAttribute(new Float32Array(seeds), 1));
    return { geometry: g, matrices: list };
  }, [count]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { ...atmosphereUniforms(AIR), uTime: { value: 0 } },
        vertexShader: /* glsl */ `
          attribute float aSeed;
          varying vec3 vWorld;
          varying vec3 vNormalW;
          varying float vSeed;
          void main() {
            vSeed = aSeed;
            vNormalW = normalize(mat3(modelMatrix * instanceMatrix) * normal);
            vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
            vWorld = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          ${noiseGLSL}
          ${atmosphereGLSL}
          uniform float uTime;
          varying vec3 vWorld;
          varying vec3 vNormalW;
          varying float vSeed;
          void main() {
            vec3 n = normalize(vNormalW);
            vec3 v = normalize(cameraPosition - vWorld);
            float fresnel = pow(1.0 - abs(dot(n, v)), 2.0);
            float pulse = 0.75 + 0.25 * sin(uTime * (0.6 + vSeed) + vSeed * 30.0);
            vec3 core = mix(vec3(0.35, 0.85, 0.95), vec3(0.65, 0.98, 0.9), vSeed);
            vec3 col = core * (0.25 + fresnel * 1.4) * pulse + vec3(1.0, 0.85, 0.65) * pow(max(dot(reflect(-uSun, n), v), 0.0), 40.0);
            gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
          }`,
      }),
    [],
  );
  useDispose(geometry, material);
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });
  useLayoutEffect(() => {
    if (!mesh.current) return;
    matrices.forEach((m, i) => mesh.current!.setMatrixAt(i, m));
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [matrices]);
  return <instancedMesh ref={mesh} args={[geometry, material, matrices.length]} frustumCulled={false} />;
}

const METAL = { color: "#3b3a38", roughness: 0.45, metalness: 0.85 } as const;
const DARK_METAL = { color: "#1f1f20", roughness: 0.6, metalness: 0.7 } as const;

/** Vast rings turning slowly in the cliffs: the machinery the canyon was cut for. */
function CliffRings() {
  const rings = useMemo(() => {
    const random = seeded(4);
    return Array.from({ length: 6 }, (_, i) => {
      const z = -300 + i * 620 + random() * 200;
      const side = i % 2 ? 1 : -1;
      const x = canyonCenter(z) + side * (230 + random() * 60);
      return { position: new Vector3(x, 120 + random() * 120, z), radius: 60 + random() * 70, speed: (0.04 + random() * 0.05) * side, facing: side > 0 ? -Math.PI / 2 : Math.PI / 2 };
    });
  }, []);
  const groups = useRef<(Group | null)[]>([]);
  useFrame((state) => rings.forEach((r, i) => groups.current[i]?.rotation.set(0, 0, state.clock.elapsedTime * r.speed)));
  return (
    <>
      {rings.map((r, i) => (
        <group key={i} position={r.position} rotation-y={r.facing}>
          <group ref={(g) => void (groups.current[i] = g)}>
            <mesh>
              <torusGeometry args={[r.radius, r.radius * 0.07, 12, 72]} />
              <meshStandardMaterial {...METAL} />
            </mesh>
            {Array.from({ length: 8 }, (_, k) => (
              <mesh key={k} rotation-z={(k / 8) * Math.PI * 2} position={[0, 0, 0]}>
                <boxGeometry args={[r.radius * 2, r.radius * 0.05, r.radius * 0.05]} />
                <meshStandardMaterial {...DARK_METAL} />
              </mesh>
            ))}
          </group>
          <mesh>
            <torusGeometry args={[r.radius * 0.82, r.radius * 0.012, 6, 72]} />
            <meshBasicMaterial color="#ffb070" toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** Cables strung across the canyon, cars running along them. */
function Cableway() {
  const lines = useMemo(
    () =>
      [-150, 520, 1300].map((z, i) => {
        const c = canyonCenter(z);
        return { z, y: 170 + i * 30, from: c - 330, to: c + 330, speed: 0.03 + i * 0.012 };
      }),
    [],
  );
  const cars = useRef<(Mesh | null)[]>([]);
  useFrame((state) =>
    lines.forEach((l, i) => {
      const t = (Math.sin(state.clock.elapsedTime * l.speed + i * 2) + 1) / 2;
      cars.current[i]?.position.set(l.from + (l.to - l.from) * t, l.y - 6, l.z);
    }),
  );
  return (
    <>
      {lines.map((l, i) => (
        <group key={i}>
          <mesh position={[(l.from + l.to) / 2, l.y, l.z]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.5, 0.5, l.to - l.from, 6]} />
            <meshStandardMaterial {...DARK_METAL} />
          </mesh>
          <mesh ref={(m) => void (cars.current[i] = m)}>
            <boxGeometry args={[10, 7, 6]} />
            <meshStandardMaterial {...METAL} emissive="#ffb070" emissiveIntensity={0.25} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** A machine on the canyon floor turned to face its hover point. */
function facing(machine: Vector3, hover: Vector3) {
  return Math.atan2(hover.x - machine.x, hover.z - machine.z);
}

/** DV Labs: a studio engine, three rings turning around a bright core, its site on a screen before it. */
function StudioEngine({ project }: { project: Project }) {
  const { lit, bind } = useLandmark(project);
  const rings = useRef<(Group | null)[]>([]);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    rings.current[0]?.rotation.set(t * 0.35, 0, 0);
    rings.current[1]?.rotation.set(0, t * 0.5, 0.4);
    rings.current[2]?.rotation.set(t * 0.22, 0, t * 0.3);
  });
  return (
    <group position={ENGINE} rotation-y={facing(ENGINE, HOVER[0])}>
      <group position={[0, 70, -45]}>
        <mesh>
          <sphereGeometry args={[11, 32, 24]} />
          <meshBasicMaterial color="#bff6ee" toneMapped={false} />
        </mesh>
        <pointLight color="#9ce8dd" intensity={9000} distance={260} decay={2} />
        {[38, 31, 24].map((r, i) => (
          <group key={r} ref={(g) => void (rings.current[i] = g)}>
            <mesh>
              <torusGeometry args={[r, 1.6, 12, 64]} />
              <meshStandardMaterial {...METAL} />
            </mesh>
          </group>
        ))}
      </group>
      {/* The frame that holds it. */}
      {[-48, 48].map((x) => (
        <mesh key={x} position={[x, 55, -45]}>
          <boxGeometry args={[6, 110, 10]} />
          <meshStandardMaterial {...DARK_METAL} />
        </mesh>
      ))}
      <mesh position={[0, 112, -45]}>
        <boxGeometry args={[104, 6, 10]} />
        <meshStandardMaterial {...DARK_METAL} />
      </mesh>
      <mesh position={[0, 3, -45]}>
        <boxGeometry args={[120, 6, 40]} />
        <meshStandardMaterial {...DARK_METAL} />
      </mesh>
      {/* The screen on its gantry. */}
      <group position={[0, 30, 0]} {...bind}>
        <LandmarkScreen project={project} width={64} lit={lit} />
        <mesh position={[0, 0, -0.6]}>
          <boxGeometry args={[67, 42.5, 1]} />
          <meshStandardMaterial {...DARK_METAL} />
        </mesh>
      </group>
      {[-30, 30].map((x) => (
        <mesh key={x} position={[x, 5, -1]}>
          <boxGeometry args={[2, 10, 2]} />
          <meshStandardMaterial {...DARK_METAL} />
        </mesh>
      ))}
      <SignalBeam position={[0, 115, -45]} lit={lit} />
    </group>
  );
}

/** Praxis: a publishing press, its rollers turning and finished pages riding out onto a stack. */
function PublishingPress({ project, pages }: { project: Project; pages: number }) {
  const { lit, bind } = useLandmark(project);
  const rollers = useRef<(Mesh | null)[]>([]);
  const sheets = useRef<InstancedMesh>(null);
  const matrix = useMemo(() => new Matrix4(), []);
  const flat = useMemo(() => new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2), []);
  const one = useMemo(() => new Vector3(1, 1, 1), []);
  const at = useMemo(() => new Vector3(), []);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    rollers.current.forEach((r, i) => r && (r.rotation.x = t * (i % 2 ? -1.2 : 1.2)));
    if (!sheets.current) return;
    // Pages leave the rollers and ride the belt across to the stack.
    for (let i = 0; i < pages; i++) {
      const u = (t * 0.12 + i / pages) % 1;
      at.set(-34 + u * 96, 25.5, -22);
      matrix.compose(at, flat, one);
      sheets.current.setMatrixAt(i, matrix);
    }
    sheets.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={PRESS} rotation-y={facing(PRESS, HOVER[1])}>
      {/* Rollers in their housing. */}
      {[0, 1].map((i) => (
        <mesh key={i} ref={(m) => void (rollers.current[i] = m)} position={[0, 30 + i * 18, -42]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[8.5, 8.5, 70, 32]} />
          <meshStandardMaterial {...METAL} />
        </mesh>
      ))}
      {[-40, 40].map((x) => (
        <mesh key={x} position={[x, 30, -42]}>
          <boxGeometry args={[8, 60, 30]} />
          <meshStandardMaterial {...DARK_METAL} />
        </mesh>
      ))}
      {/* The belt, the pages riding it, and the stack they land on. */}
      <mesh position={[14, 23, -22]}>
        <boxGeometry args={[104, 1.5, 32]} />
        <meshStandardMaterial {...DARK_METAL} />
      </mesh>
      <instancedMesh ref={sheets} args={[undefined, undefined, pages]} frustumCulled={false}>
        <planeGeometry args={[21, 28]} />
        <meshStandardMaterial color="#f3e9d8" emissive="#f3e9d8" emissiveIntensity={0.35} roughness={0.9} side={2} />
      </instancedMesh>
      <mesh position={[76, 12, -22]}>
        <boxGeometry args={[24, 22, 30]} />
        <meshStandardMaterial color="#e9dcc4" emissive="#ffcf99" emissiveIntensity={0.15} roughness={0.95} />
      </mesh>
      {/* The screen, raised behind the press so the rollers and pages stay in view. */}
      <group position={[0, 96, -66]} {...bind}>
        <LandmarkScreen project={project} width={60} lit={lit} />
        <mesh position={[0, 0, -0.6]}>
          <boxGeometry args={[63, 40, 1]} />
          <meshStandardMaterial {...DARK_METAL} />
        </mesh>
      </group>
      <pointLight position={[10, 45, 10]} color="#ffc48a" intensity={4000} distance={180} decay={2} />
      {[-28, 28].map((x) => (
        <mesh key={x} position={[x, 38, -67]}>
          <boxGeometry args={[3, 76, 3]} />
          <meshStandardMaterial {...DARK_METAL} />
        </mesh>
      ))}
      <SignalBeam position={[0, 118, -66]} lit={lit} />
    </group>
  );
}

function ToolsProductsSurface({ projects, detail, assets }: { projects: Project[]; detail: number; assets: WorldAssets }) {
  const { textures, models, environment } = assets;
  const sky = useMemo(() => skyUniforms(AIR, SKY_IMAGE, textures.sky), [textures.sky]);
  return (
    <>
      <SkyDome a={AIR} body={SKY} extra={sky} />
      <WorldAir a={AIR} environment={environment} turn={skyTurn(AIR, SKY_IMAGE)} intensity={0.9} />
      <Canyon textures={textures} />
      <Rocks cliff={models.cliff} boulders={models.boulders} detail={detail} />
      {models.generator && <Generators model={models.generator} />}
      <Crystals count={Math.round(700 * detail)} />
      <CliffRings />
      <Cableway />
      {projects[0] && <StudioEngine project={projects[0]} />}
      {projects[1] && <PublishingPress project={projects[1]} pages={Math.round(14 * detail) + 4} />}
      <hemisphereLight args={["#9a8a7a", "#2a1a10", 0.35]} />
      <directionalLight position={SUN.clone().multiplyScalar(1000)} intensity={2.2} color="#ffc490" />
    </>
  );
}

const view = (hover: Vector3, target: Vector3, y: number) => ({
  position: [hover.x, hover.y, hover.z] as [number, number, number],
  lookAt: [target.x + (hover.x - target.x) * 0.35, y, target.z] as [number, number, number],
  lookAtCentered: [target.x, y - 6, target.z] as [number, number, number],
});

export const toolsProducts: World = {
  planet: {
    radius: 1250,
    look: {
      seed: 8.2,
      land: 0.86,
      ocean: ["#1a120c", "#3b2a1c"],
      ground: ["#5a3420", "#b98552"],
      cityLights: 0.7,
      cityColor: "#8fe9f0",
      // A little dust: more would haze over the real map.
      clouds: 0.06,
      atmosphere: "#f0b27a",
    },
    maps: { day: "planet-day" },
  },
  Surface: ToolsProductsSurface,
  exposure: 1.0,
  sun: SUN,
  hoverViews: [view(HOVER[0], ENGINE, 14), view(HOVER[1], PRESS, 18)],
  // Down through the dust into the canyon from behind, then along the floor.
  entryPath: [
    [-160, 1050, -2300],
    [-60, 480, -1200],
    [0, 110, -250],
  ],
  // On up the canyon and out over its rim.
  exitPath: [
    [0, 70, 620],
    [30, 300, 1050],
    [70, 720, 1650],
    [110, 1150, 2350],
  ],
};
