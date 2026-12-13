import { ALL_BODIES, PERSON_MEASURES, childMeasures, type PersonMeasures, type Skeleton, bodyForSeed } from '../lib/person-measures';
import { type FloorPoint, type Quat, type TableSitFrames, headingTurn } from '../lib/table-sit';
import { markSharedGeometry, markSharedTexture } from './builder-utils';
import { childHipScale, scaleHipClip, scaleHipClips } from './child-people';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/**
 * The people: eight Microsoft Rocketbox avatars (MIT), four women and four
 * men (lib/person-measures PERSON_BODIES), one scene each. The first woman
 * and man and the clips are in assets/people-rb.glb, fetched when people
 * are first needed; the other six in assets/people-rb-more.glb, fetched
 * once that is in, play the clips of the first body on their skeleton.
 * Until they arrive a person drawn with one of them shows the first body on
 * its skeleton. The procedural figure in builders/human-figure.ts stays the
 * fallback: it renders until the first file loads, and for good if it
 * fails. See assets/README.md for provenance and how the files are rebuilt
 * (scripts/build-people-rocketbox.mjs).
 *
 * The clips the app plays, by the names the build gives them. Rocketbox
 * has no dance (the wave stands in, played once), no seated talk and no
 * lying pose: a sleeper sits on the bed. The first nine are in
 * people-rb.glb; the everyday ones after them (#1194) are in
 * assets/people-rb-clips.glb, one set per skeleton, fetched with the second
 * file: until then (or if it fails) a walker plays the first nine.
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
  // people-rb-clips.glb
  idleLook: 'idleLook',
  yawn: 'yawn',
  listen: 'listen',
  phoneTalk: 'phoneTalk',
  phoneText: 'phoneText',
  work: 'work',
  sitTable: 'sitTable',
  stroll: 'stroll',
  // #1203: at a table from the side, with the clips' own travel.
  sitDownTable: 'sitDownTable',
  standUpTable: 'standUpTable',
} as const;

/**
 * The bones the arms and the head hang from: a clip joined over another's
 * legs (`upperBodyOver`) takes these from the upper one.
 */
const UPPER_BODY = /Neck|Head|Clavicle|UpperArm|Forearm|Hand/;

/** One body: its scene, its clips and its skeleton's measures (lib/person-measures, at 1.75 m). */
export interface PersonBody extends PersonMeasures {
  name: string;
  skeleton: Skeleton;
  scene: ThreeNS.Group;
  animations: ThreeNS.AnimationClip[];
  /**
   * Standing height in the model's units (feet at y = 0) that is drawn at
   * 1.75 m: the first body's on its skeleton, so every body on a rig is
   * drawn at the same scale, whatever its hair.
   */
  height: number;
  /** #1197: a child's hip height over its clips' rig's, by which its clips' hips are scaled; absent for adults. */
  hipScale?: number;
  /** SkeletonUtils.clone — kept here so cloning stays synchronous. */
  cloneSkinned: (source: ThreeNS.Object3D) => ThreeNS.Object3D;
}

export interface PeopleModel {
  /** In ALL_BODIES order: the first file's, then the second's once loaded, and the work bodies once asked for (#1207). */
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
/**
 * The second and third files: loading, and whether each is settled (loaded,
 * or failed for good). Each is published as it settles (#1194).
 */
let pendingMore: Promise<PeopleModel | null> | null = null;
let pendingBodies: Promise<void> | null = null;
let moreSettled = false;
let clipsSettled = false;
/** Which first-file model each published model grew from: a test swapping the model drops a late file. */
const ownedBy = new WeakMap<PeopleModel, PeopleModel>();

export function getPeopleModel(): PeopleModel | null {
  return model;
}

/** See `peopleModelStage`. */
export type PeopleStage = 0 | 1 | 2 | 3;

/**
 * How far the people have loaded: 0 nothing (procedural figures), 1 the
 * first file (every person shows the first body on its skeleton), 2 the
 * bodies of the second file settled (loaded, failed or past 20 s: the
 * walkers take their own bodies, #1211), 3 all there is to load (the
 * everyday clips too, #1194). A person's build key carries it, so placed people are rebuilt
 * once per step, no more.
 */
export function peopleModelStage(): PeopleStage {
  if (!model) return 0;
  if (!moreSettled) return 1;
  return clipsSettled ? 3 : 2;
}

/** The loaders the people files need, loaded on demand. */
export async function peopleLoaders() {
  const [{ GLTFLoader }, SkeletonUtils] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/utils/SkeletonUtils.js'),
  ]);
  return { GLTFLoader, cloneSkinned: SkeletonUtils.clone };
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
        const { GLTFLoader, cloneSkinned } = await peopleLoaders();
        // webpack emits the file with a content hash and applies the Pages
        // assetPrefix, so this URL is right in dev and on GitHub Pages.
        const url = new URL('../assets/people-rb.glb', import.meta.url).href;
        const gltf = await new GLTFLoader().loadAsync(url);
        model = preparePeopleModel(THREE, gltf.scenes, gltf.animations, cloneSkinned);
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

