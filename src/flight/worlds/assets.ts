import { EquirectangularReflectionMapping, type Object3D, PMREMGenerator, RepeatWrapping, type Texture, type WebGLRenderer } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import type { CategoryId } from "@/content/types";
import list from "../assets.json";
import { setWorldReady } from "../holds";

/**
 * Each world's files (src/flight/assets.json), loaded in the background before
 * the ship arrives and freed when it is no longer needed. A world that lists
 * no files is always ready.
 */

/** A set of files: a world's, or space's (the sun, the Milky Way, the asteroids), loaded once the flight starts and kept. */
export type FileSet = CategoryId | "space";

/** Which copy of each file a device loads, chosen once at the start (see quality.ts). */
export type Tier = "phone" | "computer";

type Entry = { name: string; kind: string; width: Record<Tier, number>; below?: number };

export type WorldAssets = {
  textures: Record<string, Texture>;
  models: Record<string, Object3D>;
  /** Image-based light for the world's own materials, from its `light` file. */
  environment: Texture | null;
};

const entries = (world: FileSet): Entry[] => (list.worlds as Record<string, Entry[]>)[world] ?? [];
export const assetEntry = (world: FileSet, name: string) => entries(world).find((e) => e.name === name);
const extensions: Record<string, string> = list.extensions;
const url = (world: FileSet, e: Entry, tier: Tier) =>
  list.files.replace("{world}", world).replace("{name}", e.name).replace("{tier}", tier).replace("{ext}", extensions[e.kind] ?? extensions.other);

const EMPTY: WorldAssets = { textures: {}, models: {}, environment: null };
const ready = new Map<FileSet, WorldAssets>();
const loading = new Set<FileSet>();
const listeners = new Set<() => void>();
let version = 0;
const notify = () => {
  version++;
  listeners.forEach((l) => l());
};

export const subscribeAssets = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const getAssetsVersion = () => version;

/** The world's files, once all have loaded; null until then. */
export function worldAssets(world: FileSet): WorldAssets | null {
  return entries(world).length ? (ready.get(world) ?? null) : EMPTY;
}

let loaders: { ktx2: KTX2Loader; gltf: GLTFLoader; hdr: HDRLoader; pmrem: PMREMGenerator } | null = null;
function loadersFor(gl: WebGLRenderer) {
  if (!loaders) {
    const ktx2 = new KTX2Loader().setTranscoderPath("/basis/").detectSupport(gl);
    loaders = { ktx2, gltf: new GLTFLoader().setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder), hdr: new HDRLoader(), pmrem: new PMREMGenerator(gl) };
  }
  return loaders;
}

/** Starts loading a world's files, if they aren't loaded or loading already. */
export function loadWorld(world: FileSet, tier: Tier, gl: WebGLRenderer) {
  if (ready.has(world) || loading.has(world) || !entries(world).length) return;
  loading.add(world);
  const l = loadersFor(gl);
  const assets: WorldAssets = { textures: {}, models: {}, environment: null };
  const jobs = entries(world).map(async (e) => {
    const file = url(world, e, tier);
    if (e.kind === "model") assets.models[e.name] = (await l.gltf.loadAsync(file)).scene;
    else if (e.kind === "light") {
      const hdr = await l.hdr.loadAsync(file);
      hdr.mapping = EquirectangularReflectionMapping;
      assets.environment = l.pmrem.fromEquirectangular(hdr).texture;
      hdr.dispose();
    } else {
      const texture = await l.ktx2.loadAsync(file);
      // Materials tile; skies and planets wrap around.
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.anisotropy = 8;
      assets.textures[e.name] = texture;
    }
  });
  // A file that fails leaves its part plain; the world still opens rather than holding the ship for ever.
  void Promise.allSettled(jobs).then((results) => {
    for (const r of results) if (r.status === "rejected") console.warn(`A ${world} file did not load`, r.reason);
    if (!loading.delete(world)) return free(assets); // released while loading
    ready.set(world, assets);
    setWorldReady(world, true);
    notify();
  });
}

/** Frees a world's files from graphics memory. */
export function releaseWorld(world: FileSet) {
  loading.delete(world);
  const assets = ready.get(world);
  if (!assets) return;
  ready.delete(world);
  setWorldReady(world, false);
  free(assets);
  notify();
}

/** Every world loaded or on its way. */
export const heldWorlds = () => [...ready.keys(), ...loading];

function free(assets: WorldAssets) {
  Object.values(assets.textures).forEach((t) => t.dispose());
  assets.environment?.dispose();
  for (const scene of Object.values(assets.models)) {
    scene.traverse((o) => {
      const mesh = o as Partial<{ geometry: { dispose(): void }; material: unknown }>;
      mesh.geometry?.dispose();
      for (const m of [mesh.material].flat() as ({ dispose(): void } & Record<string, unknown>)[]) {
        if (!m) continue;
        for (const v of Object.values(m)) if (v && typeof v === "object" && (v as Texture).isTexture) (v as Texture).dispose();
        m.dispose();
      }
    });
  }
}
