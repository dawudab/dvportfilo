/**
 * Builds the files each world loads, from assets-src/ (see ASSETS.md), as
 * listed in src/flight/assets.json: a phone and a computer copy of each.
 * Run: node scripts/build-assets.mjs [world ...]   (no names: every world)
 *      node scripts/build-assets.mjs cockpit      (the cockpit: build-cockpit.mjs)
 *
 * - Images become KTX2, which stays compressed in graphics memory: BasisLZ for
 *   color and data, UASTC (Zstandard-packed) where blocks would show, for normal
 *   maps and the smooth gradients of skies. Skies keep only their upper half.
 * - The lighting HDR shrinks to a few kilobytes: it only lights, never shows.
 * - Models are cleaned up, meshopt-compressed, and their textures become KTX2.
 * Needs the `ktx` tool (KTX-Software 4) on PATH.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getBounds, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRTextureBasisu } from "@gltf-transform/extensions";
import { clearNodeTransform, dedup, flatten, meshopt, prune, weld } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";
import { FloatType } from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";

const list = JSON.parse(readFileSync("src/flight/assets.json", "utf8"));
const TIERS = ["phone", "computer"];
const outputPath = (world, entry, tier) =>
  "public" + list.files.replace("{world}", world).replace("{name}", entry.name).replace("{tier}", tier).replace("{ext}", list.extensions[entry.kind] ?? list.extensions.other);

/** ktx settings per kind: format and encoding. */
const ENCODE = {
  color: ["--format", "R8G8B8_SRGB", "--assign-tf", "srgb", "--encode", "basis-lz", "--clevel", "2", "--qlevel", "200"],
  data: ["--format", "R8G8B8_UNORM", "--assign-tf", "linear", "--encode", "basis-lz", "--clevel", "2", "--qlevel", "200"],
  normal: ["--format", "R8G8B8_UNORM", "--assign-tf", "linear", "--encode", "uastc", "--uastc-quality", "2", "--uastc-rdo", "--uastc-rdo-l", "1", "--zstd", "18"],
  sky: ["--format", "R8G8B8_SRGB", "--assign-tf", "srgb", "--encode", "uastc", "--uastc-quality", "2", "--uastc-rdo", "--uastc-rdo-l", "0.5", "--zstd", "18"],
};

const scratch = mkdtempSync(join(tmpdir(), "dv-assets-"));
let count = 0;
/** Encodes an image (any format sharp reads) to KTX2 at `width` on its longest edge, with mipmaps. */
async function ktx2(input, kind, width) {
  const png = join(scratch, `${count}.png`);
  const out = join(scratch, `${count++}.ktx2`);
  await sharp(input).resize({ width, height: width, fit: "inside", withoutEnlargement: true }).removeAlpha().png().toFile(png);
  execFileSync("ktx", ["create", ...ENCODE[kind], "--generate-mipmap", png, out], { stdio: ["ignore", "ignore", "inherit"] });
  return readFileSync(out);
}

/** The sky's upper half and a little below the horizon (the ground hides the rest); the site maps it back by elevation, from the same `below`. */
async function sky(source, width, below) {
  // Compressed blocks are 4 pixels square, so the cropped height is a multiple of 4.
  const full = await sharp(source).resize(width, width / 2).png().toBuffer();
  const top = await sharp(full).extract({ left: 0, top: 0, width, height: 4 * Math.round((width / 2) * (0.5 + below) / 4) }).png().toBuffer();
  return ktx2(top, "sky", width);
}

