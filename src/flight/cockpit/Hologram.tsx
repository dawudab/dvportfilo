"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useSyncExternalStore } from "react";
import { AdditiveBlending, BufferGeometry, Color, type Group, Line, LineBasicMaterial, MeshBasicMaterial, Vector3 } from "three";
import { useDispose } from "../dispose";
import { palette } from "../palette";
import { journey } from "@/content/journey";
import { starRoute } from "../starMap";
import { flight, getShared, subscribeShared } from "../state";

const RADIUS = 0.16;
/** Sized to float between the main display and the canopy frame, tilted toward the pilot. */
const SIZE = 1.5;

/**
 * The star map's hologram: the dial's route, lifted into a small
 * glowing model that rises above the dash while the pilot
 * leans in to the map. Decorative: the destinations themselves are links on
 * the main display.
 */
export function Hologram() {
  const open = useSyncExternalStore(subscribeShared, () => getShared().page === "starMap", () => false);
  const group = useRef<Group>(null);
  const shipMarker = useRef<Group>(null);
  const grow = useRef(0);

  const { map, stops, route, line, dots, path } = useMemo(() => {
    const stops = journey();
    const map = starRoute(stops.length);
    const route = new BufferGeometry().setFromPoints(map.line.map((p) => new Vector3(p.x * RADIUS, 0, p.y * RADIUS)));
    const additive = { transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false } as const;
    const line = new LineBasicMaterial({ color: new Color(palette.mint), opacity: 0.6, ...additive });
    return {
      map,
      stops,
      route,
      line,
      path: new Line(route, line),
      /** Each stop's, in its own color. */
      dots: stops.map((stop) => new MeshBasicMaterial({ color: new Color(stop.color), ...additive })),
    };
  }, []);
  useDispose(route, line, ...dots);

  useFrame((state, delta) => {
    // Motion off: it appears and goes at once.
    grow.current += ((open ? 1 : 0) - grow.current) * (flight.motion ? Math.min(1, delta * 8) : 1);
    if (!group.current) return;
    group.current.visible = grow.current > 0.01;
    group.current.scale.setScalar(grow.current * SIZE);
    if (flight.motion) group.current.rotation.y = state.clock.elapsedTime * 0.15;
    const s = map.at(flight.f);
    shipMarker.current?.position.set(s.x * RADIUS, 0.004, s.y * RADIUS);
  });

  return (
    <group ref={group} position={[0, 0.2, -0.8]} rotation-x={0.8} visible={false}>
      <primitive object={path} />
      {map.points.map((p, i) => (
        <mesh key={i} position={[p.x * RADIUS, 0, p.y * RADIUS]} material={dots[i]}>
          <sphereGeometry args={[stops[i].scene === "sun" ? 0.009 : stops[i].scene === "project" ? 0.003 : 0.005, 12, 8]} />
        </mesh>
      ))}
      <group ref={shipMarker}>
        <mesh material={dots[0]} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.011, 0.0008, 8, 40]} />
        </mesh>
      </group>
    </group>
  );
}
