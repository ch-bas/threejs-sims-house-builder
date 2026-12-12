import { BODY_NAMES, type BodyName, PERSON_MEASURES, type PersonMeasures } from '../lib/person-measures';
import { markSharedGeometry, markSharedTexture } from './builder-utils';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/**
 * The people: two Microsoft Rocketbox avatars (MIT), a woman and a man, one
 * scene each in assets/people-rb.glb with their own clips. The procedural
 * figure in builders/human-figure.ts stays the fallback: it renders until
 * the model loads, and for good if it fails. See assets/README.md for
 * provenance and how the file is rebuilt (scripts/build-people-rocketbox.mjs).
 *
 * The clips the app plays, by the names the build gives them. Rocketbox has
 * no dance (the wave stands in, played once), no seated talk and no lying
 * pose: a sleeper sits on the bed.
 */
export const PEOPLE_CLIPS = {
  idle: 'idle',
  talk: 'talk',
  walk: 'walk',
  wave: 'wave',
  interact: 'interact',
  pickUp: 'pickUp',
  sitDown: 'sitDown',
  sitIdle: 'sitIdle',
  standUp: 'standUp',
} as const;

/** One body: its scene, its clips and its measures (lib/person-measures, at 1.75 m). */
export interface PersonBody extends PersonMeasures {
  name: BodyName;
  scene: ThreeNS.Group;
  animations: ThreeNS.AnimationClip[];
  /** Standing height of the model in its own units (feet at y = 0). */
  height: number;
  /** SkeletonUtils.clone — kept here so cloning stays synchronous. */
  cloneSkinned: (source: ThreeNS.Object3D) => ThreeNS.Object3D;
}

export interface PeopleModel {
  /** The woman, then the man. */
  bodies: readonly PersonBody[];
}

export interface PersonOptions {
  opacity?: number;
  /** Placed people overlapping something glow red, like other furniture. */
  collision?: boolean;
}

let model: PeopleModel | null = null;
let pending: Promise<PeopleModel | null> | null = null;
let failed = false;

export function getPeopleModel(): PeopleModel | null {
  return model;
}

/**
 * Load people-rb.glb once. Resolves null (and never retries) on failure so
 * callers simply keep the procedural figure.
 */
export function loadPeopleModel(THREE: ThreeModule): Promise<PeopleModel | null> {
  if (model) return Promise.resolve(model);
  if (failed) return Promise.resolve(null);
  if (!pending) {
    pending = (async () => {
      try {
        const [{ GLTFLoader }, SkeletonUtils] = await Promise.all([
          import('three/examples/jsm/loaders/GLTFLoader.js'),
          import('three/examples/jsm/utils/SkeletonUtils.js'),
        ]);
        // webpack emits the file with a content hash and applies the Pages
        // assetPrefix, so this URL is right in dev and on GitHub Pages.
        const url = new URL('../assets/people-rb.glb', import.meta.url).href;
        const gltf = await new GLTFLoader().loadAsync(url);
        model = preparePeopleModel(THREE, gltf.scenes, gltf.animations, SkeletonUtils.clone);
        return model;
      } catch (error) {
        failed = true;
        console.warn('People model failed to load; keeping the procedural figure.', error);
        return null;
      } finally {
        pending = null;
      }
    })();
  }
  return pending;
}

/** Tests only: install (or clear) the cached model without fetching it. */
export function setPeopleModelForTests(next: PeopleModel | null): void {
  model = next;
  failed = false;
  pending = null;
}

/**
 * The rigs use the same bone names, and GLTFLoader keeps every name in a
 * file unique: whichever body loads second gets `Bip01_Pelvis_1` and so on.
 * Give them back their own names (the clip tracks too), so every body and
 * everything exported from them name their bones alike. A `<base>_<n>` name
 * is restored when another body has `<base>` (or a suffixed copy of it) and
 * its own scene doesn't, whatever order the bodies come in.
 */
function restoreNames(scene: ThreeNS.Object3D, clips: readonly ThreeNS.AnimationClip[], elsewhere: ReadonlySet<string>): void {
  const own = new Set<string>();
  scene.traverse((node) => {
    if (node !== scene) own.add(node.name);
  });
  const renamed = new Map<string, string>();
  scene.traverse((node) => {
    const base = suffixBase(node.name);
    if (base === null || node === scene || own.has(base) || !elsewhere.has(base)) return;
    renamed.set(node.name, base);
    node.name = base;
  });
  for (const clip of clips) {
    for (const track of clip.tracks) {
      const dot = track.name.lastIndexOf('.');
      const original = renamed.get(track.name.slice(0, dot));
      if (original) track.name = original + track.name.slice(dot);
    }
  }
}

/** `Bip01_Pelvis` for `Bip01_Pelvis_1`; null for a name with no `_<n>` suffix. */
function suffixBase(name: string): string | null {
  const match = /^(.*)_\d+$/.exec(name);
  return match ? match[1]! : null;
}

/** Every node name under the scenes but `except`, with and without a `_<n>` suffix. */
function namesBesides(scenes: readonly ThreeNS.Object3D[], except: ThreeNS.Object3D): Set<string> {
  const names = new Set<string>();
  for (const scene of scenes) {
    if (scene === except) continue;
    scene.traverse((node) => {
      if (node === scene) return;
      names.add(node.name);
      const base = suffixBase(node.name);
      if (base !== null) names.add(base);
    });
  }
  return names;
}

/**
 * people-rb.glb's clips are named `<body>/<clip>`: each body gets its own,
 * without the prefix.
 */
