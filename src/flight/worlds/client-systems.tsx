"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  type Group,
  InstancedBufferAttribute,
  type InstancedMesh,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  ShaderMaterial,
  Shape,
  Vector3,
} from "three";
import type { Project } from "@/content/types";
import { noiseGLSL } from "../shaders/noise";
import { useDispose } from "../dispose";
import { seeded } from "../random";
import { getShared, requestFly, subscribeShared } from "../state";
import { LandmarkScreen, SignalBeam } from "./Landmark";
import type { World } from "./types";

/**
 * Client Systems: a lit coastal city at dusk. The sea lies to the left, the
 * city climbs inland to the right, and each client is a distinct building.
 * Units are meters. The ship faces +z, so screen-right is -x.
 */

const SUN = new Vector3(1.15, 0.07, 1).normalize();
const HAZE_COOL = new Color("#34465e");
const HAZE_WARM = new Color("#c9896a");
const FOG_DENSITY = 0.00042;
const HALL_POSITION = new Vector3(-95, 0, 190);
const SHIP_HOVER = new Vector3(0, 26, 0);

/** The shoreline: land lies at x below this line. */
function coastX(z: number) {
  return -24 - 38 * Math.sin(z * 0.0021) - 12 * Math.sin(z * 0.009 + 1);
}


