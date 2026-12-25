/**
 * Builds the two web copies of the cockpit from two source downloads (see
 * ASSETS.md): the canopy, frame and glass of assets-src/cockpit-wasp, and the
 * dashboard of assets-src/dashboard-sparshgupta.
 * Run: node scripts/build-cockpit.mjs
 *
 * - Drops the canopy model's own console, stick, pedals and screens.
 * - Drops the dashboard's seat, joysticks and side wall, which the pilot never
 *   sees, and its screens, which the site's own console stands in front of
 *   (src/flight/cockpit/Console.tsx). Paints out the third-party logo on its
 *   lower panel.
 * - Cuts away the part of the dashboard where the site's console stands.
 * - Darkens the dashboard to the canopy's gunmetal, and its lights to DV mint.
 * - Lowers the canopy's front bar so it sits behind the dashboard.
 * - Simplifies the heaviest dashboard parts, then compresses meshes (meshopt)
 *   and textures (WebP) at two sizes.
 */
import { readFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { clearNodeTransform, compactPrimitive, dedup, flatten, mergeDocuments, meshopt, prune, simplifyPrimitive, textureCompress, unpartition, weldPrimitive } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const CANOPY = "assets-src/cockpit-wasp/scene.gltf";
const DASHBOARD = "assets-src/dashboard-sparshgupta/scene.gltf";
const definition = JSON.parse(readFileSync("src/flight/cockpit/definition.json", "utf8"));
const OUTPUTS = [
  { file: "public/models/cockpit-high.glb", size: 2048 },
  { file: "public/models/cockpit-low.glb", size: 1024 },
];

/** Canopy parts replaced by the dashboard. */
const CANOPY_DROP = /^(monitors|throttle|steering|pedal_|placards)/;
/** Dashboard parts the pilot never sees. */
const DASHBOARD_DROP = /^(StoolBase|StoolDisplay|ChairMain|LeatherPadding|MainControlPanel_CockpitMoreExtras|WallPanel|Plane\.003|ShipMain\.002|CockpitScreens)/;
/** Dashboard parts heavy enough to simplify, and how far. */
const SIMPLIFY = { "Keyboard.001_Piano": 0.12, ControlPanelExtras_BLACK: 0.15, "ControlPanelExtras_Old White": 0.15, "ControlPanelExtras_Translucent": 0.2 };
/** Dashboard colors, multiplied, to sit with the canopy's worn gunmetal. */
const DARKEN = { "CockpitMainBody.001": 0.42, "CockpitPanels.001": 0.38, "Old_White_Metal.005": 0.4, "Material.024": 0.3, "Metal_04.002": 0.4 };
/** Where the logo sits in the lower panel's texture, as fractions: [left, top, width, height]. */
const LOGO = { material: "CockpitPanels.001", area: [0.13, 0.64, 0.19, 0.18] };
/** Pieces merged into bigger parts, cut out by boxes (built-model space): joystick brackets left on the dashboard, and the canopy model's old console and nose, which show past the dashboard when the pilot leans in. */
const CUT = [
  { part: "ControlPanelExtras_Old White Metal", boxes: [[[0.16, 2.95, -1.51], [0.22, 3.05, -1.43]], [[-0.22, 2.95, -1.51], [-0.16, 3.05, -1.43]]] },
  { part: "center_center", boxes: [[[-0.4, 1.5, -1.2], [0.4, 2.98, 1]]] },
  { part: "cockpit_cockpit", boxes: [[[-0.45, 1.5, -0.3], [0.45, 2.45, 1]]] },
];
/** What stands on the dashboard's desk where the site's console goes, cut away: any triangle centered in this box. */
const CONSOLE_SPACE = [[-0.36, 2.862, -2], [0.36, 3.12, -1.335]];
/** The front bar: how far it drops (meters), and the region that moves. */
const BAR = { drop: 0.2, z: [-1.05, -0.6], y: [2.6, 2.9] };

const MINT = [0x9c / 255, 0xe8 / 255, 0xdd / 255];
const smooth = (a, b, x) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};

await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });

const textured = (m) => m && [m.getBaseColorTexture(), m.getNormalTexture(), m.getEmissiveTexture(), m.getMetallicRoughnessTexture(), m.getOcclusionTexture()].some(Boolean);

/** Every part of a document, by its node's name. */
const parts = (document) => document.getRoot().listNodes().filter((n) => n.getMesh());

