import { CLOSE_RANGE_OUT, MAX_SHARP_BODIES, PHOTO_RANGE_OUT, type SharpMode, bodyDistances, sharpBodiesFor, sharpBodiesToFree, wantsSharp } from '../lib/sharp-people';
import { markSharedGeometry, markSharedTexture } from './builder-utils';
import { personBodyName } from './people-model';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/**
 * Sharper people up close (#1208; when, in lib/sharp-people.ts). A sharp
 * body (assets/people-rb-sharp-<body>.glb: the unsimplified mesh, 1024 px
 * maps) is fetched on demand, never precached, one file per body. A person
 * drawn with the light body keeps its skeleton, mixer, face and props: only
 * each part's geometry, colour map and inverse bind matrices are swapped
 * (the build checks that both levels skin to the same joints in the same
 * order), so pose, clip, clip time and face carry over within the frame,
 * and the material, so its shader program, stays the same. Softening puts
 * the light ones back; a freed body gives back its buffers and textures.
 * At most `MAX_SHARP_BODIES` are held, worn or not (lib/sharp-people).
 */

/** The sharp files, one per body. Literal URLs: webpack emits each with a content hash. */
const SHARP_URLS: Readonly<Record<string, () => string>> = {
  female: () => new URL('../assets/people-rb-sharp-female.glb', import.meta.url).href,
  male: () => new URL('../assets/people-rb-sharp-male.glb', import.meta.url).href,
  female2: () => new URL('../assets/people-rb-sharp-female2.glb', import.meta.url).href,
  male2: () => new URL('../assets/people-rb-sharp-male2.glb', import.meta.url).href,
  female3: () => new URL('../assets/people-rb-sharp-female3.glb', import.meta.url).href,
  male3: () => new URL('../assets/people-rb-sharp-male3.glb', import.meta.url).href,
  female4: () => new URL('../assets/people-rb-sharp-female4.glb', import.meta.url).href,
  male4: () => new URL('../assets/people-rb-sharp-male4.glb', import.meta.url).href,
};

/** Whether `body` has a sharp file. */
export function hasSharpBody(body: string): boolean {
  return Object.hasOwn(SHARP_URLS, body);
}

/** One part of a body (head, cut-outs, body), named by its material. */
interface SharpPart {
  geometry: ThreeNS.BufferGeometry;
  map: ThreeNS.Texture | null;
  boneInverses: ThreeNS.Matrix4[];
}

export interface SharpBody {
  name: string;
  parts: ReadonlyMap<string, SharpPart>;
  /** The loaded scene, kept for its skeletons' disposal. */
  scene: ThreeNS.Object3D;
}

/**
 * A sharp body from its file's scene: each skinned part by its material's
 * name. The geometry and maps are shared by every person wearing it, so a
 * person's disposal leaves them (`freeSharpBody` frees them). Exposed for tests.
 */
export function sharpBodyFrom(name: string, scene: ThreeNS.Object3D): SharpBody {
  const parts = new Map<string, SharpPart>();
  scene.traverse((node) => {
    const mesh = node as ThreeNS.SkinnedMesh;
    if (!mesh.isSkinnedMesh || Array.isArray(mesh.material)) return;
    const map = (mesh.material as ThreeNS.MeshStandardMaterial).map ?? null;
    markSharedGeometry(mesh.geometry);
    if (map) markSharedTexture(map);
    parts.set(mesh.material.name, { geometry: mesh.geometry, map, boneInverses: mesh.skeleton.boneInverses });
  });
  return { name, parts, scene };
}

/** What a sharpened part wore before. A WeakMap, never userData (the GLB writes userData). */
interface LightPart {
  geometry: ThreeNS.BufferGeometry;
  map: ThreeNS.Texture | null;
  boneInverses: ThreeNS.Matrix4[];
}
const lightParts = new WeakMap<ThreeNS.SkinnedMesh, LightPart>();
const sharpRoots = new WeakMap<ThreeNS.Object3D, SharpBody>();

/** The skinned parts of a person, with one material each. */
function partsOf(root: ThreeNS.Object3D): ThreeNS.SkinnedMesh[] {
  const parts: ThreeNS.SkinnedMesh[] = [];
  root.traverse((node) => {
    const mesh = node as ThreeNS.SkinnedMesh;
    if (mesh.isSkinnedMesh && !Array.isArray(mesh.material)) parts.push(mesh);
  });
  return parts;
}

/**
 * Dress a person (`clonePerson`'s root) in `sharp`, in place. False, and
 * nothing changed, when a part has no sharp match (another body's file) or
 * the person already wears it.
 */
