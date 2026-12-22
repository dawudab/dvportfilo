"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, type Group, ShaderMaterial, Vector3 } from "three";
import { useDispose } from "../dispose";
import { seeded } from "../random";

const RADIUS = 15000;

/**
 * About 12,000 stars with real-looking brightness and color spread, a
 * fainter band where the galaxy's disc lies, and no parallax: the field
 * travels with the ship because it is effectively infinitely far away.
 */
export function Starfield({ count = 12000 }: { count?: number }) {
  const group = useRef<Group>(null);
  const camera = useThree((s) => s.camera);
  const pixelRatio = useThree((s) => s.viewport.dpr);

  const geometry = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const random = seeded(7);
    const bandNormal = new Vector3(0.3, 1, -0.2).normalize();
    const v = new Vector3();
    const tint = new Color();
    for (let i = 0; i < count; i++) {
      // Two thirds spread evenly, one third pulled toward the galactic band.
      const inBand = i % 3 === 0;
      do {
        v.set(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
      } while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
      v.normalize();
      if (inBand) v.addScaledVector(bandNormal, -v.dot(bandNormal) * (0.85 + random() * 0.15)).normalize();
      v.multiplyScalar(RADIUS);
      positions.set([v.x, v.y, v.z], i * 3);
      // Most stars are faint; a few are bright.
      const magnitude = Math.pow(random(), 5.5);
      sizes[i] = 0.7 + magnitude * 3.2;
      const temperature = random();
      tint.set(temperature < 0.12 ? "#9fb8ff" : temperature < 0.75 ? "#f4f6ff" : temperature < 0.93 ? "#ffe6c4" : "#ffc08a");
      const brightness = 0.35 + magnitude * 0.65 + (inBand ? 0 : 0.1);
      colors.set([tint.r * brightness, tint.g * brightness, tint.b * brightness], i * 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(positions, 3));
    g.setAttribute("color", new BufferAttribute(colors, 3));
    g.setAttribute("size", new BufferAttribute(sizes, 1));
    return g;
  }, [count]);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        uniforms: { uPixelRatio: { value: pixelRatio } },
        vertexShader: /* glsl */ `
          attribute float size;
          varying vec3 vColor;
          uniform float uPixelRatio;
          void main() {
            vColor = color;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = size * uPixelRatio * 1.6;
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vColor;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            float core = smoothstep(1.0, 0.0, d);
            gl_FragColor = vec4(vColor * core * core, 1.0);
          }`,
        vertexColors: true,
        // Drawn first with the solid objects and ignoring depth: the stars are
        // behind everything, however far the planets are.
        depthWrite: false,
        depthTest: false,
        blending: AdditiveBlending,
      }),
    [pixelRatio],
  );

  useDispose(geometry, material);
  useFrame(() => group.current?.position.copy(camera.position));

  return (
    <group ref={group}>
      <points geometry={geometry} material={material} frustumCulled={false} renderOrder={-100} />
    </group>
  );
}