/**
/**
 * How long (ms) the second and third files may take: past it the load
 * counts as failed (the first two bodies, or the first nine clips, stand in
 * for good, a late arrival is dropped), so a stalled download never keeps
 * the walkers undressed or an export waiting.
 */
export const MORE_PEOPLE_TIMEOUT_MS = 20_000;

/**
 * Load people-rb-more.glb and people-rb-clips.glb, side by side, once the
 * first file is in, and add each one's bodies or clips to the model as it
 * arrives (a new object: `getPeopleModel` then has all eight bodies and
 * every clip). A stalled clips file never holds the bodies back
 * (`morePeopleBodies`). Resolves the model as it stands once both are
 * settled; a failure or `MORE_PEOPLE_TIMEOUT_MS` leaves the first two
 * bodies to stand in, or the first nine clips (#1194).
 */
export function loadMorePeople(THREE: ThreeModule): Promise<PeopleModel | null> {
  if ((moreSettled && clipsSettled) || !model) return Promise.resolve(model);
  if (!pendingMore) {
    const base = model;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        resolve(null);
      }, MORE_PEOPLE_TIMEOUT_MS);
    });
    const loaders = peopleLoaders();
    // Each file on its own: a late or failed one is dropped, the other kept.
    const load = async (file: 'more' | 'clips', what: string) => {
      const url =
        file === 'more' ? new URL('../assets/people-rb-more.glb', import.meta.url).href : new URL('../assets/people-rb-clips.glb', import.meta.url).href;
      const fetched = (async () => {
        const { GLTFLoader } = await loaders;
        return new GLTFLoader().loadAsync(url);
      })();
      try {
        const gltf = await Promise.race([fetched, timeout]);
        if (gltf === null) throw new Error(`no answer in ${MORE_PEOPLE_TIMEOUT_MS / 1000} s`);
        return gltf;
      } catch (error) {
        // A late failure, after the timeout, is nobody's business.
        fetched.catch(() => {});
        console.warn(`${what} failed to load.`, error);
        return null;
      }
    };
    // Too late, or the first file's model swapped out meanwhile (tests): keep what stands.
    const current = () => model !== null && (model === base || ownedBy.get(model) === base);
    const publish = (next: PeopleModel) => {
      ownedBy.set(next, base);
      model = next;
    };
    pendingBodies = (async () => {
      const more = await load('more', 'More people; the first two stand in for them');
      if (more && current()) publish(preparePeopleModel(THREE, more.scenes, more.animations, (await loaders).cloneSkinned, model));
      if (current()) moreSettled = true;
    })();
    const clips = (async () => {
      const file = await load('clips', 'The everyday clips; the walkers keep to the first nine');
      // Bodies from the second file that arrive later take their skeleton's clips with them.
      if (file && current()) publish(addSkeletonClips(model!, file.animations));
      if (current()) clipsSettled = true;
    })();
    pendingMore = (async () => {
      await Promise.all([pendingBodies, clips]);
      clearTimeout(timer);
      if (current()) {
        pendingMore = null;
        pendingBodies = null;
      }
      return model;
    })();
  }
  return pendingMore;
}

/**
 * Settles once the second file's bodies are in (or failed, or timed out),
 * whatever the clips file is doing: the walkers take their own bodies then (#1211).
 * Starts the loads if they haven't started.
 */
export async function morePeopleBodies(THREE: ThreeModule): Promise<void> {
  const all = loadMorePeople(THREE);
  if (pendingBodies) await pendingBodies;
  else await all;
}

/**
 * The model with the everyday clips (people-rb-clips.glb, named
 * `<skeleton>/<clip>`) added to every body on that skeleton (#1194): a new
 * model, so `getPeopleModel` changes with it. A clip a body already has
 * stays its own; bodies that shared their clips share them still. Exposed
 * for tests.
 */
export function addSkeletonClips(source: PeopleModel, animations: readonly ThreeNS.AnimationClip[]): PeopleModel {
  const bySkeleton = new Map<string, ThreeNS.AnimationClip[]>();
  for (const clip of animations) {
    const [skeleton, name] = clip.name.split('/');
    if (!skeleton || !name) continue;
    clip.name = name;
    let list = bySkeleton.get(skeleton);
    if (!list) bySkeleton.set(skeleton, (list = []));
    list.push(clip);
  }
  // Bodies that shared a list of clips share the longer one.
  const longer = new Map<readonly ThreeNS.AnimationClip[], ThreeNS.AnimationClip[]>();
  return {
    bodies: source.bodies.map((body) => {
      const extra = (bySkeleton.get(body.skeleton) ?? [])
        .filter((clip) => !body.animations.some((own) => own.name === clip.name))
        // #1197: a child plays them with its hips scaled.
        .map((clip) => (body.hipScale ? scaleHipClip(clip, body.hipScale) : clip));
      if (extra.length === 0) return body;
      let animations = longer.get(body.animations);
      if (!animations) longer.set(body.animations, (animations = [...body.animations, ...extra]));
      return { ...body, animations };
    }),
  };
}

