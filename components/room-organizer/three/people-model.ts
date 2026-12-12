import { markSharedGeometry, markSharedTexture } from './builder-utils';
import {
  HEAD_BONE,
  type HairStyle,
  type PersonLook,
  buildHairGeometries,
  lookGroups,
  partitionByRegion,
  regionColours,
} from './people-outfits';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/**
 * Rigged, animated people from Quaternius' Universal Animation Library
 * (CC0), or, in the realistic style, two Microsoft Rocketbox avatars (MIT).
 * The procedural figure in builders/human-figure.ts stays the fallback: it
 * renders until the model loads, and for good if it fails. See
 * assets/README.md for provenance and how the files are rebuilt.
 */
export const PEOPLE_CLIPS = {
  idle: 'Idle_Loop',
  talk: 'Idle_Talking_Loop',
  walk: 'Walk_Loop',
  dance: 'Dance_Loop',
  interact: 'Interact',
  pickUp: 'PickUp_Table',
  sitDown: 'Sitting_Enter',
  sitIdle: 'Sitting_Idle_Loop',
  sitTalk: 'Sitting_Talking_Loop',
  standUp: 'Sitting_Exit',
} as const;

/**
 * Sitting_Idle_Loop, measured for a figure scaled to 1.75 m: the hips end up
 * this far behind the spot the feet stood on, and the pose suits a seat
 * surface this high.
 */
export const SIT_HIP_BACK = 0.23;
export const SIT_SURFACE_HEIGHT = 0.42;

/** Ground speed (m/s) at which Walk_Loop's feet don't slide at timeScale 1. */
export const WALK_CLIP_SPEED = 1.1;

/**
 * Which people the scene draws: the dressed mannequin (people.glb), or two
 * Microsoft Rocketbox avatars, a woman and a man (people-rb.glb, built by
 * scripts/build-people-rocketbox.mjs). A spike: the mannequin stays the
 * default, and `?people=realistic` in the page URL picks the avatars.
 */
export type PeopleStyle = 'mannequin' | 'realistic';

let styleOverride: PeopleStyle | null = null;

export function peopleStyle(): PeopleStyle {
  if (styleOverride) return styleOverride;
  if (typeof location === 'undefined') return 'mannequin';
  return new URLSearchParams(location.search).get('people') === 'realistic' ? 'realistic' : 'mannequin';
}

/** Tests only: force a style (null: back to the URL). */
export function setPeopleStyleForTests(style: PeopleStyle | null): void {
  styleOverride = style;
}

/**
 * The Rocketbox bodies' own measures, taken from people-rb.glb by playing its
 * clips on each body scaled to 1.75 m (like the constants above): where the
 * hips sit behind the feet (sit_down_chair steps back a whole thigh), the
 * seat surface under them (the lowest point of the seat of the trousers in
 * sit_chair_idle), and the walk's ground speed before the build took its
 * travel out (1.214 and 1.012 m/s on the 1.743 and 1.824 m rigs).
 */
const ROCKETBOX_BODIES = {
  female: { sitHipBack: 0.455, sitSurfaceHeight: 0.46, walkClipSpeed: 1.22 },
  male: { sitHipBack: 0.442, sitSurfaceHeight: 0.424, walkClipSpeed: 0.97 },
} as const;

