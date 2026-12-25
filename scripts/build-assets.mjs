/**
 * Builds the files each world loads, from assets-src/ (see ASSETS.md), as
 * listed in src/flight/assets.json: a phone and a computer copy of each.
 * Run: node scripts/build-assets.mjs [world ...]   (no names: every world)
 *      node scripts/build-assets.mjs cockpit      (the cockpit: build-cockpit.mjs)
 *
 * - Images become KTX2, which stays compressed in graphics memory: BasisLZ for
 *   color and data, UASTC (Zstandard-packed) where blocks would show, for normal
 *   maps.
 * - Models are cleaned up, meshopt-compressed, and their textures become KTX2.
 * Needs the `ktx` tool (KTX-Software 4) on PATH.
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getBounds, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, KHRTextureBasisu } from "@gltf-transform/extensions";
import { clearNodeTransform, dedup, flatten, meshopt, prune, simplifyPrimitive, weld, weldPrimitive } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const list = JSON.parse(readFileSync("src/flight/assets.json", "utf8"));
const TIERS = ["phone", "computer"];
const outputPath = (world, entry, tier) =>
  "public" + list.files.replace("{world}", world).replace("{name}", entry.name).replace("{tier}", tier).replace("{ext}", list.extensions[entry.kind] ?? list.extensions.other);

/** ktx settings per kind: format and encoding. */
const ENCODE = {
  color: ["--format", "R8G8B8_SRGB", "--assign-tf", "srgb", "--encode", "basis-lz", "--clevel", "2", "--qlevel", "200"],
  /** Color with cut-out edges (leaves). */
  cutout: ["--format", "R8G8B8A8_SRGB", "--assign-tf", "srgb", "--encode", "basis-lz", "--clevel", "2", "--qlevel", "200"],
  data: ["--format", "R8G8B8_UNORM", "--assign-tf", "linear", "--encode", "basis-lz", "--clevel", "2", "--qlevel", "200"],
  normal: ["--format", "R8G8B8_UNORM", "--assign-tf", "linear", "--encode", "uastc", "--uastc-quality", "2", "--uastc-rdo", "--uastc-rdo-l", "1", "--zstd", "18"],
};

const scratch = mkdtempSync(join(tmpdir(), "dv-assets-"));
let count = 0;
/**
 * Encodes an image (any format sharp reads) to KTX2 at `width` on its longest
 * edge (both edges rounded to the 4-pixel blocks the formats need), with
 * mipmaps. Options: `brighten` (a multiplier, before compression so dark
 * images keep their steps) and `alpha` (the alpha channel becomes the image).
 */
async function ktx2(input, kind, width, { brighten, alpha } = {}) {
  const png = join(scratch, `${count}.png`);
  const out = join(scratch, `${count++}.ktx2`);
  const meta = await sharp(input).metadata();
  const scale = Math.min(1, width / Math.max(meta.width, meta.height));
  const block = (n) => Math.max(4, Math.round((n * scale) / 4) * 4);
  let image = sharp(input).resize(block(meta.width), block(meta.height), { fit: "fill" });
  if (alpha) image = sharp(await image.extractChannel("alpha").toColourspace("b-w").png().toBuffer()).toColourspace("srgb");
  if (kind !== "cutout") image = image.removeAlpha();
  if (brighten) image = image.linear(brighten, 0);
  await image.png().toFile(png);
  execFileSync("ktx", ["create", ...ENCODE[kind], "--generate-mipmap", png, out], { stdio: ["ignore", "ignore", "inherit"] });
  return readFileSync(out);
}

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });

/**
 * Model clean-up, by the entry's options: `drop` (a pattern of part names to
 * remove), `simplify` (the share of triangles to keep) and `pieces`: "each"
 * makes every part its own piece (sorted by height), "whole" keeps the model
 * as one. Either way each piece is a top-level node named piece-<n>, standing
 * at its own origin (the middle of its base), for the site to place and repeat.
 */
const DROP_EXTENSIONS = ["KHR_materials_clearcoat", "KHR_materials_specular", "KHR_materials_transmission", "KHR_materials_unlit"];
async function prepareModel(document, { drop, simplify, pieces = "whole" }, tier) {
  await document.transform(flatten());
  const root = document.getRoot();
  const scene = root.getDefaultScene();
  // Scans exported unlit become lit stone: no metal, fully rough.
  for (const m of root.listMaterials()) if (m.getExtension("KHR_materials_unlit")) m.setMetallicFactor(0).setRoughnessFactor(1);
  for (const e of root.listExtensionsUsed()) if (DROP_EXTENSIONS.includes(e.extensionName)) e.dispose();
  for (const node of root.listNodes()) if (node.getMesh() && drop && new RegExp(drop, "i").test(node.getName())) node.dispose();
  const parts = root.listNodes().filter((n) => n.getMesh());
  const groups = pieces === "each" ? parts.map((n) => [n]) : [parts];
  const bounds = (nodes) => {
    const all = nodes.map((n) => getBounds(n));
    return { min: [0, 1, 2].map((k) => Math.min(...all.map((b) => b.min[k]))), max: [0, 1, 2].map((k) => Math.max(...all.map((b) => b.max[k]))) };
  };
  const placed = groups.map((nodes) => {
    const { min, max } = bounds(nodes);
    const base = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
    for (const node of nodes) {
      clearNodeTransform(node);
      for (const prim of node.getMesh().listPrimitives()) {
        const position = prim.getAttribute("POSITION");
        const v = [0, 0, 0];
        for (let i = 0; i < position.getCount(); i++) position.setElement(i, position.getElement(i, v).map((c, k) => c - base[k]));
        if (simplify && simplify[tier] < 1) {
          weldPrimitive(prim);
          simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: simplify[tier], error: 0.01 });
        }
      }
    }
    return { nodes, height: max[1] - min[1] };
  });
  placed.sort((a, b) => a.height - b.height);
  for (const [i, { nodes }] of placed.entries()) {
    if (nodes.length === 1) scene.addChild(nodes[0].setName(`piece-${i}`));
    else {
      const piece = document.createNode(`piece-${i}`);
      for (const node of nodes) piece.addChild(node);
      scene.addChild(piece);
    }
  }
  const pieceNodes = new Set(placed.flatMap((p) => p.nodes));
  for (const node of root.listNodes()) if (!node.getMesh() && !/^piece-/.test(node.getName()) && !pieceNodes.has(node)) node.dispose();
}

async function model(world, entry, tier) {
  const document = await io.read(`assets-src/${entry.source}`);
  await prepareModel(document, entry, tier);
  await document.transform(prune(), dedup(), weld());
  // Textures to KTX2: color in sRGB, the rest linear.
  const root = document.getRoot();
  const srgb = new Set(root.listMaterials().flatMap((m) => [m.getBaseColorTexture(), m.getEmissiveTexture()]).filter(Boolean));
  const cutouts = new Set(root.listMaterials().filter((m) => m.getAlphaMode() !== "OPAQUE").map((m) => m.getBaseColorTexture()).filter(Boolean));
  const normals = new Set(root.listMaterials().map((m) => m.getNormalTexture()).filter(Boolean));
  for (const texture of root.listTextures()) {
    const kind = cutouts.has(texture) ? "cutout" : srgb.has(texture) ? "color" : normals.has(texture) ? "normal" : "data";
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
  return ktx2(source, entry.kind, width, entry);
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
