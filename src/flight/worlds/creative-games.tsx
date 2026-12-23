"use client";

import { useTexture } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  type InstancedMesh,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from "three";
import type { Project } from "@/content/types";
import { useDispose } from "../dispose";
import { seeded } from "../random";
import { noiseGLSL } from "../shaders/noise";
import type { WorldAssets } from "./assets";
import { type Atmosphere, atmosphereGLSL, atmosphereUniforms, BLANK, type SkyImage, SkyDome, skyLookupGLSL, skyTurn, skyUniforms, triplanarGLSL, WorldAir, worldMaterial } from "./atmosphere";
import { Scatter, scatterAround } from "./models";
import { SignalBeam, useLandmark } from "./Landmark";
import type { World } from "./types";

/**
 * Creative & Games: a wild world at first light. Giant plants glow from
 * within, rock islands float overhead, and pollen drifts upward. Each game is
 * a portal showing its own art. Units are meters; the ship faces +z, so
 * screen-left is +x.
 */

const SUN = new Vector3(-0.7, 0.1, 1).normalize();
/** The dawn picture, dimmed and turned toward teal: first light on a wild world. */
const DAWN = new Color(0.42, 0.62, 0.62);
/** Its sun, measured from the HDR; the picture turns to put it at SUN. */
const SKY_IMAGE: SkyImage = { world: "creative-games", sun: new Vector3(0.876, 0.064, 0.478), gain: DAWN };
/** Colors read from the sky picture (linear light), shifted the same, so the haze meets the sky. */
const AIR: Atmosphere = {
  sun: SUN,
  hazeCool: new Color(0.078, 0.115, 0.163).multiply(DAWN),
  hazeWarm: new Color(0.285, 0.252, 0.293).multiply(DAWN),
  fogDensity: 0.0005,
  zenith: new Color(0.288, 0.334, 0.42).multiply(DAWN),
  upper: new Color(0.291, 0.325, 0.381).multiply(DAWN),
  sunset: new Color(0.294, 0.266, 0.313).multiply(DAWN),
};

const PORTAL = new Vector3(-80, 105, 260);
const HOVER = new Vector3(-4, 84, 110);

/** Rolling ground, lower toward the middle where the ship flies. */
function groundHeight(x: number, z: number) {
  const hills = Math.sin(x * 0.004 + 1.3) * Math.sin(z * 0.003) * 40 + Math.sin(x * 0.011 + z * 0.007) * 12;
  return Math.max(0, hills + 30 + Math.min(Math.abs(x) * 0.08, 60));
}

const SKY = /* glsl */ `
  ${skyLookupGLSL}
  void main() {
    vec3 dir = normalize(vWorld - cameraPosition);
    vec3 col = sky(dir);
    // The last stars.
    col += vec3(0.6, 0.8, 0.8) * step(0.997, hash13(floor(dir * 650.0))) * smoothstep(0.3, 0.9, dir.y) * 0.5;
    gl_FragColor = vec4(col, 1.0);
  }`;