/** A small Radiance HDR for lighting: box-filtered down to `width` × width/2, written uncompressed. */
function light(source, width) {
  const loader = new HDRLoader().setDataType(FloatType);
  const file = readFileSync(source);
  const { width: w, height: h, data } = loader.parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
  const height = width / 2;
  const sx = w / width;
  const sy = h / height;
  const out = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0];
      for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) {
        const k = ((y * sy + j) * w + x * sx + i) * 4;
        for (let c = 0; c < 3; c++) sum[c] += data[k + c];
      }
      const rgb = sum.map((v) => v / (sx * sy));
      const max = Math.max(...rgb);
      const o = (y * width + x) * 4;
      if (max < 1e-32) continue;
      const e = Math.ceil(Math.log2(max));
      const scale = 256 / 2 ** e;
      rgb.forEach((v, c) => (out[o + c] = Math.min(255, Math.floor(v * scale))));
      out[o + 3] = e + 128;
    }
  }
  return Buffer.concat([Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`), out]);
}

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });

/** Per-model clean-up, before compression. */
const PREPARE = {
  /** The skyline becomes separate towers, each standing at its own origin, for the site to place and repeat. Its aircraft flares are dropped. */
  "city-towers/scene.gltf": async (document) => {
    await document.transform(flatten());
    const root = document.getRoot();
    const scene = root.getDefaultScene();
    root.listExtensionsUsed().find((e) => e.extensionName === "KHR_materials_clearcoat")?.dispose();
    const towers = root.listNodes().filter((n) => n.getMesh());
    for (const node of towers) {
      if (/flare/i.test(node.getName())) {
        node.dispose();
        continue;
      }
      const { min, max } = getBounds(node);
      clearNodeTransform(node);
      const base = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
      for (const prim of node.getMesh().listPrimitives()) {
        const position = prim.getAttribute("POSITION");
        const v = [0, 0, 0];
        for (let i = 0; i < position.getCount(); i++) position.setElement(i, position.getElement(i, v).map((c, k) => c - base[k]));
      }
    }
    const kept = root.listNodes().filter((n) => n.getMesh());
    kept.sort((a, b) => getBounds(a).max[1] - getBounds(b).max[1]);
    for (const [i, node] of kept.entries()) {
      node.setName(`tower-${i}`);
      scene.addChild(node);
    }
    for (const node of root.listNodes().filter((n) => !n.getMesh())) node.dispose();
  },
};

async function model(world, entry, tier) {
  const document = await io.read(`assets-src/${entry.source}`);
  await PREPARE[entry.source]?.(document);
  await document.transform(prune(), dedup(), weld());
  // Textures to KTX2: color in sRGB, the rest linear.
  const root = document.getRoot();
  const srgb = new Set(root.listMaterials().flatMap((m) => [m.getBaseColorTexture(), m.getEmissiveTexture()]).filter(Boolean));
  const normals = new Set(root.listMaterials().map((m) => m.getNormalTexture()).filter(Boolean));
  for (const texture of root.listTextures()) {
    const kind = srgb.has(texture) ? "color" : normals.has(texture) ? "normal" : "data";
    texture.setImage(await ktx2(texture.getImage(), kind, entry.width[tier])).setMimeType("image/ktx2");
  }
  document.createExtension(KHRTextureBasisu).setRequired(true);
  await document.transform(meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  return io.writeBinary(document);
}

async function build(world, entry, tier) {
  const source = `assets-src/${entry.source}`;
  const width = entry.width[tier];
  if (entry.kind === "model") return model(world, entry, tier);
  if (entry.kind === "light") return light(source, width);
  if (entry.kind === "sky") return sky(source, width, entry.below);
  return ktx2(source, entry.kind, width);
}

const asked = process.argv.slice(2);
if (asked.includes("cockpit")) await import("./build-cockpit.mjs");
const worlds = asked.length ? asked.filter((w) => w !== "cockpit") : Object.keys(list.worlds);
// The KTX2 decoder the site loads alongside the first world.
mkdirSync("public/basis", { recursive: true });
for (const f of ["basis_transcoder.js", "basis_transcoder.wasm"]) copyFileSync(`node_modules/three/examples/jsm/libs/basis/${f}`, `public/basis/${f}`);

for (const world of worlds) {
  mkdirSync(`public/worlds/${world}`, { recursive: true });
  for (const tier of TIERS) {
    let total = 0;
    for (const entry of list.worlds[world]) {
      const bytes = await build(world, entry, tier);
      writeFileSync(outputPath(world, entry, tier), bytes);
      total += bytes.length;
      console.log(`${outputPath(world, entry, tier)}: ${(bytes.length / 1e6).toFixed(2)} MB`);
    }
    console.log(`${world} (${tier}): ${(total / 1e6).toFixed(2)} MB of ${list.budgets.world[tier] / 1e6} MB\n`);
  }
}
rmSync(scratch, { recursive: true, force: true });
