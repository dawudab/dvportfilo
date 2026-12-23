/**
 * Builds the two web copies of the cockpit from two source downloads (see
 * ASSETS.md): the canopy, frame and glass of assets-src/cockpit-wasp, and the
 * dashboard of assets-src/dashboard-sparshgupta.
 * Run: node scripts/build-cockpit.mjs
 *
 * - Drops the canopy model's own console, stick, pedals and screens.
 * - Drops the dashboard's seat, joysticks and side wall, which the pilot never
 *   sees, and paints out the third-party logo on its lower panel.
 * - Gives the dashboard's three screens one blank material and maps them onto
 *   the areas of the site's instrument texture (definition.json).
 * - Darkens the dashboard to the canopy's gunmetal, and its lights to DV mint.
 * - Lowers the canopy's front bar so it sits behind the dashboard.
 * - Simplifies the heaviest dashboard parts, then compresses meshes (meshopt)
 *   and textures (WebP) at two sizes.
 */
import { readFileSync } from "node:fs";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { clearNodeTransform, dedup, flatten, mergeDocuments, meshopt, prune, simplifyPrimitive, textureCompress, unpartition, weldPrimitive } from "@gltf-transform/functions";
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
const DASHBOARD_DROP = /^(StoolBase|StoolDisplay|ChairMain|LeatherPadding|MainControlPanel_CockpitMoreExtras|WallPanel|Plane\.003|ShipMain\.002)/;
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

  // The three screens: one blank material, mapped onto the instrument texture's areas.
  const screenNode = parts(document).find((n) => n.getName().startsWith("CockpitScreens"));
  if (!screenNode) throw new Error("Dashboard screens not found");
  const screen = document.createMaterial(definition.screens.material).setBaseColorFactor([0, 0, 0, 1]).setRoughnessFactor(0.25).setMetallicFactor(0);
  const blank = document.createMaterial("screen-off").setBaseColorFactor([0.01, 0.015, 0.015, 1]).setRoughnessFactor(0.3).setMetallicFactor(0);
  for (const prim of screenNode.getMesh().listPrimitives()) {
    prim.setMaterial(screen);
    const position = prim.getAttribute("POSITION");
    const uv = prim.getAttribute("TEXCOORD_0");
    // The mesh is quads, four vertices each: three screens and the small lamps beside them.
    const quads = [];
    for (let q = 0; q < position.getCount() / 4; q++) {
      const corners = [0, 1, 2, 3].map((k) => position.getElement(q * 4 + k, []));
      const xs = corners.map((c) => c[0]);
      const ys = corners.map((c) => c[1]);
      quads.push({ q, x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)], corners });
    }
    const width = (d) => d.x[1] - d.x[0];
    const screens = quads.filter((d) => width(d) > 0.08).sort((a, b) => width(b) - width(a));
    if (screens.length !== 3) throw new Error(`Expected three dashboard screens, found ${screens.length}`);
    const [center, ...sides] = screens;
    // Looking down +z, the pilot's left is +x.
    const [left, right] = sides.sort((a, b) => b.x[0] - a.x[0]);
    for (const [d, area] of [[center, definition.screens.center], [left, definition.screens.left], [right, definition.screens.right]]) {
      d.corners.forEach((c, k) => {
        // The site draws each area upside down, so the screen's top takes the area's bottom.
        const u = area[0] + (area[2] * (d.x[1] - c[0])) / width(d);
        const v = area[1] + (area[3] * (c[1] - d.y[0])) / (d.y[1] - d.y[0]);
        uv.setElement(d.q * 4 + k, [u, v]);
      });
    }
    // The small lamps take the texture's unused, dark corner.
    for (const d of quads.filter((d) => !screens.includes(d))) for (let k = 0; k < 4; k++) uv.setElement(d.q * 4 + k, [0.99, 0.99]);
  }
  for (const node of parts(document).filter((n) => n.getName().startsWith("ControlPanelExtras_ScreenSELFMADE"))) {
    for (const prim of node.getMesh().listPrimitives()) prim.setMaterial(blank);
  }

  // Parts without textures need no texture coordinates; only the screens keep them, for the site to draw on.
  document.getRoot().listMaterials().find((m) => m.getName() === "Old_White_Metal.005")?.setNormalTexture(null);
  for (const node of parts(document)) {
    for (const prim of node.getMesh().listPrimitives()) {
      const material = prim.getMaterial();
      if (material !== screen && !textured(material)) prim.setAttribute("TEXCOORD_0", null);
    }
  }

  // The dashboard's own controls: a backlit key for each, along the console's front lip.
  const keyMaterial = document.createMaterial("key").setBaseColorFactor([0.06, 0.07, 0.075, 1]).setMetallicFactor(0.3).setRoughnessFactor(0.5);
  const keys = definition.keys;
  const keyHeight = keys.y[1] - keys.y[0];
  for (const [name, [x, width]] of Object.entries(keys.at)) {
    const mesh = document.createMesh(`key-${name}`).addPrimitive(keyPrimitive(document, keyMaterial, width, keyHeight, keys.depth));
    scene.addChild(document.createNode(`key-${name}`).setMesh(mesh).setTranslation([x, (keys.y[0] + keys.y[1]) / 2, keys.z]).setExtras({ dashboard: true }));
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
    // Keep texture coordinates on the bare screens: the site draws onto them.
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
  const indices = prim.getIndices();
  const inside = (i) => {
    const p = position.getElement(i, []);
    return boxes.some(([min, max]) => p.every((v, k) => v >= min[k] && v <= max[k]));
  };
  const kept = [];
  for (let t = 0; t < indices.getCount(); t += 3) {
    const tri = [indices.getScalar(t), indices.getScalar(t + 1), indices.getScalar(t + 2)];
    if (!tri.every(inside)) kept.push(...tri);
  }
  indices.setArray(new Uint32Array(kept));
}

