"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { type BufferGeometry, BufferAttribute, type Group, IcosahedronGeometry, type InstancedMesh, type Material, Matrix4, type Mesh, MeshStandardMaterial, type Object3D, Quaternion, Vector3, Euler } from "three";
import { useDispose } from "../dispose";
import { seeded } from "../random";

/** Three rock shapes: icosahedrons pushed in and out, so no two faces line up. */
function rockGeometry(seed: number) {
  const g = new IcosahedronGeometry(1, 2);
  const random = seeded(seed);
  const pos = g.attributes.position as BufferAttribute;
  const bumps = Array.from({ length: 5 }, () => new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize());
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const r = 1 + bumps.reduce((sum, b, k) => sum + Math.max(0, v.dot(b)) ** 3 * (k % 2 ? -0.35 : 0.3), 0);
    pos.setXYZ(i, v.x * r, v.y * r * 0.8, v.z * r);
  }
  g.computeVertexNormals();
  return g;
}

const VISIBLE_WITHIN = 18000;

/** A rock to repeat: its shape, its surface, and how to center and size it to a radius of 1. */
type Rock = { geometry: BufferGeometry; material: Material; fit: Matrix4 };

/** The model's rocks (space's `asteroids` file), each centered and sized to a radius of 1. */
function modelRocks(model: Object3D): Rock[] {
  return model.children.flatMap((piece) => {
    const mesh = piece as Mesh;
    if (!mesh.isMesh) return [];
    mesh.geometry.computeBoundingSphere();
    const { center, radius } = mesh.geometry.boundingSphere!;
    return [{ geometry: mesh.geometry, material: mesh.material as Material, fit: new Matrix4().makeScale(1 / radius, 1 / radius, 1 / radius).multiply(new Matrix4().makeTranslation(-center.x, -center.y, -center.z)) }];
  });
}

/**
 * A field of tumbling rocks the ship crosses between planets. It sits across
 * the line of flight, so rocks pass close by the canopy. Drawn rocks until
 * space's files are in; then the real ones.
 */
export function Asteroids({ center, across, count, model }: { center: Vector3; across: Vector3; count: number; model?: Object3D }) {
  const meshes = useRef<(InstancedMesh | null)[]>([]);
  const group = useRef<Group>(null);
  const camera = useThree((s) => s.camera);
  const geometries = useMemo(() => [11, 23, 37].map(rockGeometry), []);
  const material = useMemo(() => new MeshStandardMaterial({ color: "#5d564f", roughness: 0.95, metalness: 0.05, flatShading: true }), []);
  useDispose(material, ...geometries);
  const rocks = useMemo<Rock[]>(() => {
    const real = model ? modelRocks(model) : [];
    return real.length ? real : geometries.map((geometry) => ({ geometry, material, fit: new Matrix4() }));
  }, [model, geometries, material]);

  const field = useMemo(() => {
    const random = seeded(5);
    // A flat slab facing the line of flight.
    const normal = across.clone().normalize();
    const u = new Vector3(0, 1, 0).cross(normal).normalize();
    const w = normal.clone().cross(u).normalize();
    return Array.from({ length: count }, () => {
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * 2600;
      const position = center
        .clone()
        .addScaledVector(u, Math.cos(a) * r)
        .addScaledVector(w, Math.sin(a) * r * 0.6)
        .addScaledVector(normal, (random() - 0.5) * 500);
      // Most are small; a few are large.
      const size = 6 + Math.pow(random(), 4) * 140;
      const spin = new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
      return { position, size, spin, speed: 0.05 + random() * 0.2, pick: random(), start: new Euler(random() * 6, random() * 6, random() * 6) };
    });
  }, [center, across, count]);
  const shapeOf = (pick: number) => Math.floor(pick * rocks.length);

  const matrix = useMemo(() => new Matrix4(), []);
  const turn = useMemo(() => new Quaternion(), []);
  const base = useMemo(() => new Quaternion(), []);
  const scale = useMemo(() => new Vector3(), []);

  const place = (time: number) => {
    const index = rocks.map(() => 0);
    for (const rock of field) {
      const shape = shapeOf(rock.pick);
      base.setFromEuler(rock.start);
      turn.setFromAxisAngle(rock.spin, time * rock.speed);
      matrix.compose(rock.position, base.multiply(turn), scale.setScalar(rock.size)).multiply(rocks[shape].fit);
      meshes.current[shape]?.setMatrixAt(index[shape]++, matrix);
    }
    meshes.current.forEach((m) => m && (m.instanceMatrix.needsUpdate = true));
  };

  useLayoutEffect(() => {
    place(0);
    meshes.current.forEach((m) => m?.computeBoundingSphere());
  });
  useFrame((state) => {
    // From far away the rocks would only be specks over the sun: they appear as the ship nears.
    const near = camera.position.distanceTo(center) < VISIBLE_WITHIN;
    if (group.current) group.current.visible = near;
    if (near) place(state.clock.elapsedTime);
  });

  return (
    <group ref={group}>
      {rocks.map((r, shape) => (
        <instancedMesh
          key={`${r.geometry.uuid}`}
          ref={(m) => {
            meshes.current[shape] = m;
          }}
          args={[r.geometry, r.material, field.filter((f) => shapeOf(f.pick) === shape).length]}
        />
      ))}
    </group>
  );
}
