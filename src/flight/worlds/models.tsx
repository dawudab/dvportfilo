"use client";

import { useEffect, useMemo } from "react";
import { Box3, type Color, Euler, InstancedMesh, type Mesh, Matrix4, type Object3D, Quaternion, Vector3 } from "three";
import { seeded } from "../random";

/**
 * A loaded model's pieces (assets.json `pieces`): each a top-level child,
 * standing at its own origin, sorted by height (smallest first).
 */
export function pieces(model: Object3D) {
  return model.children;
}

/**
 * The height of a piece, in the model's units. Measured through its nodes:
 * compressed models keep each mesh's true size in its node, not its geometry.
 */
export function pieceHeight(piece: Object3D) {
  (piece.parent ?? piece).updateMatrixWorld(true);
  return new Box3().setFromObject(piece).max.y;
}

/** One copy of a piece: where it stands, how it turns (about the vertical, or a full turn), its size and an optional tint. */
export type Placement = { piece: number; position: Vector3; turn?: number | Quaternion; scale: number | Vector3; tint?: Color };

/**
 * Copies of a model's pieces, one draw per mesh however many copies: the
 * way to repeat a model (towers, rocks, plants) at varied size, angle and
 * tint so the copies don't show. The geometry and materials stay the
 * model's, freed with its world's files.
 */
export function Scatter({ model, placements }: { model: Object3D; placements: Placement[] }) {
  const batches = useMemo(() => {
    const matrix = new Matrix4();
    const turn = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const size = new Vector3();
    // Each mesh drawn through its nodes, in the model's frame, where every piece stands at the origin.
    model.updateMatrixWorld(true);
    const toModel = model.matrixWorld.clone().invert();
    return pieces(model).flatMap((piece, k) => {
      const mine = placements.filter((p) => p.piece === k);
      if (!mine.length) return [];
      const meshes: Mesh[] = [];
      piece.traverse((o) => void ((o as Mesh).isMesh && meshes.push(o as Mesh)));
      return meshes.map((mesh) => {
        const inPiece = toModel.clone().multiply(mesh.matrixWorld);
        const batch = new InstancedMesh(mesh.geometry, mesh.material, mine.length);
        mine.forEach((p, i) => {
          if (p.turn instanceof Quaternion) turn.copy(p.turn);
          else turn.setFromAxisAngle(up, p.turn ?? 0);
          if (typeof p.scale === "number") size.setScalar(p.scale);
          else size.copy(p.scale);
          batch.setMatrixAt(i, matrix.compose(p.position, turn, size).multiply(inPiece));
          if (p.tint) batch.setColorAt(i, p.tint);
        });
        batch.computeBoundingSphere();
        return batch;
      });
    });
  }, [model, placements]);
  // The batches own nothing but their instance data.
  useEffect(() => () => batches.forEach((b) => b.dispose()), [batches]);
  return (
    <>
      {batches.map((b) => (
        <primitive key={b.uuid} object={b} />
      ))}
    </>
  );
}

/**
 * Placements scattered over ground: `count` tries in a ring between `inner`
 * and `outer` of `center`, kept where `keep` allows, sized between `size`
 * (in the world's units, as the piece's height), turned at random and
 * lightly tinted around `tint`.
 */
export function scatterAround({
  model,
  count,
  center,
  inner = 0,
  outer,
  size,
  height,
  keep = () => true,
  tint,
  seed,
  lean = 0,
}: {
  model: Object3D;
  count: number;
  center: Vector3;
  inner?: number;
  outer: number;
  size: [number, number];
  height: (x: number, z: number) => number;
  keep?: (x: number, z: number) => boolean;
  tint?: (random: () => number) => Color;
  seed: number;
  lean?: number;
}) {
  const random = seeded(seed);
  const heights = pieces(model).map(pieceHeight);
  const list: Placement[] = [];
  for (let tries = 0; list.length < count && tries < count * 8; tries++) {
    const a = random() * Math.PI * 2;
    const r = Math.sqrt(inner * inner + random() * (outer * outer - inner * inner));
    const x = center.x + Math.cos(a) * r;
    const z = center.z + Math.sin(a) * r;
    if (!keep(x, z)) continue;
    const piece = Math.floor(random() * heights.length);
    // Most are small; a few are large.
    const want = size[0] + Math.pow(random(), 2.2) * (size[1] - size[0]);
    const scale = want / Math.max(heights[piece], 1e-3);
    const turn = lean
      ? new Quaternion().setFromEuler(new Euler((random() - 0.5) * lean, random() * Math.PI * 2, (random() - 0.5) * lean))
      : random() * Math.PI * 2;
    // Sunk a little, so uneven bases never float.
    list.push({ piece, position: new Vector3(x, height(x, z) - want * 0.06, z), turn, scale, tint: tint?.(random) });
  }
  return list;
}