/** Sky, haze and fog, shared by every custom material in this world. */
const atmosphereGLSL = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uHazeCool;
  uniform vec3 uHazeWarm;
  uniform float uFogDensity;
  vec3 hazeColor(vec3 dir) {
    float toSun = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0);
    return mix(uHazeCool, uHazeWarm, pow(toSun, 5.0) * 0.85);
  }
  vec3 applyFog(vec3 color, vec3 worldPos) {
    vec3 d = worldPos - cameraPosition;
    float dist = length(d);
    float f = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
    return mix(color, hazeColor(d / dist), f);
  }
  vec3 skyColor(vec3 dir) {
    float h = dir.y;
    float toSun = max(dot(dir, uSun), 0.0);
    vec3 zenith = vec3(0.035, 0.07, 0.15);
    vec3 upper = vec3(0.09, 0.17, 0.29);
    vec3 col = mix(hazeColor(dir), upper, smoothstep(0.0, 0.22, h));
    col = mix(col, zenith, smoothstep(0.22, 0.85, h));
    col = mix(col, vec3(0.98, 0.66, 0.42), pow(toSun, 8.0) * (1.0 - smoothstep(0.0, 0.3, h)) * 0.9);
    col += vec3(1.0, 0.75, 0.5) * pow(toSun, 900.0) * 3.0;
    col += vec3(1.0, 0.92, 0.8) * smoothstep(0.99965, 0.9998, toSun) * 6.0;
    return col;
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

function worldMaterial(fragmentBody: string, extra: Record<string, { value: unknown }> = {}, options: Partial<ShaderMaterial> = {}) {
  return new ShaderMaterial({
    uniforms: { uSun: { value: SUN }, uHazeCool: { value: HAZE_COOL }, uHazeWarm: { value: HAZE_WARM }, uFogDensity: { value: FOG_DENSITY }, ...extra },
    vertexShader: worldVertex,
    fragmentShader: `${noiseGLSL}\n${atmosphereGLSL}\nvarying vec3 vWorld;\nvarying vec3 vNormalW;\n${fragmentBody}`,
    ...options,
  });
}

function Sky() {
  const group = useRef<Group>(null);
  const camera = useThree((s) => s.camera);
  const material = useMemo(
    () =>
      worldMaterial(
        /* glsl */ `
        void main() {
          vec3 dir = normalize(vWorld - cameraPosition);
          vec3 col = skyColor(dir);
          // Long, thin clouds low over the horizon, lit from beneath by the sun.
          float band = smoothstep(0.015, 0.05, dir.y) * (1.0 - smoothstep(0.12, 0.26, dir.y));
          vec3 q = vec3(dir.x / (dir.y + 0.1), dir.y * 30.0, dir.z / (dir.y + 0.1));
          float cloud = smoothstep(0.5, 0.75, fbm(q * vec3(1.4, 1.0, 1.4))) * band;
          float toSun = max(dot(dir, uSun), 0.0);
          vec3 cloudColor = mix(vec3(0.12, 0.13, 0.17), vec3(0.95, 0.55, 0.33), pow(toSun, 4.0));
          col = mix(col, cloudColor, cloud * 0.85);
          // The first stars of the evening.
          float star = step(0.9965, hash13(floor(dir * 700.0))) * smoothstep(0.35, 0.9, dir.y);
          col += vec3(0.7, 0.75, 0.85) * star * 0.5;
          gl_FragColor = vec4(col, 1.0);
        }`,
        {},
        { side: BackSide, depthWrite: false },
      ),
    [],
  );
  useDispose(material);
  useFrame(() => group.current?.position.copy(camera.position));
  return (
    <group ref={group}>
      <mesh material={material} renderOrder={-10}>
        <sphereGeometry args={[9000, 48, 32]} />
      </mesh>
    </group>
  );
}

function Sea() {
  const material = useMemo(
    () =>
      worldMaterial(
        /* glsl */ `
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
          vec3 col = mix(vec3(0.012, 0.045, 0.07), skyColor(r), fresnel);
          gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
        }`,
        { uTime: { value: 0 } },
      ),
    [],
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

function Land() {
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
      worldMaterial(/* glsl */ `
        void main() {
          float ground = fbm(vec3(vWorld.xz * 0.004, 0.0));
          vec3 col = mix(vec3(0.018, 0.02, 0.025), vec3(0.045, 0.045, 0.045), ground);
          // Streets every 60 m, lit warm along their edges.
          vec2 cell = abs(fract(vWorld.xz / 60.0) - 0.5) * 60.0;
          float street = 1.0 - smoothstep(4.0, 5.0, min(cell.x, cell.y));
          float edge = (1.0 - smoothstep(0.0, 1.2, abs(min(cell.x, cell.y) - 4.5))) * street;
          col = mix(col, vec3(0.05, 0.05, 0.055), street);
          col += vec3(1.0, 0.62, 0.32) * edge * 0.18;
          gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
        }`),
    [],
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

/** The city: lit towers, densest downtown, kept clear of the landmark and the view to it. */
function City({ count }: { count: number }) {
  const mesh = useRef<InstancedMesh>(null);
  const { geometry, matrices } = useMemo(() => {
    const box = new BoxGeometry(1, 1, 1);
    box.translate(0, 0.5, 0);
    const random = seeded(42);
    const downtown = new Vector3(-900, 0, 2600);
    const toHall = HALL_POSITION.clone().sub(SHIP_HOVER).setY(0);
    const scales: number[] = [];
    const seeds: number[] = [];
    const list: Matrix4[] = [];
    const flat = new Quaternion();
    for (let tries = 0; list.length < count && tries < count * 30; tries++) {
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
      const size = new Vector3(14 + random() * 22, height, 14 + random() * 22);
      list.push(new Matrix4().compose(p, flat, size));
      scales.push(size.x, size.y, size.z);
      seeds.push(random());
    }
    box.setAttribute("aScale", new InstancedBufferAttribute(new Float32Array(scales), 3));
    box.setAttribute("aSeed", new InstancedBufferAttribute(new Float32Array(seeds), 1));
    return { geometry: box, matrices: list };
  }, [count]);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uSun: { value: SUN }, uHazeCool: { value: HAZE_COOL }, uHazeWarm: { value: HAZE_WARM }, uFogDensity: { value: FOG_DENSITY } },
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
        uniforms: { uPixelRatio: { value: pixelRatio }, uSun: { value: SUN }, uHazeCool: { value: HAZE_COOL }, uHazeWarm: { value: HAZE_WARM }, uFogDensity: { value: FOG_DENSITY } },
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
function TrainingHall({ project }: { project: Project }) {
  const facing = Math.atan2(SHIP_HOVER.x - HALL_POSITION.x, SHIP_HOVER.z - HALL_POSITION.z);
  const [hovered, setHovered] = useState(false);
  const highlighted = useSyncExternalStore(subscribeShared, () => getShared().highlight === project.slug, () => false);
  const lit = hovered || highlighted;
  const ribs = useMemo(() => Array.from({ length: 12 }, (_, i) => -60 + i * (120 / 11)), []);
  return (
    <group position={HALL_POSITION} rotation-y={facing}>
      {/* The hall's body and vaulted roof. */}
      <mesh position={[0, 32, -38]}>
        <boxGeometry args={[130, 64, 76]} />
        <meshStandardMaterial color="#1a1d22" roughness={0.85} metalness={0.2} />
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
      <group
        position={[0, 36, 0.8]}
        onClick={(e) => {
          e.stopPropagation();
          requestFly(project.slug);
        }}
        onPointerOver={() => {
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "";
        }}
      >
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
      <mesh position={[0, 0.05, 16]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[110, 30]} />
        <meshStandardMaterial color="#0e1013" roughness={0.3} metalness={0.4} />
      </mesh>
      <pointLight position={[0, 24, 30]} color="#ff6a52" intensity={3500} distance={200} decay={2} />
      <SignalBeam position={[0, 102, -38]} lit={lit} />
    </group>
  );
}

function ClientSystemsSurface({ projects, detail }: { projects: Project[]; detail: number }) {
  return (
    <>
      <Sky />
      <Sea />
      <Land />
      <Hills />
      <City count={Math.round(1800 * detail)} />
      <StreetLights count={Math.round(5000 * detail)} />
      {projects[0] && <TrainingHall project={projects[0]} />}
      <hemisphereLight args={["#3d5a7a", "#0b0d10", 0.6]} />
      <directionalLight position={SUN.clone().multiplyScalar(1000)} intensity={1.4} color="#ffb98a" />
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
  },
  Surface: ClientSystemsSurface,
  sun: SUN,
  hoverViews: [{ position: [SHIP_HOVER.x, SHIP_HOVER.y, SHIP_HOVER.z], lookAt: [-40, 9, 190], lookAtTall: [-92, 2, 190] }],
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