async function build(size) {
  const document = await io.read(CANOPY);
  const dashboard = await io.read(DASHBOARD);
  for (const [doc, drop] of [[document, CANOPY_DROP], [dashboard, DASHBOARD_DROP]]) {
    for (const node of parts(doc)) if (drop.test(node.getName())) node.dispose();
  }

  const canopy = new Set(parts(document).map((n) => n.getName()));

  // Place the dashboard with its eye point at the pilot's.
  const { scale, sourceEye } = definition.dashboard;
  const scene = document.getRoot().getDefaultScene();
  mergeDocuments(document, dashboard);
  const holder = document.createNode("Dashboard").setScale([scale, scale, scale]);
  holder.setTranslation(definition.eye.map((e, i) => e - scale * sourceEye[i]));
  for (const other of document.getRoot().listScenes().filter((s) => s !== scene)) {
    for (const child of other.listChildren()) holder.addChild(child);
    other.dispose();
  }
  scene.addChild(holder);
  // Marked so the site can hide the dashboard on phones, which show only the canopy (three.js reads extras as userData).
  holder.traverse((node) => node.setExtras({ ...node.getExtras(), dashboard: true }));

  // Bake every transform, so positions below are in the built model's space.
  await document.transform(flatten());
  for (const node of parts(document)) clearNodeTransform(node);

  for (const node of parts(document)) {
    const name = node.getName();
    for (const prim of node.getMesh().listPrimitives()) {
      // No material here uses a second texture-coordinate set or vertex colors.
      for (const semantic of prim.listSemantics()) if (/^(TEXCOORD_[1-9]|COLOR_|TANGENT)/.test(semantic)) prim.setAttribute(semantic, null);
      const ratio = Object.entries(SIMPLIFY).find(([k]) => name.startsWith(k))?.[1];
      if (ratio) {
        weldPrimitive(prim);
        simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio, error: 0.02, lockBorder: false });
      }
      for (const cut of CUT) if (name.startsWith(cut.part)) cutBoxes(prim, cut.boxes);
      if (!canopy.has(name)) cutCentered(prim, CONSOLE_SPACE);
      if (!prim.getIndices().getCount()) {
        prim.dispose();
        continue;
      }
      compactPrimitive(prim);
      // The canopy's front bar drops behind the dashboard; the frame bends smoothly to it.
      if (canopy.has(name)) {
        const position = prim.getAttribute("POSITION");
        const v = [0, 0, 0];
        for (let i = 0; i < position.getCount(); i++) {
          position.getElement(i, v);
          v[1] -= BAR.drop * smooth(BAR.z[0], BAR.z[1], v[2]) * smooth(BAR.y[0], BAR.y[1], v[1]);
          position.setElement(i, v);
        }
      }
    }
  }

  const blank = document.createMaterial("screen-off").setBaseColorFactor([0.01, 0.015, 0.015, 1]).setRoughnessFactor(0.3).setMetallicFactor(0);
  for (const node of parts(document).filter((n) => n.getName().startsWith("ControlPanelExtras_ScreenSELFMADE"))) {
    for (const prim of node.getMesh().listPrimitives()) prim.setMaterial(blank);
  }

  // Parts wholly cut away.
  for (const node of parts(document)) if (!node.getMesh().listPrimitives().length) node.dispose();

  // Parts without textures need no texture coordinates.
  document.getRoot().listMaterials().find((m) => m.getName() === "Old_White_Metal.005")?.setNormalTexture(null);
  for (const node of parts(document)) {
    for (const prim of node.getMesh().listPrimitives()) {
      const material = prim.getMaterial();
      if (!textured(material)) prim.setAttribute("TEXCOORD_0", null);
    }
  }

  // Colors and lights.
  for (const material of document.getRoot().listMaterials()) {
    const name = material.getName();
    const darken = DARKEN[name];
    if (darken) material.setBaseColorFactor(material.getBaseColorFactor().map((c, i) => (i < 3 ? c * darken : c)));
    if (/^Translucent_Plastic|^Material\.008$/.test(name)) {
      material.setBaseColorFactor([0.03, 0.08, 0.075, 1]).setEmissiveFactor(MINT.map((c) => c * 0.35));
    }
  }

  // Paint out the logo on the lower panel.
  const panel = document.getRoot().listMaterials().find((m) => m.getName() === LOGO.material);
  const panelTexture = panel?.getBaseColorTexture();
  if (!panelTexture) throw new Error(`${LOGO.material} texture not found`);
  const image = sharp(panelTexture.getImage());
  const { width, height } = await image.metadata();
  const [lx, ly, lw, lh] = LOGO.area;
  const { data } = await sharp(panelTexture.getImage()).extract({ left: Math.round((lx + lw + 0.05) * width), top: Math.round((ly + lh / 2) * height), width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
  const patch = { create: { width: Math.round(lw * width), height: Math.round(lh * height), channels: 3, background: { r: data[0], g: data[1], b: data[2] } } };
  panelTexture.setImage(await image.composite([{ input: patch, left: Math.round(lx * width), top: Math.round(ly * height) }]).png().toBuffer()).setMimeType("image/png");

  await document.transform(
    prune({ keepAttributes: true }),
    dedup(),
    unpartition(),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [size, size] }),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );
  return document;
}

/** Removes every triangle that lies wholly inside one of the boxes. */
function cutBoxes(prim, boxes) {
  const position = prim.getAttribute("POSITION");
  const inside = (i) => {
    const p = position.getElement(i, []);
    return boxes.some(([min, max]) => p.every((v, k) => v >= min[k] && v <= max[k]));
  };
  removeTriangles(prim, (tri) => tri.every(inside));
}

/** Removes every triangle whose center is inside the box. */
function cutCentered(prim, [min, max]) {
  const position = prim.getAttribute("POSITION");
  removeTriangles(prim, (tri) => {
    const corners = tri.map((i) => position.getElement(i, []));
    return min.every((low, k) => {
      const center = (corners[0][k] + corners[1][k] + corners[2][k]) / 3;
      return center >= low && center <= max[k];
    });
  });
}

function removeTriangles(prim, drop) {
  const indices = prim.getIndices();
  const kept = [];
  for (let t = 0; t < indices.getCount(); t += 3) {
    const tri = [indices.getScalar(t), indices.getScalar(t + 1), indices.getScalar(t + 2)];
    if (!drop(tri)) kept.push(...tri);
  }
  indices.setArray(new Uint32Array(kept));
}

for (const { file, size } of OUTPUTS) {
  const document = await build(size);
  await io.write(file, document);
  const triangles = parts(document).reduce((n, node) => n + node.getMesh().listPrimitives().reduce((m, p) => m + (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) / 3, 0), 0);
  console.log(`${file}: ${Math.round(triangles / 1000)}k triangles, ${document.getRoot().listTextures().length} textures, max ${size}px`);
}
