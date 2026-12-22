import { AdditiveBlending, CanvasTexture, Color, MeshBasicMaterial, RepeatWrapping, SRGBColorSpace } from "three";
import { seeded } from "../random";

/**
 * The canopy glass: almost clear, with faint wiper-arc and hairline scratches
 * that only show where they catch the light. Drawn once at load.
 */
export function createCanopyGlass() {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const random = seeded(23);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);
  ctx.lineCap = "round";
  // Long, shallow arcs from years of cleaning.
  for (let i = 0; i < 40; i++) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.04 + random() * 0.08})`;
    ctx.lineWidth = 0.6 + random() * 0.8;
    ctx.beginPath();
    const r = 300 + random() * 900;
    const start = random() * Math.PI * 2;
    ctx.arc(size / 2 + (random() - 0.5) * 400, size * 1.1, r, start, start + 0.08 + random() * 0.25);
    ctx.stroke();
  }
  // Short hairline nicks.
  for (let i = 0; i < 260; i++) {
    const x = random() * size;
    const y = random() * size;
    const angle = random() * Math.PI;
    const length = 4 + random() * 26;
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.05 + random() * 0.12})`;
    ctx.lineWidth = 0.5 + random() * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    ctx.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return new MeshBasicMaterial({
    map: texture,
    color: new Color("#ffe2c8"),
    transparent: true,
    opacity: 0.16,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}