/** A key: a box whose face looks toward the pilot (-z), set slightly into the lip behind it, flat-shaded. */
function keyPrimitive(document, material, width, height, depth) {
  const [x, y] = [width / 2, height / 2];
  const [front, back] = [-depth, 0.002];
  // Each face: its four corners, counter-clockwise seen from outside, and its outward direction.
  const faces = [
    [[[-x, -y, front], [-x, y, front], [x, y, front], [x, -y, front]], [0, 0, -1]],
    [[[-x, y, front], [-x, y, back], [x, y, back], [x, y, front]], [0, 1, 0]],
    [[[-x, -y, front], [x, -y, front], [x, -y, back], [-x, -y, back]], [0, -1, 0]],
    [[[x, -y, front], [x, y, front], [x, y, back], [x, -y, back]], [1, 0, 0]],
    [[[-x, -y, front], [-x, -y, back], [-x, y, back], [-x, y, front]], [-1, 0, 0]],
  ];
  const positions = [];
  const normals = [];
  for (const [q, n] of faces) {
    for (const corner of [q[0], q[1], q[2], q[0], q[2], q[3]]) {
      positions.push(...corner);
      normals.push(...n);
    }
  }
  const accessor = (array) => document.createAccessor().setType("VEC3").setArray(new Float32Array(array));
  return document.createPrimitive().setAttribute("POSITION", accessor(positions)).setAttribute("NORMAL", accessor(normals)).setMaterial(material);
}

for (const { file, size } of OUTPUTS) {
  const document = await build(size);
  await io.write(file, document);
  const triangles = parts(document).reduce((n, node) => n + node.getMesh().listPrimitives().reduce((m, p) => m + (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) / 3, 0), 0);
  console.log(`${file}: ${Math.round(triangles / 1000)}k triangles, ${document.getRoot().listTextures().length} textures, max ${size}px`);
}