export interface PeopleModel {
  style: PeopleStyle;
  scene: ThreeNS.Group;
  animations: ThreeNS.AnimationClip[];
  /** Standing height of the model in its own units (feet at y = 0). */
  height: number;
  /** SkeletonUtils.clone — kept here so cloning stays synchronous. */
  cloneSkinned: (source: ThreeNS.Object3D) => ThreeNS.Object3D;
  /** Hair meshes per style, in the head bone's space; shared by every person. */
  hair: Map<HairStyle, ThreeNS.BufferGeometry[]>;
  /**
   * Per source geometry, the views of it with merged draw groups, keyed by
   * group layout (`lookGeometry`). Shared by every person.
   */
  lookGeometries: Map<ThreeNS.BufferGeometry, Map<string, ThreeNS.BufferGeometry>>;
  /** Where the seated hips sit behind the feet, at 1.75 m (`SIT_HIP_BACK`). */
  sitHipBack: number;
  /** The seat height the sitting pose suits, at 1.75 m (`SIT_SURFACE_HEIGHT`). */
  sitSurfaceHeight: number;
  /** Ground speed of the walk clip at timeScale 1, at 1.75 m (`WALK_CLIP_SPEED`). */
  walkClipSpeed: number;
  /** The dance clip plays once (the avatars wave instead; a wave doesn't loop). */
  danceOnce: boolean;
  /**
   * Realistic style: every body, the woman first; the model itself is the
   * first. Mannequin: absent (one body, dressed per person).
   */
  bodies?: readonly PeopleModel[];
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
 * Load people.glb once. Resolves null (and never retries) on failure so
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
        if (peopleStyle() === 'realistic') {
          const url = new URL('../assets/people-rb.glb', import.meta.url).href;
          const gltf = await new GLTFLoader().loadAsync(url);
          model = prepareRealisticPeople(THREE, gltf.scenes, gltf.animations, SkeletonUtils.clone);
          return model;
        }
        const url = new URL('../assets/people.glb', import.meta.url).href;
        const gltf = await new GLTFLoader().loadAsync(url);
        model = preparePeopleModel(THREE, gltf.scene, gltf.animations, SkeletonUtils.clone);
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

/** Exposed for tests, which parse the GLB from disk instead of fetching it. */
export function preparePeopleModel(
  THREE: ThreeModule,
  scene: ThreeNS.Group,
  animations: ThreeNS.AnimationClip[],
  cloneSkinned: (source: ThreeNS.Object3D) => ThreeNS.Object3D
): PeopleModel {
  const box = new THREE.Box3().setFromObject(scene);
  const height = box.max.y - Math.min(0, box.min.y);
  scene.traverse((node) => {
    const mesh = node as ThreeNS.SkinnedMesh;
    if (mesh.isSkinnedMesh) partitionByRegion(mesh);
  });
  const hair = buildHairGeometries(THREE, scene);
  for (const parts of hair.values()) parts.forEach(markSharedGeometry);
  return {
    style: 'mannequin',
    scene,
    animations,
    height: height > 0 ? height : 1.8,
    cloneSkinned,
    hair,
    lookGeometries: new Map(),
    sitHipBack: SIT_HIP_BACK,
    sitSurfaceHeight: SIT_SURFACE_HEIGHT,
    walkClipSpeed: WALK_CLIP_SPEED,
    danceOnce: false,
  };
}

/**
 * people-rb.glb's clips are named `<body>/<key of PEOPLE_CLIPS>`; each body
 * gets its own, renamed to the mannequin's names so every caller finds them
 * the same way. The Rocketbox take of sitting idle stands in for the
 * mannequin's seated talk too.
 */
function bodyClips(animations: readonly ThreeNS.AnimationClip[], body: string): ThreeNS.AnimationClip[] {
  const clips: ThreeNS.AnimationClip[] = [];
  for (const clip of animations) {
    const [owner, key] = clip.name.split('/');
    if (owner !== body || !key || !Object.hasOwn(PEOPLE_CLIPS, key)) continue;
    clip.name = PEOPLE_CLIPS[key as keyof typeof PEOPLE_CLIPS];
    clips.push(clip);
  }
  return clips;
}

/**
 * The two Rocketbox bodies, one scene each, wearing their own clothes and
 * textures: no regions, no hair meshes. The textures are shared by every
 * person (each person's materials are its own copies), so they are flagged
 * shared and freed by `releasePeopleGeometry`. The hair and lashes card
 * blends; its alpha test keeps the cut-out out of the shadow map's quads.
 * Exposed for tests.
 */
export function prepareRealisticPeople(
  THREE: ThreeModule,
  scenes: readonly ThreeNS.Group[],
  animations: readonly ThreeNS.AnimationClip[],
  cloneSkinned: (source: ThreeNS.Object3D) => ThreeNS.Object3D
): PeopleModel {
  const bodies = (['female', 'male'] as const).flatMap((body) => {
    const scene = scenes.find((candidate) => candidate.name === body);
    if (!scene) return [];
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
    const measures = ROCKETBOX_BODIES[body];
    const model: PeopleModel = {
      style: 'realistic',
      scene,
      animations: bodyClips(animations, body),
      height: height > 0 ? height : 1.75,
      cloneSkinned,
      hair: new Map(),
      lookGeometries: new Map(),
      ...measures,
      danceOnce: true,
    };
    return [model];
  });
  const [first] = bodies;
  if (!first) throw new Error('people-rb.glb has no bodies');
  return { ...first, bodies };
}

/**
 * The body a person is drawn with: the model itself for the mannequin; for
 * the avatars, by the seat's parity (walkers alternate, placed people go by
 * their id's hash).
 */
export function pickBody(source: PeopleModel, seed: number): PeopleModel {
  const bodies = source.bodies;
  if (!bodies || bodies.length === 0) return source;
  return bodies[Math.abs(seed) % bodies.length] ?? source;
}

/**
 * The source geometry as a look draws it: the same index and attribute
 * objects (so the GPU holds them once, #284), with the region groups merged
 * into one per colour run (`lookGroups`). Cached per group layout, so
 * people whose colours fall into runs alike share one; flagged shared, so
 * disposing a person never frees it.
 */
function lookGeometry(
  THREE: ThreeModule,
  source: PeopleModel,
  geometry: ThreeNS.BufferGeometry,
  colours: readonly number[]
): ThreeNS.BufferGeometry {
  if (geometry.groups.length === 0) return geometry;
  const groups = lookGroups(geometry.groups, colours);
  const key = groups.map((group) => `${group.start}:${group.count}:${group.materialIndex}`).join(',');
  let views = source.lookGeometries.get(geometry);
  if (!views) {
    views = new Map();
    source.lookGeometries.set(geometry, views);
  }
  let view = views.get(key);
  if (!view) {
    view = new THREE.BufferGeometry();
    view.name = geometry.name;
    view.setIndex(geometry.index);
    for (const [name, attribute] of Object.entries(geometry.attributes)) view.setAttribute(name, attribute);
    for (const group of groups) view.addGroup(group.start, group.count, group.materialIndex);
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    view.boundingBox = geometry.boundingBox;
    view.boundingSphere = geometry.boundingSphere;
    markSharedGeometry(view);
    views.set(key, view);
  }
  return view;
}

/**
 * A copy of the model with its own skeleton, dressed in `look`, drawing the
 * cached source geometry (#284): cloning 7.8k skinned vertices per person on
 * every furniture rebuild re-uploaded them to the GPU each time. The source
 * geometry and the hair are flagged shared, so disposing a person never frees
 * them; the materials are the person's own.
 */
export function clonePerson(
  THREE: ThreeModule,
  source: PeopleModel,
  look: PersonLook,
  options: PersonOptions = {}
): ThreeNS.Object3D {
  if (source.style === 'realistic') return cloneRealisticPerson(source, options);
  const root = source.cloneSkinned(source.scene);
  const opacity = options.opacity ?? 1;
  const cache = new Map<number, ThreeNS.MeshStandardMaterial>();
  const paint = (colour: number, roughness: number) => {
    const key = colour * 4 + Math.round(roughness * 3);
    let made = cache.get(key);
    if (!made) {
      made = new THREE.MeshStandardMaterial({
        color: colour,
        roughness,
        metalness: 0,
        transparent: opacity < 1,
        opacity,
        emissive: options.collision ? 0x7f1d1d : 0x000000,
      });
      cache.set(key, made);
    }
    return made;
  };
  // Cloth is matte, skin a little less so.
  const colours = regionColours(look);
  const regions = colours.map((colour) => paint(colour, colour === look.skin ? 0.6 : 0.8));
  root.traverse((node) => {
    const mesh = node as ThreeNS.Mesh;
    if (!mesh.isMesh) return;
    markSharedGeometry(mesh.geometry);
    const grouped = mesh.geometry.groups.length > 0;
    if (grouped) mesh.geometry = lookGeometry(THREE, source, mesh.geometry, colours);
    mesh.material = grouped ? regions : paint(look.top, 0.8);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
  const head = root.getObjectByName(HEAD_BONE);
  const hair = source.hair.get(look.hairStyle) ?? [];
  if (head && hair.length > 0) {
    const hairMaterial = paint(look.hair, 0.9);
    for (const geometry of hair) {
      const strand = new THREE.Mesh(geometry, hairMaterial);
      strand.name = 'Hair';
      strand.castShadow = true;
      head.add(strand);
    }
  }
  return root;
}

/**
 * A Rocketbox body with its own skeleton and its own copies of the body's
 * materials (sharing their textures): its own clothes, so `look` doesn't
 * apply. A ghost fades, a collision glows red, like the mannequin.
 */
function cloneRealisticPerson(source: PeopleModel, options: PersonOptions): ThreeNS.Object3D {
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
 * (#284): three skins every tested vertex on the CPU, ~13.7k triangles per
 * hover move. The box is `box` in `frame`'s local space; the hit reports
 * `frame` as the object, which ascends to the furniture root like any mesh.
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
 * Free the cached model's GPU buffers when the editor's renderer goes away
 * (#284): people share them, so no person's disposal ever does. The model
 * stays cached; the next renderer uploads it again on first draw.
 */
export function releasePeopleGeometry(): void {
  for (const body of model?.bodies ?? (model ? [model] : [])) {
    body.scene.traverse((node) => {
      const mesh = node as ThreeNS.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      // The avatars' textures, shared by every person (prepareRealisticPeople).
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        (material as ThreeNS.MeshStandardMaterial).map?.dispose();
      }
    });
  }
  for (const parts of model?.hair.values() ?? []) parts.forEach((geometry) => geometry.dispose());
  for (const views of model?.lookGeometries.values() ?? []) views.forEach((geometry) => geometry.dispose());
}

export function findClip(source: PeopleModel, name: string): ThreeNS.AnimationClip | null {
  return source.animations.find((clip) => clip.name === name) ?? null;
}