function Ground({ textures }: { textures: WorldAssets["textures"] }) {
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(5000, 7000, 150, 210);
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
        uniform float uTime, uHasMaps;
        uniform sampler2D uTerrain, uTerrainNormal, uMoss, uMossNormal;
        void main() {
          vec3 n = normalize(vNormalW);
          float moss = fbm(vWorld * 0.02);
          vec3 col = mix(vec3(0.02, 0.06, 0.05), vec3(0.06, 0.14, 0.08), moss);
          // Real moss on the flats, rock where the ground steepens.
          if (uHasMaps > 0.5) {
            float steep = 1.0 - smoothstep(0.8, 0.95, n.y);
            col *= mix(triplanarDetail(uMoss, vWorld, n, 1.0 / 7.0), triplanarDetail(uTerrain, vWorld, n, 1.0 / 10.0), steep);
            n = normalize(mix(triplanarNormal(uMossNormal, vWorld, n, 1.0 / 7.0, 0.9), triplanarNormal(uTerrainNormal, vWorld, n, 1.0 / 10.0, 1.1), steep));
          }
          col *= 0.4 + max(dot(n, uSun), 0.0) * vec3(1.4, 1.1, 0.8);
          // Glowing mats of spores spread across the floor, pulsing slowly.
          float spores = smoothstep(0.62, 0.8, fbm(vWorld * 0.008 + 3.0));
          float pulse = 0.7 + 0.3 * sin(uTime * 0.8 + fbm(vWorld * 0.01) * 12.0);
          col += vec3(0.15, 0.85, 0.7) * spores * pulse * 0.35;
          gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
        }`,
        {
          uTime: { value: 0 },
          uTerrain: { value: textures["terrain-color"] ?? BLANK },
          uTerrainNormal: { value: textures["terrain-normal"] ?? BLANK },
          uMoss: { value: textures["moss-color"] ?? BLANK },
          uMossNormal: { value: textures["moss-normal"] ?? BLANK },
          uHasMaps: { value: textures["terrain-color"] && textures["terrain-normal"] && textures["moss-color"] && textures["moss-normal"] ? 1 : 0 },
        },
      ),
    [textures],
  );
  useDispose(geometry, material);
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });
  return <mesh geometry={geometry} material={material} />;
}

/** A shared look for glowing things: they light from inside, brightest at their edges, and pulse. */
function glowMaterial(base: string, glow: string) {
  return new ShaderMaterial({
    uniforms: { ...atmosphereUniforms(AIR), uTime: { value: 0 }, uBase: { value: new Color(base) }, uGlow: { value: new Color(glow) } },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vSeed;
      varying float vHeight;
      void main() {
        vSeed = aSeed;
        vHeight = position.y;
        vNormalW = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${noiseGLSL}
      ${atmosphereGLSL}
      uniform float uTime;
      uniform vec3 uBase, uGlow;
      varying vec3 vWorld;
      varying vec3 vNormalW;
      varying float vSeed;
      varying float vHeight;
      void main() {
        vec3 n = normalize(vNormalW);
        vec3 v = normalize(cameraPosition - vWorld);
        float rim = pow(1.0 - abs(dot(n, v)), 2.5);
        float pulse = 0.65 + 0.35 * sin(uTime * (0.5 + vSeed) + vSeed * 40.0);
        vec3 tint = mix(uGlow, uGlow.zyx, step(0.7, vSeed) * 0.6);
        vec3 col = uBase * (0.3 + max(dot(n, uSun), 0.0)) + tint * (0.25 + rim * 1.3) * pulse;
        gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
      }`,
  });
}

/** Giant plants: tall stalks, each topped with a glowing bulb and a ring of fronds. */
function GiantPlants({ count }: { count: number }) {
  const stalks = useRef<InstancedMesh>(null);
  const bulbs = useRef<InstancedMesh>(null);
  const fronds = useRef<InstancedMesh>(null);
  const built = useMemo(() => {
    const random = seeded(23);
    const stalk = new CylinderGeometry(0.5, 1, 1, 7, 1);
    stalk.translate(0, 0.5, 0);
    const bulb = new SphereGeometry(1, 16, 12);
    const frond = new ConeGeometry(1, 1, 5, 1, true);
    frond.translate(0, -0.5, 0);
    const m = { stalks: [] as Matrix4[], bulbs: [] as Matrix4[], fronds: [] as Matrix4[] };
    const seeds: number[] = [];
    const up = new Vector3(0, 1, 0);
    for (let tries = 0; m.stalks.length < count && tries < count * 20; tries++) {
      const x = (random() - 0.5) * 2400;
      const z = -600 + random() * 4200;
      // Keep the ship's path and the view to the portal open.
      if (Math.abs(x) < 45 && z < 2200) continue;
      if (Math.abs(x - PORTAL.x) < 70 && z > HOVER.z - 40 && z < PORTAL.z + 40) continue;
      if (Math.hypot(x - HOVER.x, z - HOVER.z) < 110) continue;
      const height = 30 + Math.pow(random(), 1.6) * 150;
      const width = height * (0.025 + random() * 0.02);
      const lean = new Vector3((random() - 0.5) * 0.35, 1, (random() - 0.5) * 0.35).normalize();
      const q = new Quaternion().setFromUnitVectors(up, lean);
      const base = new Vector3(x, groundHeight(x, z) - 2, z);
      const top = base.clone().addScaledVector(lean, height);
      m.stalks.push(new Matrix4().compose(base, q, new Vector3(width, height, width)));
      const r = width * (2.2 + random() * 2);
      m.bulbs.push(new Matrix4().compose(top, q, new Vector3(r, r * 1.3, r)));
      m.fronds.push(new Matrix4().compose(top.clone().addScaledVector(lean, -r * 0.4), q, new Vector3(r * 3.2, r * 2.2, r * 3.2)));
      seeds.push(random());
    }
    const seedAttr = () => new InstancedBufferAttribute(new Float32Array(seeds), 1);
    stalk.setAttribute("aSeed", seedAttr());
    bulb.setAttribute("aSeed", seedAttr());
    frond.setAttribute("aSeed", seedAttr());
    return { stalk, bulb, frond, m };
  }, [count]);
  const materials = useMemo(
    () => ({
      stalk: glowMaterial("#0d2a22", "#1f6a52"),
      bulb: glowMaterial("#2a5a4a", "#7ff0c8"),
      frond: Object.assign(glowMaterial("#0f3a2a", "#3fb48a"), { side: DoubleSide }),
    }),
    [],
  );
  useDispose(built.stalk, built.bulb, built.frond, materials.stalk, materials.bulb, materials.frond);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    materials.stalk.uniforms.uTime.value = t;
    materials.bulb.uniforms.uTime.value = t;
    materials.frond.uniforms.uTime.value = t;
  });
  useLayoutEffect(() => {
    const set = (mesh: InstancedMesh | null, list: Matrix4[]) => {
      if (!mesh) return;
      list.forEach((mat, i) => mesh.setMatrixAt(i, mat));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    };
    set(stalks.current, built.m.stalks);
    set(bulbs.current, built.m.bulbs);
    set(fronds.current, built.m.fronds);
  }, [built]);
  const n = built.m.stalks.length;
  return (
    <>
      <instancedMesh ref={stalks} args={[built.stalk, materials.stalk, n]} frustumCulled={false} />
      <instancedMesh ref={bulbs} args={[built.bulb, materials.bulb, n]} frustumCulled={false} />
      <instancedMesh ref={fronds} args={[built.frond, materials.frond, n]} frustumCulled={false} />
    </>
  );
}

