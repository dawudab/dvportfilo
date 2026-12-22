"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import { BufferAttribute, type Group, IcosahedronGeometry, type InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3, Euler } from "three";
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

/**
 * A field of tumbling rocks the ship crosses between planets. It sits across
 * the line of flight, so rocks pass close by the canopy.
 */
export function Asteroids({ center, across, count }: { center: Vector3; across: Vector3; count: number }) {
  const meshes = useRef<(InstancedMesh | null)[]>([]);
  const group = useRef<Group>(null);
  const camera = useThree((s) => s.camera);
  const geometries = useMemo(() => [11, 23, 37].map(rockGeometry), []);
  const material = useMemo(() => new MeshStandardMaterial({ color: "#5d564f", roughness: 0.95, metalness: 0.05, flatShading: true }), []);
  useDispose(material, ...geometries);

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
      return { position, size, spin, speed: 0.05 + random() * 0.2, shape: Math.floor(random() * 3), start: new Euler(random() * 6, random() * 6, random() * 6) };
    });
  }, [center, across, count]);

  const matrix = useMemo(() => new Matrix4(), []);
  const turn = useMemo(() => new Quaternion(), []);
  const base = useMemo(() => new Quaternion(), []);
  const scale = useMemo(() => new Vector3(), []);

  const place = (time: number) => {
    const index = [0, 0, 0];
    for (const rock of field) {
      base.setFromEuler(rock.start);
      turn.setFromAxisAngle(rock.spin, time * rock.speed);
      matrix.compose(rock.position, base.multiply(turn), scale.setScalar(rock.size));
      meshes.current[rock.shape]?.setMatrixAt(index[rock.shape]++, matrix);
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
      {geometries.map((g, shape) => (
        <instancedMesh
          key={shape}
          ref={(m) => {
            meshes.current[shape] = m;
          }}
          args={[g, material, field.filter((r) => r.shape === shape).length]}
        />
      ))}
    </group>
  );
}
