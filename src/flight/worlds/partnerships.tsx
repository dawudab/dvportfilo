"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, BufferAttribute, Color, type Group, type Mesh, type MeshBasicMaterial, type Object3D, PlaneGeometry, Vector3 } from "three";
import type { Project } from "@/content/types";
import { useDispose } from "../dispose";
import { seeded } from "../random";
import type { WorldAssets } from "./assets";
import { type Atmosphere, BLANK, type SkyImage, SkyDome, skyLookupGLSL, skyTurn, skyUniforms, triplanarGLSL, WorldAir, worldMaterial } from "./atmosphere";
import { pieceHeight, pieces, Scatter, scatterAround } from "./models";
import { LandmarkScreen, SignalBeam, useLandmark } from "./Landmark";
import type { World } from "./types";

/**
 * Partnerships: a ringed ice world in long twilight. The rings arc across
 * the sky; a signal station stands on the plain, and DevBrief is its
 * broadcast tower. Units are meters; the ship faces +z, so screen-left is +x.
 */

const SUN = new Vector3(0.3, 0.12, 1).normalize();
/** The moonrise picture, a little dimmed: long twilight. */
const TWILIGHT = new Color(0.6, 0.62, 0.66);
/** Its moon, measured from the HDR; the picture turns to put it at SUN. */
const SKY_IMAGE: SkyImage = { world: "partnerships", sun: new Vector3(0.785, 0.24, 0.571), gain: TWILIGHT };
/** Colors read from the sky picture (linear light), dimmed the same, so the haze meets the sky. */
const AIR: Atmosphere = {
  sun: SUN,
  hazeCool: new Color(0.338, 0.38, 0.412).multiply(TWILIGHT),
  hazeWarm: new Color(0.669, 0.669, 0.61).multiply(TWILIGHT),
  fogDensity: 0.00045,
  zenith: new Color(0.033, 0.081, 0.172).multiply(TWILIGHT),
  upper: new Color(0.088, 0.207, 0.376).multiply(TWILIGHT),
  sunset: new Color(0.744, 0.753, 0.713).multiply(TWILIGHT),
};

const TOWER = new Vector3(-60, 0, 300);
const HOVER = new Vector3(6, 40, 120);

function groundHeight(x: number, z: number) {
  const drifts = Math.sin(x * 0.01 + z * 0.004) * 4 + Math.sin(x * 0.003 - z * 0.006) * 14;
  return drifts + Math.max(0, Math.abs(x) - 500) * 0.25;
}

const SKY = /* glsl */ `
  ${skyLookupGLSL}
  void main() {
    vec3 dir = normalize(vWorld - cameraPosition);
    vec3 col = sky(dir);
    // The rings: a band across the sky, seen nearly edge-on from the surface.
    vec3 axis = normalize(vec3(0.25, 0.9, -0.35));
    float h = dot(dir, axis);
    float across = atan(dir.x, dir.z);
    float r = h * 9.0 + 0.6 + sin(across) * 0.15;
    float band = smoothstep(0.0, 0.08, r) * (1.0 - smoothstep(1.4, 1.6, r));
    float lanes = 0.7 + 0.3 * sin(r * 31.0) * sin(r * 13.0 + 1.0);
    band *= lanes * (1.0 - smoothstep(1.02, 1.08, r) * smoothstep(1.16, 1.1, r));
    // Lit by the sun on top, the planet's shadow eats the lower part.
    float lit = smoothstep(-0.25, 0.15, dir.y);
    col += vec3(0.86, 0.8, 0.72) * band * (0.06 + 0.28 * lit) * smoothstep(-0.05, 0.05, dir.y);
    col += vec3(0.85, 0.9, 1.0) * step(0.997, hash13(floor(dir * 700.0))) * smoothstep(0.2, 0.7, dir.y) * 0.6;
    gl_FragColor = vec4(col, 1.0);
  }`;