/** Rock islands floating overhead, rising and falling slowly. */
function FloatingIslands({ count }: { count: number }) {
  const rocks = useRef<InstancedMesh>(null);
  const tops = useRef<InstancedMesh>(null);
  const built = useMemo(() => {
    const random = seeded(31);
    const rock = new ConeGeometry(1, 1.4, 9, 3);
    rock.rotateX(Math.PI);
    rock.translate(0, -0.7, 0);
    const pos = rock.attributes.position as BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const j = 1 + (Math.sin(i * 12.9898) * 0.5) * 0.25 * (y < -0.05 ? 1 : 0);
      pos.setXYZ(i, pos.getX(i) * j, y, pos.getZ(i) * j);
    }
    rock.computeVertexNormals();
    const top = new CylinderGeometry(1, 0.96, 0.12, 9);
    const seeds: number[] = [];
    const islands = Array.from({ length: count }, (_, i) => {
      const x = (random() - 0.5) * 1800 + (i === 0 ? 0 : 0);
      const z = -200 + random() * 3600;
      const size = 14 + Math.pow(random(), 2) * 60;
      seeds.push(random());
      return { at: new Vector3(Math.abs(x) < 80 ? x + Math.sign(x || 1) * 120 : x, 160 + random() * 260, z), size, phase: random() * 6, spin: (random() - 0.5) * 0.04 };
    });
    // The portal's own island.
    islands.unshift({ at: new Vector3(PORTAL.x, PORTAL.y - 52, PORTAL.z), size: 62, phase: 0, spin: 0 });
    seeds.unshift(0.5);
    rock.setAttribute("aSeed", new InstancedBufferAttribute(new Float32Array(seeds), 1));
    top.setAttribute("aSeed", new InstancedBufferAttribute(new Float32Array(seeds), 1));
    return { rock, top, islands };
  }, [count]);
  const materials = useMemo(() => ({ rock: glowMaterial("#2a2622", "#1b3a33"), top: glowMaterial("#0f3324", "#2a8a64") }), []);
  useDispose(built.rock, built.top, materials.rock, materials.top);
  const matrix = useMemo(() => new Matrix4(), []);
  const q = useMemo(() => new Quaternion(), []);
  const at = useMemo(() => new Vector3(), []);
  const scale = useMemo(() => new Vector3(), []);
  const axis = useMemo(() => new Vector3(0, 1, 0), []);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    materials.rock.uniforms.uTime.value = t;
    materials.top.uniforms.uTime.value = t;
    built.islands.forEach((island, i) => {
      // The portal's island holds still; the rest drift.
      at.copy(island.at).setY(island.at.y + (i === 0 ? 0 : Math.sin(t * 0.25 + island.phase) * 6));
      q.setFromAxisAngle(axis, island.phase + t * island.spin);
      matrix.compose(at, q, scale.set(island.size, island.size, island.size));
      rocks.current?.setMatrixAt(i, matrix);
      tops.current?.setMatrixAt(i, matrix);
    });
    if (rocks.current) rocks.current.instanceMatrix.needsUpdate = true;
    if (tops.current) tops.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <instancedMesh ref={rocks} args={[built.rock, materials.rock, built.islands.length]} frustumCulled={false} />
      <instancedMesh ref={tops} args={[built.top, materials.top, built.islands.length]} frustumCulled={false} />
    </>
  );
}