function bodyClips(animations: readonly ThreeNS.AnimationClip[], body: BodyName): ThreeNS.AnimationClip[] {
  const clips: ThreeNS.AnimationClip[] = [];
  for (const clip of animations) {
    const [owner, name] = clip.name.split('/');
    if (owner !== body || !name) continue;
    clip.name = name;
    clips.push(clip);
  }
  return clips;
}

/**
 * The bodies, one scene each, wearing their own clothes and textures. The
 * geometry and textures are shared by every person (each person's
 * materials are its own copies), so they are flagged shared and freed by
 * `releasePeopleGeometry`. The hair and lashes card blends; its alpha test
 * keeps the cut-out out of the shadow map's quads. Exposed for tests,
 * which parse the GLB from disk instead of fetching it.
 */
export function preparePeopleModel(
  THREE: ThreeModule,
  scenes: readonly ThreeNS.Group[],
  animations: readonly ThreeNS.AnimationClip[],
  cloneSkinned: (source: ThreeNS.Object3D) => ThreeNS.Object3D
): PeopleModel {
  const bodyScenes = scenes.filter((scene) => (BODY_NAMES as readonly string[]).includes(scene.name));
  const elsewhere = new Map(bodyScenes.map((scene) => [scene, namesBesides(bodyScenes, scene)]));
  const bodies = BODY_NAMES.flatMap((name) => {
    const scene = bodyScenes.find((candidate) => candidate.name === name);
    if (!scene) return [];
    const clips = bodyClips(animations, name);
    restoreNames(scene, clips, elsewhere.get(scene)!);
    scene.traverse((node) => {
      const mesh = node as ThreeNS.Mesh;
      if (!mesh.isMesh) return;
      markSharedGeometry(mesh.geometry);
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        const standard = material as ThreeNS.MeshStandardMaterial;
        if (standard.map) markSharedTexture(standard.map);
        if (standard.transparent) standard.alphaTest = 0.35;
      }
    });
    const box = new THREE.Box3().setFromObject(scene);
    const height = box.max.y - Math.min(0, box.min.y);
    const body: PersonBody = {
      name,
      scene,
      animations: clips,
      height: height > 0 ? height : 1.75,
      cloneSkinned,
      ...PERSON_MEASURES[name],
    };
    return [body];
  });
  if (bodies.length === 0) throw new Error('people-rb.glb has no bodies');
  return { bodies };
}

/** The body a person is drawn with: walkers alternate by index, placed people go by their id's hash. */
export function pickBody(source: PeopleModel, seed: number): PersonBody {
  const { bodies } = source;
  return bodies[Math.abs(seed) % bodies.length] ?? bodies[0]!;
}

/**
 * FNV-1a over a string: a stable seed from an item id, so a placed person
 * keeps its body across rebuilds and reloads.
 */
export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * A body with its own skeleton and its own copies of the body's materials
 * (sharing their textures), drawing the shared geometry (#284). A ghost
 * fades, a collision glows red, like other furniture.
 */
export function clonePerson(source: PersonBody, options: PersonOptions = {}): ThreeNS.Object3D {
  const root = source.cloneSkinned(source.scene);
  const opacity = options.opacity ?? 1;
  const copies = new Map<ThreeNS.Material, ThreeNS.Material>();
  const copy = (material: ThreeNS.Material) => {
    let made = copies.get(material);
    if (!made) {
      const standard = material.clone() as ThreeNS.MeshStandardMaterial;
      if (opacity < 1) {
        standard.transparent = true;
        standard.opacity = opacity;
      }
      if (options.collision) standard.emissive.setHex(0x7f1d1d);
      made = standard;
      copies.set(material, made);
    }
    return made;
  };
  root.traverse((node) => {
    const mesh = node as ThreeNS.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(copy) : copy(mesh.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
  return root;
}

/**
 * Pick a person by the box it stands in instead of its skinned triangles
 * (#284): three skins every tested vertex on the CPU on every hover move.
 * The box is `box` in `frame`'s local space; the hit reports `frame` as the
 * object, which ascends to the furniture root like any mesh.
 */
export function pickByBox(THREE: ThreeModule, frame: ThreeNS.Object3D, box: ThreeNS.Box3): void {
  const inverse = new THREE.Matrix4();
  const localRay = new THREE.Ray();
  const point = new THREE.Vector3();
  frame.raycast = (raycaster, intersects) => {
    inverse.copy(frame.matrixWorld).invert();
    localRay.copy(raycaster.ray).applyMatrix4(inverse);
    if (!localRay.intersectBox(box, point)) return;
    point.applyMatrix4(frame.matrixWorld);
    const distance = raycaster.ray.origin.distanceTo(point);
    if (distance < raycaster.near || distance > raycaster.far) return;
    intersects.push({ distance, point: point.clone(), object: frame });
  };
  frame.traverse((node) => {
    if (node !== frame && (node as ThreeNS.Mesh).isMesh) node.raycast = () => {};
  });
}

/**
 * Free the cached model's GPU buffers and textures when the editor's
 * renderer goes away (#284): people share them, so no person's disposal
 * ever does. The model stays cached; the next renderer uploads it again on
 * first draw.
 */
export function releasePeopleGeometry(): void {
  for (const body of model?.bodies ?? []) {
    body.scene.traverse((node) => {
      const mesh = node as ThreeNS.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        (material as ThreeNS.MeshStandardMaterial).map?.dispose();
      }
    });
  }
}

export function findClip(source: PersonBody, name: string): ThreeNS.AnimationClip | null {
  return source.animations.find((clip) => clip.name === name) ?? null;
}