export function sharpenPerson(root: ThreeNS.Object3D, sharp: SharpBody): boolean {
  if (sharpRoots.get(root) === sharp) return false;
  if (sharpRoots.has(root)) softenPerson(root);
  const parts = partsOf(root);
  const matched = parts.map((mesh) => sharp.parts.get((mesh.material as ThreeNS.Material).name));
  const fits = (part: SharpPart | undefined, i: number) => part !== undefined && part.boneInverses.length === parts[i]!.skeleton.bones.length;
  if (parts.length === 0 || !matched.every(fits)) return false;
  parts.forEach((mesh, i) => {
    const part = matched[i]!;
    const material = mesh.material as ThreeNS.MeshStandardMaterial;
    lightParts.set(mesh, { geometry: mesh.geometry, map: material.map, boneInverses: mesh.skeleton.boneInverses });
    mesh.geometry = part.geometry;
    // The same slot filled, so the shader program stays.
    if (material.map && part.map) material.map = part.map;
    mesh.skeleton.boneInverses = part.boneInverses;
  });
  sharpRoots.set(root, sharp);
  return true;
}

/** Put a sharpened person back in its light body; false when it wasn't sharp. */
export function softenPerson(root: ThreeNS.Object3D): boolean {
  if (!sharpRoots.has(root)) return false;
  for (const mesh of partsOf(root)) {
    const light = lightParts.get(mesh);
    if (!light) continue;
    mesh.geometry = light.geometry;
    (mesh.material as ThreeNS.MeshStandardMaterial).map = light.map;
    mesh.skeleton.boneInverses = light.boneInverses;
    lightParts.delete(mesh);
  }
  sharpRoots.delete(root);
  return true;
}

/** The sharp body a person wears, if any. */
export function sharpBodyOf(root: ThreeNS.Object3D): SharpBody | null {
  return sharpRoots.get(root) ?? null;
}

/** Free a sharp body's buffers, textures and skeletons. Nobody may still wear it. */
export function freeSharpBody(sharp: SharpBody): void {
  const textures = new Set<ThreeNS.Texture>();
  for (const part of sharp.parts.values()) {
    part.geometry.dispose();
    if (part.map) textures.add(part.map);
  }
  for (const texture of textures) {
    texture.dispose();
    // GLTFLoader decodes to an ImageBitmap: give its memory back now, not at the next GC.
    const image = texture.image as { close?: () => void } | null;
    image?.close?.();
  }
  sharp.scene.traverse((node) => {
    const mesh = node as ThreeNS.SkinnedMesh;
    if (mesh.isSkinnedMesh) mesh.skeleton.dispose();
  });
}

/** Fetch and parse one sharp body; null when it has no file or the load fails. */
export async function loadSharpBody(name: string): Promise<SharpBody | null> {
  if (!hasSharpBody(name)) return null;
  try {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
    const started = performance.now();
    const gltf = await new GLTFLoader().loadAsync(SHARP_URLS[name]!());
    performance.measure(`people-sharp-load:${name}`, { start: started });
    return sharpBodyFrom(name, gltf.scene);
  } catch (error) {
    console.warn(`The sharp ${name} body failed to load; the light one stays.`, error);
    return null;
  }
}

export interface SharpPeopleOptions {
  THREE: ThreeModule;
  /** Upload a texture ahead of the swap (`renderer.initTexture`), so the swap's frame doesn't. */
  prepare?: (texture: ThreeNS.Texture) => void;
  /** The loader (tests pass their own). */
  load?: (name: string) => Promise<SharpBody | null>;
}

/** How a capture under way looks over the people (#1208 review). */
export interface SharpStepOptions {
  /** A 360° panorama: every direction is in view, measured from `from` (the panorama's eye) when given. */
  anyDirection?: boolean;
  from?: { x: number; y: number; z: number };
  /** A clip being recorded: nobody swaps, so no frame catches one. */
  frozen?: boolean;
}

export interface SharpPeople {
  /**
   * Look over the people drawn in `scene` from `camera`: sharpen those
   * `mode` wants, soften the rest, fetch what's missing and free what has
   * lingered unworn or is over the cap. `now` in seconds. True when
   * anything swapped (a repaint).
   */
  step(scene: ThreeNS.Object3D, camera: ThreeNS.Camera, mode: SharpMode, now: number, options?: SharpStepOptions): boolean;
  /** Soften everyone and free every sharp body; later loads are freed as they land. True when anything swapped. */
  release(): boolean;
  /** True when, as of the last step, a body the people in view should wear is still loading. */
  waiting(): boolean;
  /** The sharp bodies held now, those still loading, and how many people wear one. */
  stats(): { loaded: string[]; pending: string[]; worn: number };
}

/** A person's chest, this far over its feet, is what the camera's distance and view are measured to. */
const CHEST = 0.9;
const VIEW_RADIUS = 1;