/** Pollen rising through the air, catching the light. */
function Pollen({ count }: { count: number }) {
  const pixelRatio = useThree((s) => s.viewport.dpr);
  const geometry = useMemo(() => {
    const random = seeded(41);
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) p.set([(random() - 0.5) * 1400, random() * 400, -200 + random() * 1600], i * 3);
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(p, 3));
    return g;
  }, [count]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uPixelRatio: { value: pixelRatio } },
        vertexShader: /* glsl */ `
          uniform float uTime, uPixelRatio;
          varying float vFade;
          void main() {
            vec3 p = position;
            p.y = mod(p.y + uTime * 3.0, 400.0);
            p.x += sin(uTime * 0.3 + position.z * 0.05) * 6.0;
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            vFade = smoothstep(0.0, 40.0, p.y) * (1.0 - smoothstep(340.0, 400.0, p.y)) * exp(-pow(-mv.z * 0.0018, 2.0));
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp(260.0 / -mv.z, 1.0, 4.0) * uPixelRatio;
          }`,
        fragmentShader: /* glsl */ `
          varying float vFade;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(vec3(1.0, 0.85, 0.5) * smoothstep(1.0, 0.0, d) * vFade, 1.0);
          }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    [pixelRatio],
  );
  useDispose(geometry, material);
  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
  });
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

/**
 * Rookwild: a stone ring on the largest floating island, the game's own art
 * showing inside it like a view into another world.
 */
function GamePortal({ project }: { project: Project }) {
  const { lit, bind } = useLandmark(project);
  const texture = useTexture(project.artifact.src);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const aspect = project.artifact.width / project.artifact.height;
  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uMap: { value: texture }, uTime: { value: 0 }, uLit: { value: 0 }, uAspect: { value: aspect } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          ${noiseGLSL}
          uniform sampler2D uMap;
          uniform float uTime, uLit, uAspect;
          varying vec2 vUv;
          void main() {
            vec2 p = vUv - 0.5;
            float r = length(p) * 2.0;
            if (r > 1.0) discard;
            // The art fills the disc, as if seen through the ring.
            vec2 uv = vec2(0.5 + p.x / uAspect * 1.15, 0.5 + p.y * 1.15 * 0.98);
            vec3 art = texture2D(uMap, uv).rgb;
            float swirl = fbm(vec3(atan(p.y, p.x) * 2.0, r * 3.0 - uTime * 0.4, uTime * 0.1));
            vec3 edge = vec3(0.45, 1.0, 0.85) * smoothstep(0.82, 1.0, r) * (0.6 + swirl);
            gl_FragColor = vec4(art * (1.1 + uLit * 0.4) + edge, 1.0);
          }`,
        toneMapped: false,
      }),
    [texture, aspect],
  );
  useDispose(material);
  useFrame((state, delta) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uLit.value += ((lit ? 1 : 0) - material.uniforms.uLit.value) * Math.min(1, delta * 6);
  });
  const facing = Math.atan2(HOVER.x - PORTAL.x, HOVER.z - PORTAL.z);
  return (
    <group position={PORTAL} rotation-y={facing}>
      <mesh material={material} {...bind}>
        <circleGeometry args={[40, 64]} />
      </mesh>
      <mesh>
        <torusGeometry args={[43, 5, 14, 64]} />
        <meshStandardMaterial color="#5f574c" roughness={0.95} />
      </mesh>
      {/* Standing stones that hold the ring. */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 40, -38, 0]} rotation-z={side * -0.2}>
          <boxGeometry args={[12, 30, 10]} />
          <meshStandardMaterial color="#4d463d" roughness={0.95} />
        </mesh>
      ))}
      <pointLight position={[0, 0, 30]} color="#7ff0c8" intensity={6000} distance={220} decay={2} />
      <SignalBeam position={[0, 50, 0]} lit={lit} />
    </group>
  );
}

/** Keeps the view from the hover point to the portal clear. */
function clearOfView(x: number, z: number) {
  const ab = new Vector3(PORTAL.x - HOVER.x, 0, PORTAL.z - HOVER.z);
  const t = Math.min(1.1, Math.max(-0.2, ((x - HOVER.x) * ab.x + (z - HOVER.z) * ab.z) / ab.lengthSq()));
  return Math.hypot(x - (HOVER.x + ab.x * t), z - (HOVER.z + ab.z * t)) > 45;
}