/** The clips joined so far, by legs then arms: one clip object per pair. */
const joined = new WeakMap<ThreeNS.AnimationClip, WeakMap<ThreeNS.AnimationClip, ThreeNS.AnimationClip>>();

/**
 * One clip with the legs, hips and back of `legs` and the arms and head of
 * `upper` (#1194): the phone in the hands of someone sitting. The tracks
 * are the two clips' own (nothing is copied), and the clip lasts as long as
 * `legs`: the build cuts both to the same length. Cached per pair.
 */
export function upperBodyOver(THREE: ThreeModule, legs: ThreeNS.AnimationClip, upper: ThreeNS.AnimationClip): ThreeNS.AnimationClip {
  let byUpper = joined.get(legs);
  if (!byUpper) joined.set(legs, (byUpper = new WeakMap()));
  let clip = byUpper.get(upper);
  if (!clip) {
    const bone = (track: ThreeNS.KeyframeTrack) => track.name.slice(0, track.name.lastIndexOf('.'));
    clip = new THREE.AnimationClip(`${legs.name}+${upper.name}`, legs.duration, [
      ...legs.tracks.filter((track) => !UPPER_BODY.test(bone(track))),
      ...upper.tracks.filter((track) => UPPER_BODY.test(bone(track))),
    ]);
    byUpper.set(upper, clip);
  }
  return clip;
}

/**
 * Publishes `extend(model)` as the model (#1207: three/extra-people adds the
 * work bodies), as one grown from the same first file, so the second and
 * third files still land on it. False, and nothing changes, with no model.
 */
export function extendPeopleModel(extend: (current: PeopleModel) => PeopleModel): boolean {
  if (!model) return false;
  const root = ownedBy.get(model) ?? model;
  const next = extend(model);
  ownedBy.set(next, root);
  model = next;
  return true;
}

/** The first file's model the current one grew from (#1207): a test swapping it in drops a late file. */
export function peopleModelRoot(): PeopleModel | null {
  return model ? (ownedBy.get(model) ?? model) : null;
}

