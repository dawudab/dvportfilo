"use client";

import { useTexture } from "@react-three/drei";
import { SRGBColorSpace } from "three";
import type { Project } from "@/content/types";

/**
 * The part every landmark shares: a giant screen showing the project's real
 * capture. Each world builds its own structure around it.
 */
export function LandmarkScreen({ project, width }: { project: Project; width: number }) {
  const texture = useTexture(project.artifact.src);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const height = (width * project.artifact.height) / project.artifact.width;
  return (
    <mesh>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={texture} toneMapped={false} color={[1.15, 1.15, 1.15]} />
    </mesh>
  );
}