function IcePlain({ textures }: { textures: WorldAssets["textures"] }) {
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(4200, 7000, 120, 200);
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
        uniform float uHasMaps;
        uniform sampler2D uSnow, uSnowNormal, uIce, uIceNormal;
        void main() {
          vec3 n = normalize(vNormalW);
          vec3 v = normalize(cameraPosition - vWorld);
          float snow = fbm(vWorld * 0.012);
          vec3 col = mix(vec3(0.5, 0.58, 0.68), vec3(0.82, 0.86, 0.9), snow);
          // Real snow where it lies, ice where the wind has scoured it bare and up the banks.
          if (uHasMaps > 0.5) {
            float ice = clamp(smoothstep(0.45, 0.3, snow) + (1.0 - smoothstep(0.85, 0.97, n.y)), 0.0, 1.0);
            col *= mix(triplanarDetail(uSnow, vWorld, n, 1.0 / 6.0), triplanarDetail(uIce, vWorld, n, 1.0 / 12.0), ice);
            n = normalize(mix(triplanarNormal(uSnowNormal, vWorld, n, 1.0 / 6.0, 0.7), triplanarNormal(uIceNormal, vWorld, n, 1.0 / 12.0, 0.9), ice));
          }
          col *= 0.3 + max(dot(n, uSun), 0.0) * vec3(1.1, 0.95, 0.85);
          // Glints where the low sun skims the ice.
          float glint = pow(max(dot(reflect(-uSun, n), v), 0.0), 80.0) * step(0.985, hash13(floor(vWorld * 0.8)));
          col += vec3(1.0, 0.9, 0.8) * glint * 1.5;
          // Blue pressure cracks.
          float crack = 1.0 - smoothstep(0.0, 0.02, abs(fbm(vWorld * 0.01) - 0.5));
          col = mix(col, vec3(0.2, 0.45, 0.65), crack * 0.35);
          gl_FragColor = vec4(applyFog(col, vWorld), 1.0);
        }`,
        {
          uSnow: { value: textures["snow-color"] ?? BLANK },
          uSnowNormal: { value: textures["snow-normal"] ?? BLANK },
          uIce: { value: textures["ice-color"] ?? BLANK },
          uIceNormal: { value: textures["ice-normal"] ?? BLANK },
          uHasMaps: { value: textures["snow-color"] && textures["snow-normal"] && textures["ice-color"] && textures["ice-normal"] ? 1 : 0 },
        },
      ),
    [textures],
  );
  useDispose(geometry, material);
  return <mesh geometry={geometry} material={material} />;
}

/** Snow mountains around the far edge of the plain, ahead and to the sides, half lost in the haze. */
function Mountains({ model }: { model: Object3D }) {
  const placements = useMemo(
    () =>
      scatterAround({
        model,
        count: 9,
        center: new Vector3(0, 0, 1600),
        inner: 2300,
        outer: 3400,
        size: [260, 620],
        height: groundHeight,
        // Clear of the way down from orbit.
        keep: (x, z) => z > 900,
        tint: (random) => new Color().setHSL(0.58, 0.1, 0.75 + random() * 0.2),
        seed: 79,
      }),
    [model],
  );
  return <Scatter model={model} placements={placements} />;
}

/** The station's dishes, turning slowly to track the sky: the dish model once it is in, drawn dishes until then. */
function Dishes({ model }: { model?: Object3D }) {
  const dishes = useMemo(() => {
    const random = seeded(71);
    return [
      [70, 210],
      [110, 360],
      [-150, 470],
      [40, 520],
    ].map(([x, z]) => ({ x, z, size: 10 + random() * 8, phase: random() * 6 }));
  }, []);
  const heads = useRef<(Group | null)[]>([]);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    heads.current.forEach((h, i) => {
      if (h) h.rotation.y = Math.sin(t * 0.08 + dishes[i].phase) * 0.8;
    });
  });
  const copies = useMemo(() => {
    if (!model) return null;
    const piece = pieces(model)[0];
    const height = pieceHeight(piece);
    return dishes.map((d) => ({ object: piece.clone(), scale: (d.size * 2.2) / height }));
  }, [model, dishes]);
  if (copies)
    return (
      <>
        {dishes.map((d, i) => (
          <group key={i} position={[d.x, groundHeight(d.x, d.z) - 0.5, d.z]}>
            <group ref={(g) => void (heads.current[i] = g)} scale={copies[i].scale}>
              <primitive object={copies[i].object} />
            </group>
          </group>
        ))}
      </>
    );
  return (
    <>
      {dishes.map((d, i) => (
        <group key={i} position={[d.x, groundHeight(d.x, d.z), d.z]}>
          <mesh position={[0, d.size * 0.6, 0]}>
            <cylinderGeometry args={[1, 1.6, d.size * 1.2, 8]} />
            <meshStandardMaterial color="#c8ccd0" metalness={0.4} roughness={0.5} />
          </mesh>
          <group
            ref={(g) => {
              heads.current[i] = g;
            }}
            position={[0, d.size * 1.3, 0]}
          >
            <mesh rotation-x={-0.9}>
              <sphereGeometry args={[d.size, 24, 8, 0, Math.PI * 2, 0, 0.6]} />
              <meshStandardMaterial color="#e6e9ec" metalness={0.3} roughness={0.35} side={2} />
            </mesh>
          </group>
        </group>
      ))}
    </>
  );
}

/**
 * DevBrief: a tall lattice tower broadcasting, rings of signal rising from its
 * top. Its homepage shows on a panel at the base. Derrick's role there is
 * stated in the text, not by this landmark.
 */
function BroadcastTower({ project, model }: { project: Project; model?: Object3D }) {
  const { lit, bind } = useLandmark(project);
  const pulses = useRef<(Mesh | null)[]>([]);
  const height = 170;
  const lattice = useMemo(() => {
    // Four legs leaning in, crossed by braces every so often.
    const legs = [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
    ];
    return { legs, levels: Array.from({ length: 9 }, (_, i) => (i + 1) / 10) };
  }, []);
  const width = (u: number) => 14 * (1 - u) + 2;
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    pulses.current.forEach((p, i) => {
      if (!p) return;
      const u = (t * 0.35 + i / 3) % 1;
      p.scale.setScalar(4 + u * 60);
      p.position.y = height + 6 + u * 20;
      (p.material as MeshBasicMaterial).opacity = (1 - u) * (lit ? 0.9 : 0.6);
    });
  });
  const facing = Math.atan2(HOVER.x - TOWER.x, HOVER.z - TOWER.z);
  // The radio tower model, at the drawn tower's height.
  const real = useMemo(() => {
    if (!model) return null;
    const piece = pieces(model)[0];
    return { object: piece.clone(), scale: height / pieceHeight(piece) };
  }, [model]);
  return (
    <group position={[TOWER.x, groundHeight(TOWER.x, TOWER.z), TOWER.z]} rotation-y={facing}>
      {real && <primitive object={real.object} scale={real.scale} />}
      {!real && lattice.legs.map(([sx, sz], i) => {
        const bottom = new Vector3(sx * width(0), 0, sz * width(0));
        const top = new Vector3(sx * width(1), height, sz * width(1));
        const mid = bottom.clone().add(top).multiplyScalar(0.5);
        const lean = Math.atan2(width(0) - width(1), height);
        return (
          <mesh key={i} position={mid} rotation={[sz * lean, 0, -sx * lean]}>
            <boxGeometry args={[1.4, bottom.distanceTo(top), 1.4]} />
            <meshStandardMaterial color="#9aa3ab" metalness={0.6} roughness={0.4} />
          </mesh>
        );
      })}
      {!real && lattice.levels.map((u) => (
        <mesh key={u} position={[0, u * height, 0]}>
          <boxGeometry args={[width(u) * 2, 0.8, width(u) * 2]} />
          <meshStandardMaterial color="#9aa3ab" metalness={0.6} roughness={0.4} wireframe />
        </mesh>
      ))}
      <mesh position={[0, height + 4, 0]}>
        <sphereGeometry args={[2.5, 16, 12]} />
        <meshBasicMaterial color="#9ce8dd" toneMapped={false} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(m) => {
            pulses.current[i] = m;
          }}
          rotation-x={-Math.PI / 2}
        >
          <ringGeometry args={[0.95, 1, 64]} />
          <meshBasicMaterial color="#9ce8dd" transparent opacity={0} depthWrite={false} blending={AdditiveBlending} toneMapped={false} side={2} />
        </mesh>
      ))}
      <group position={[0, 118, 18]} {...bind}>
        <LandmarkScreen project={project} width={56} lit={lit} />
      </group>
      <pointLight position={[0, 40, 40]} color="#9ce8dd" intensity={2500} distance={150} decay={2} />
      <SignalBeam position={[0, height + 10, 0]} lit={lit} />
    </group>
  );
}

function PartnershipsSurface({ projects, assets }: { projects: Project[]; assets: WorldAssets }) {
  const { textures, models, environment } = assets;
  const sky = useMemo(() => skyUniforms(AIR, SKY_IMAGE, textures.sky), [textures.sky]);
  return (
    <>
      <SkyDome a={AIR} body={SKY} extra={sky} />
      <WorldAir a={AIR} environment={environment} turn={skyTurn(AIR, SKY_IMAGE)} intensity={0.9} />
      <IcePlain textures={textures} />
      {models.mountain && <Mountains model={models.mountain} />}
      <Dishes model={models.dish} />
      {projects[0] && <BroadcastTower project={projects[0]} model={models.tower} />}
      <hemisphereLight args={["#8fa8c4", "#2a3440", 0.45]} />
      {/* Moonlight, cool, from low in the sky. */}
      <directionalLight position={SUN.clone().multiplyScalar(1000)} intensity={1.4} color="#e4ebf5" />
    </>
  );
}

export const partnerships: World = {
  planet: {
    radius: 1150,
    look: {
      seed: 3.9,
      land: 0.9,
      ocean: ["#1a2a3c", "#3d5a78"],
      ground: ["#8a98a8", "#dfe6ec"],
      cityLights: 0.3,
      cityColor: "#9ce8dd",
      clouds: 0.3,
      atmosphere: "#bcd6f2",
      rings: { inner: 1.4, outer: 2.4, color: "#d9cdb8", tilt: 0.45 },
    },
    maps: { day: "planet-day", rings: "planet-rings" },
  },
  Surface: PartnershipsSurface,
  exposure: 0.95,
  sun: SUN,
  hoverViews: [
    {
      position: [HOVER.x, HOVER.y, HOVER.z],
      lookAt: [TOWER.x + (HOVER.x - TOWER.x) * 0.35, 100, TOWER.z],
      lookAtCentered: [TOWER.x, 84, TOWER.z],
    },
  ],
  entryPath: [
    [180, 1000, -2100],
    [80, 460, -1100],
    [20, 140, -320],
  ],
  exitPath: [
    [10, 80, 420],
    [40, 320, 900],
    [80, 720, 1500],
    [120, 1150, 2200],
  ],
};
