"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useSyncExternalStore } from "react";
import { AdditiveBlending, BufferGeometry, Color, type Group, Line, LineBasicMaterial, MeshBasicMaterial, Vector3 } from "three";
import { useDispose } from "../dispose";
import { palette } from "../palette";
import { flight, getShared, subscribeShared } from "../state";
import type { systemMap } from "./readout";

const RADIUS = 0.16;
/** Shrunk to fit between the main screen and the canopy frame, tilted toward the leaning pilot. */
const SIZE = 0.75;

/**
 * The star map's hologram: the dashboard's system map, lifted into a small
 * glowing model of the system that rises above the dashboard while the pilot
 * leans in to the map. Decorative: the destinations themselves are links on
 * the main screen.
 */
export function Hologram({ map, ship }: { map: ReturnType<typeof systemMap>; ship: () => { x: number; y: number } }) {
  const open = useSyncExternalStore(subscribeShared, () => getShared().page === "starMap", () => false);
  const group = useRef<Group>(null);
  const shipMarker = useRef<Group>(null);
  const grow = useRef(0);

  const { route, line, dot, sun, path } = useMemo(() => {
    // The route: from the start, through every planet, the sun and the black hole.
    const start = map.place(0, 0);
    const route = new BufferGeometry().setFromPoints([start, ...map.points].map((p) => new Vector3(p.x * RADIUS, 0, -p.y * RADIUS)));
    const additive = { transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false } as const;
    const line = new LineBasicMaterial({ color: new Color(palette.mint), opacity: 0.6, ...additive });
    return {
      route,
      line,
      path: new Line(route, line),
      dot: new MeshBasicMaterial({ color: new Color(palette.mint), opacity: 0.9, ...additive }),
      sun: new MeshBasicMaterial({ color: new Color(palette.sunWarm), ...additive }),
    };
  }, [map]);
  useDispose(route, line, dot, sun);

  useFrame((state, delta) => {
    // Motion off: it appears and goes at once.
    grow.current += ((open ? 1 : 0) - grow.current) * (flight.motion ? Math.min(1, delta * 8) : 1);
    if (!group.current) return;
    group.current.visible = grow.current > 0.01;
    group.current.scale.setScalar(grow.current * SIZE);
    if (flight.motion) group.current.rotation.y = state.clock.elapsedTime * 0.15;
    const s = ship();
    shipMarker.current?.position.set(s.x * RADIUS, 0.004, -s.y * RADIUS);
  });

  return (
    <group ref={group} position={[0, 0.28, -0.8]} rotation-x={0.95} visible={false}>
      <primitive object={path} />
      {map.points.map((p, i) => (
        <mesh key={i} position={[p.x * RADIUS, 0, -p.y * RADIUS]} material={p.kind === "sun" ? sun : dot}>
          <sphereGeometry args={[p.kind === "sun" ? 0.009 : 0.005, 12, 8]} />
        </mesh>
      ))}
      <group ref={shipMarker}>
        <mesh material={dot}>
          <coneGeometry args={[0.004, 0.012, 6]} />
        </mesh>
      </group>
    </group>
  );
}