export function createSharpPeople({ THREE, prepare, load = loadSharpBody }: SharpPeopleOptions): SharpPeople {
  const loaded = new Map<string, SharpBody>();
  const pending = new Set<string>();
  const failed = new Set<string>();
  const unwornSince = new Map<string, number>();
  const worn = new Map<ThreeNS.Object3D, string>();
  let released = false;
  let waiting = false;
  const frustum = new THREE.Frustum();
  const matrix = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  const eye = new THREE.Vector3();

  const request = (name: string) => {
    if (pending.has(name) || failed.has(name) || loaded.has(name)) return;
    pending.add(name);
    void load(name).then((sharp) => {
      pending.delete(name);
      if (!sharp) {
        failed.add(name);
        return;
      }
      if (released) {
        freeSharpBody(sharp);
        return;
      }
      if (prepare) for (const part of sharp.parts.values()) if (part.map) prepare(part.map);
      loaded.set(name, sharp);
    });
  };

  const free = (name: string) => {
    freeSharpBody(loaded.get(name)!);
    loaded.delete(name);
    unwornSince.delete(name);
  };

  const softenAll = () => {
    let changed = false;
    for (const root of worn.keys()) changed = softenPerson(root) || changed;
    worn.clear();
    return changed;
  };

  return {
    step(scene, camera, mode, now, options = {}) {
      if (mode === null) {
        const changed = softenAll();
        for (const sharp of loaded.values()) freeSharpBody(sharp);
        loaded.clear();
        unwornSince.clear();
        waiting = false;
        return changed;
      }
      // A clip being recorded: nothing swaps until it ends.
      if (options.frozen) return false;
      camera.updateMatrixWorld();
      camera.getWorldPosition(eye);
      if (options.from) eye.set(options.from.x, options.from.y, options.from.z);
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(matrix);
      const reach = Math.max(CLOSE_RANGE_OUT, PHOTO_RANGE_OUT) + CHEST;
      const candidates: Array<{ root: ThreeNS.Object3D; body: string; distance: number }> = [];
      scene.traverseVisible((node) => {
        const body = personBodyName(node);
        if (body === undefined || !hasSharpBody(body)) return;
        node.getWorldPosition(sphere.center);
        sphere.center.y += CHEST;
        sphere.radius = VIEW_RADIUS;
        const distance = sphere.center.distanceTo(eye);
        if (distance > reach) return;
        const inView = options.anyDirection === true || frustum.intersectsSphere(sphere);
        if (wantsSharp(mode, distance, inView, worn.has(node))) candidates.push({ root: node, body, distance });
      });
      const distances = bodyDistances(candidates);
      const allowed = sharpBodiesFor(candidates, new Set(worn.values()));
      // A body pushed out at the cap stays worn until what replaces it is in; then both swap in one step.
      const missing = [...allowed].filter((body) => !loaded.has(body) && !failed.has(body));
      const ready = missing.length === 0;
      waiting = !ready;
      const wanted = new Map(candidates.filter(({ body }) => allowed.has(body)).map(({ root, body }) => [root, body]));
      const inRange = new Set(candidates.map(({ root }) => root));
      let changed = false;
      for (const [root] of [...worn]) {
        if (wanted.has(root) || (!ready && inRange.has(root))) continue;
        changed = softenPerson(root) || changed;
        worn.delete(root);
      }
      const wornBodies = new Set(worn.values());
      for (const name of loaded.keys()) {
        if (wornBodies.has(name)) unwornSince.delete(name);
        else if (!unwornSince.has(name)) unwornSince.set(name, now);
      }
      // The cap is on bodies held, worn or not: free the unworn furthest away to make room.
      for (const name of sharpBodiesToFree(loaded.keys(), wornBodies, unwornSince, now, mode, distances, MAX_SHARP_BODIES - pending.size)) free(name);
      // Fetch the nearest missing bodies into the room left: the cap, plus one in flight while a
      // worn body waits for it.
      missing.sort((a, b) => (distances.get(a) ?? 0) - (distances.get(b) ?? 0));
      for (const body of missing) {
        if (pending.has(body)) continue;
        if (loaded.size + pending.size >= MAX_SHARP_BODIES + 1) {
          const spare = [...loaded.keys()].filter((name) => !wornBodies.has(name) && !allowed.has(name));
          if (spare.length === 0) break;
          spare.sort((a, b) => (distances.get(b) ?? Number.POSITIVE_INFINITY) - (distances.get(a) ?? Number.POSITIVE_INFINITY));
          free(spare[0]!);
        }
        request(body);
      }
      const started = performance.now();
      let swapped = 0;
      for (const [root, body] of wanted) {
        if (worn.has(root)) continue;
        const sharp = loaded.get(body);
        if (!sharp) continue;
        if (sharpenPerson(root, sharp)) {
          worn.set(root, body);
          swapped += 1;
        }
      }
      if (swapped > 0) {
        performance.measure('people-sharp-swap', { start: started });
        changed = true;
      }
      return changed;
    },
    release() {
      released = true;
      waiting = false;
      const changed = softenAll();
      for (const sharp of loaded.values()) freeSharpBody(sharp);
      loaded.clear();
      unwornSince.clear();
      return changed;
    },
    waiting() {
      return waiting;
    },
    stats() {
      return { loaded: [...loaded.keys()], pending: [...pending], worn: worn.size };
    },
  };
}