/**
 * Real plants and stone under the ship: giant ferns and mossy rocks close by,
 * glowing mushrooms the size of trees around the portal and out into the haze.
 */
function Undergrowth({ models, detail }: { models: WorldAssets["models"]; detail: number }) {
  const { ferns, "mossy-rocks": rocks, mushrooms } = models;
  const placements = useMemo(() => {
    const green = (random: () => number) => new Color().setHSL(0.36 + random() * 0.12, 0.35, 0.45 + random() * 0.3);
    const stone = (random: () => number) => new Color().setHSL(0.3 + random() * 0.15, 0.12, 0.5 + random() * 0.3);
    const glow = (random: () => number) => new Color().setHSL(0.45 + random() * 0.2, 0.5, 0.6 + random() * 0.25);
    const around = { center: new Vector3(HOVER.x - 20, 0, HOVER.z + 80), height: groundHeight, keep: clearOfView };
    return {
      ferns: ferns ? scatterAround({ ...around, model: ferns, count: Math.round(140 * detail) + 30, outer: 380, size: [4, 14], tint: green, seed: 41, lean: 0.3 }) : [],
      rocks: rocks ? scatterAround({ ...around, model: rocks, count: Math.round(50 * detail) + 12, outer: 420, size: [3, 16], tint: stone, seed: 43, lean: 0.4 }) : [],
      mushrooms: mushrooms ? scatterAround({ ...around, model: mushrooms, count: Math.round(26 * detail) + 8, inner: 70, outer: 900, size: [18, 60], tint: glow, seed: 47, lean: 0.25 }) : [],
    };
  }, [ferns, rocks, mushrooms, detail]);
  return (
    <>
      {ferns && <Scatter model={ferns} placements={placements.ferns} />}
      {rocks && <Scatter model={rocks} placements={placements.rocks} />}
      {mushrooms && <Scatter model={mushrooms} placements={placements.mushrooms} />}
    </>
  );
}

function CreativeGamesSurface({ projects, detail, assets }: { projects: Project[]; detail: number; assets: WorldAssets }) {
  const { textures, models, environment } = assets;
  const sky = useMemo(() => skyUniforms(AIR, SKY_IMAGE, textures.sky), [textures.sky]);
  return (
    <>
      <SkyDome a={AIR} body={SKY} extra={sky} />
      <WorldAir a={AIR} environment={environment} turn={skyTurn(AIR, SKY_IMAGE)} intensity={0.9} />
      <Ground textures={textures} />
      <Undergrowth models={models} detail={detail} />
      <GiantPlants count={Math.round(320 * detail)} />
      <FloatingIslands count={Math.round(36 * detail)} />
      <Pollen count={Math.round(1500 * detail)} />
      {projects[0] && <GamePortal project={projects[0]} />}
      <hemisphereLight args={["#4f8a80", "#0a1410", 0.4]} />
      <directionalLight position={SUN.clone().multiplyScalar(1000)} intensity={1.6} color="#ffb47a" />
    </>
  );
}

export const creativeGames: World = {
  planet: {
    radius: 1100,
    look: {
      seed: 5.4,
      land: 0.62,
      ocean: ["#04161a", "#0f4a46"],
      ground: ["#0f3a26", "#3f7a48"],
      cityLights: 1,
      cityColor: "#7ff0c8",
      clouds: 0.5,
      atmosphere: "#8ff2d0",
      mapTint: ["#3fb89a", 0.55],
    },
    maps: { day: "planet-day" },
  },
  Surface: CreativeGamesSurface,
  exposure: 1.05,
  sun: SUN,
  hoverViews: [
    {
      position: [HOVER.x, HOVER.y, HOVER.z],
      lookAt: [PORTAL.x + (HOVER.x - PORTAL.x) * 0.4, PORTAL.y - 52, PORTAL.z],
      lookAtCentered: [PORTAL.x, PORTAL.y - 56, PORTAL.z],
    },
  ],
  // Down past the floating islands toward the portal.
  entryPath: [
    [260, 1000, -2000],
    [120, 470, -1000],
    [30, 170, -320],
  ],
  // Up past the portal island and away.
  exitPath: [
    [10, 120, 330],
    [-30, 330, 820],
    [-70, 730, 1420],
    [-110, 1150, 2100],
  ],
};
