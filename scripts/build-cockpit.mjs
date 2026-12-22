/**
 * Builds the two web copies of the cockpit from the source download in
 * assets-src/cockpit-wasp (see ASSETS.md). Run: node scripts/build-cockpit.mjs
 *
 * - Drops the model's own screen texture: it carries third-party screensaver
 *   art, and the screens show live instruments drawn by the site instead.
 * - Keeps every part separate, so screens, throttle and stick can be animated.
 * - Compresses meshes (meshopt) and textures (WebP) at two sizes.
 */
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, textureCompress } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";

const SOURCE = "assets-src/cockpit-wasp/scene.gltf";
const OUTPUTS = [
  { file: "public/models/cockpit-high.glb", size: 2048 },
  { file: "public/models/cockpit-low.glb", size: 1024 },
];

await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });

for (const { file, size } of OUTPUTS) {
  const document = await io.read(SOURCE);
  const screens = document.getRoot().listMaterials().find((m) => m.getName() === "displ");
  if (!screens) throw new Error("Screen material 'displ' not found");
  screens.setBaseColorTexture(null).setEmissiveTexture(null);
  await document.transform(
    // Keep texture coordinates on the bare screens: the site draws onto them.
    prune({ keepAttributes: true }),
    dedup(),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [size, size] }),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );
  await io.write(file, document);
  console.log(`${file}: ${document.getRoot().listTextures().length} textures, max ${size}px`);
}