/** Tests only: install (or clear) the cached model without fetching it; `complete`: as if the second file were settled. */
export function setPeopleModelForTests(next: PeopleModel | null, complete = true): void {
  model = next;
  failed = false;
  pending = null;
  pendingMore = null;
  pendingBodies = null;
  moreSettled = next !== null && complete;
  clipsSettled = moreSettled;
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
function bodyClips(animations: readonly ThreeNS.AnimationClip[], body: string): ThreeNS.AnimationClip[] {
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
 * `releasePeopleGeometry`. The cut-outs (hair, lashes, glasses) blend; their
 * alpha test keeps them out of the shadow map's quads. A body with no clips
 * of its own plays those of the first body on its skeleton, in this file or
 * in `base` (the model the second file adds to). Exposed for tests, which
 * parse the files from disk instead of fetching them.
 */
export function preparePeopleModel(
  THREE: ThreeModule,
  scenes: readonly ThreeNS.Group[],
  animations: readonly ThreeNS.AnimationClip[],
  cloneSkinned: (source: ThreeNS.Object3D) => ThreeNS.Object3D,
  base: PeopleModel | null = null
): PeopleModel {
  const known = new Set(ALL_BODIES.map((spec) => spec.name));
  const bodyScenes = scenes.filter((scene) => known.has(scene.name));
  const baseScenes = base?.bodies.map((body) => body.scene) ?? [];
  const everyScene = [...baseScenes, ...bodyScenes];
  const elsewhere = new Map(bodyScenes.map((scene) => [scene, namesBesides(everyScene, scene)]));
  const added: PersonBody[] = [];
  for (const spec of ALL_BODIES) {
    const scene = bodyScenes.find((candidate) => candidate.name === spec.name);
    if (!scene || base?.bodies.some((body) => body.name === spec.name)) continue;
    const own = bodyClips(animations, spec.name);
    restoreNames(scene, own, elsewhere.get(scene)!);
    const clips =
      own.length > 0
        ? own
        : ([...(base?.bodies ?? []), ...added].find((body) => body.skeleton === spec.skeleton && body.animations.length > 0)?.animations ?? []);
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
    // One scale per skeleton, the reference body's: an afro or a bun is not a taller person.
    const reference = [...(base?.bodies ?? []), ...added].find((body) => body.skeleton === spec.skeleton);
    const box = new THREE.Box3().setFromObject(scene);
    const height = reference?.height ?? box.max.y - Math.min(0, box.min.y);
    // #1197: a child plays its gender's clips with the hips scaled, drawn at its own size.
    const hipScale = spec.child && reference ? childHipScale(scene, reference.scene) : null;
    added.push({
      name: spec.name,
      skeleton: spec.skeleton,
      scene,
      animations: hipScale ? scaleHipClips(clips, hipScale) : clips,
      height: hipScale ? 1.75 : height > 0 ? height : 1.75,
      cloneSkinned,
      ...(hipScale ? { hipScale, ...childMeasures(spec.name, spec.skeleton, hipScale) } : PERSON_MEASURES[spec.skeleton]),
    });
  }
  if (added.length === 0 && !base) throw new Error('people-rb.glb has no bodies');
  const all = [...(base?.bodies ?? []), ...added];
  const order = (body: PersonBody) => ALL_BODIES.findIndex((spec) => spec.name === body.name);
  return { bodies: all.sort((a, b) => order(a) - order(b)) };
}

/**
 * The body a person is drawn with: the one the seed picks from
 * PERSON_BODIES (a placed person's id hash, a walker's index in the house),
 * or until the second file is in, the first body on that one's skeleton.
 */
export function pickBody(source: PeopleModel, seed: number): PersonBody {
  const spec = bodyForSeed(seed);
  const { bodies } = source;
  return bodies.find((body) => body.name === spec.name) ?? bodies.find((body) => body.skeleton === spec.skeleton) ?? bodies[0]!;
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

/** Which body each person (`clonePerson`'s root) was drawn with. A WeakMap, never userData (the GLB writes userData). */
const personBodies = new WeakMap<ThreeNS.Object3D, string>();

/** The body `root` was cloned from, when it is a person's root (three/sharp-people, #1208). */
export function personBodyName(root: ThreeNS.Object3D): string | undefined {
  return personBodies.get(root);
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
  personBodies.set(root, source.name);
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

/** The hips' bone, whose tracks carry the body's travel and heading. */
const HIPS = 'Bip01_Pelvis';

/** One key of a clip's hips track: the first, or the last. */
function hipsKey(clip: ThreeNS.AnimationClip, property: 'position' | 'quaternion', last: boolean): number[] | null {
  const track = clip.tracks.find((candidate) => candidate.name === `${HIPS}.${property}`);
  if (!track) return null;
  const size = property === 'position' ? 3 : 4;
  const values = track.values;
  const at = last ? values.length - size : 0;
  return Array.from(values.slice(at, at + size));
}

const tableFrames = new WeakMap<readonly ThreeNS.AnimationClip[], TableSitFrames | null>();

/**
 * #1203: what the table clips do to the hips (lib/table-sit), read off
 * their hips tracks: where the hips are at each cut and how far the body
 * turns across it (the build's hips bone hangs off an unturned root, so its
 * tracks are the body's own). Null for a body without the table clips (the
 * clips file not in). Cached per clip set: bodies on a skeleton share it.
 */
export function tableSitFrames(source: PersonBody): TableSitFrames | null {
  if (tableFrames.has(source.animations)) return tableFrames.get(source.animations)!;
  const down = findClip(source, PEOPLE_CLIPS.sitDownTable);
  const seated = findClip(source, PEOPLE_CLIPS.sitTable);
  const up = findClip(source, PEOPLE_CLIPS.standUpTable);
  const idle = findClip(source, PEOPLE_CLIPS.idle);
  let frames: TableSitFrames | null = null;
  if (down && seated && up && idle) {
    const at = (clip: ThreeNS.AnimationClip, last: boolean) => hipsKey(clip, 'position', last);
    const turn = (clip: ThreeNS.AnimationClip, last: boolean) => hipsKey(clip, 'quaternion', last);
    const points = [at(down, true), at(seated, false), at(up, true), at(idle, false)];
    const turns = [turn(down, true), turn(seated, false), turn(up, true), turn(idle, false)];
    if (points.every((point) => point !== null) && turns.every((quat) => quat !== null)) {
      const floor = (point: number[] | null): FloorPoint => [point![0]!, point![2]!];
      const quat = (value: number[] | null): Quat => [value![0]!, value![1]!, value![2]!, value![3]!];
      frames = {
        downEnd: floor(points[0]!),
        seatHips: floor(points[1]!),
        upEnd: floor(points[2]!),
        idleHips: floor(points[3]!),
        turnIn: headingTurn(quat(turns[0]!), quat(turns[1]!)),
        turnOut: headingTurn(quat(turns[2]!), quat(turns[3]!)),
      };
    }
  }
  tableFrames.set(source.animations, frames);
  return frames;
}
