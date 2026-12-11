import { COLLISION_OPACITY, fadeGroup } from './collision-tint';
import type { ThreeModule } from './builder-utils';
import type { ImportedModel } from './model-loader';
import type { FurnitureItem } from '../lib/types';
import type * as ThreeNS from 'three';

/**
 * The player's imported 3D models in the scene (#1179): the parsed models,
 * by ref, and how one is put into a piece's box. The light half: reading the
 * bytes and parsing them (GLTFLoader) is `three/model-loader.ts`, loaded with
 * `import()` the first time a house names a model.
 *
 * A piece's builder draws its box and marks it (`markModelSlot`); once the
 * model is parsed, `dressItemModel` hides the box and puts a copy of the
 * model in, stretched to the piece's width, depth and height, standing on
 * the floor, centred. The hidden box still takes the pointer, so a piece is
 * picked by its box, as it collides. A copy shares the model's geometry and
 * textures (marked shared, so `disposeObject` skips them) and has its own
 * materials, so a collision tint or a drag tint touches that copy only.
 *
 * Models the house on screen names are pinned (`keepImportedModels`); one it
 * no longer names is freed, all of them at unmount (`resetImportedModels`).
 * A model that can't be had here (a share link, another device, a cleared
 * store) is reported missing: the piece stays its box.
 */

/** A parsed model's state: loading, in hand, or not to be had here. */
export type ImportedModelState = 'loading' | 'ready' | 'missing';

const models = new Map<string, ImportedModel>();
const loading = new Map<string, Promise<ImportedModel | null>>();
/** Refs that couldn't be had, and when: tried again after `MODEL_RETRY_MS`, on the next pin or when the tab is shown. */
const missing = new Map<string, number>();
/** A missing model is tried again after this long (a cold IndexedDB can time out once). */
export const MODEL_RETRY_MS = 15_000;
let pinned: ReadonlySet<string> = new Set();
/** Pieces waiting for a model, by ref and by group: a group gone from the scene is dropped. */
const waiting = new Map<string, Map<ThreeNS.Object3D, (model: ImportedModel) => void>>();
/** The engine the scene loaded, for a retry no scene build asked for. */
let engine: ThreeModule | null = null;
const listeners = new Set<() => void>();
let version = 0;
/** Bumped at unmount: a load that finishes after it is dropped. */
let generation = 0;

function changed(): void {
  version += 1;
  for (const listener of [...listeners]) listener();
}

/** Bumped each time a model loads or is found missing. */
export function importedModelsVersion(): number {
  return version;
}

export function subscribeImportedModels(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Where `ref` stands; `unknown` before anything asked for it. */
export function importedModelState(ref: string): ImportedModelState | 'unknown' {
  if (models.has(ref)) return 'ready';
  if (missing.has(ref)) return 'missing';
  return loading.has(ref) ? 'loading' : 'unknown';
}

/** `ref`'s parsed model, starting a load; resolves null when it can't be had. */
export function loadImportedModel(THREE: ThreeModule, ref: string): Promise<ImportedModel | null> {
  engine = THREE;
  const ready = models.get(ref);
  if (ready) return Promise.resolve(ready);
  const running = loading.get(ref);
  if (running) return running;
  const started = generation;
  const run = import('./model-loader')
    .then((loader) => loader.loadStoredModel(THREE, ref))
    .catch(() => null)
    .then((model) => {
      if (started !== generation) {
        model?.dispose();
        return null;
      }
      loading.delete(ref);
      if (!model) {
        missing.set(ref, Date.now());
        changed();
        return null;
      }
      missing.delete(ref);
      models.set(ref, model);
      const callbacks = waiting.get(ref);
      waiting.delete(ref);
      for (const callback of callbacks?.values() ?? []) callback(model);
      changed();
      return model;
    });
  loading.set(ref, run);
  return run;
}

/** `ref` was just stored (an import): try it again even if it was missing. */
export function retryImportedModel(THREE: ThreeModule, ref: string): void {
  if (!missing.delete(ref)) return;
  if (pinned.has(ref) || waiting.has(ref)) void loadImportedModel(THREE, ref);
}

/** Drop waiting pieces whose group has left the scene (removed and disposed). */
function pruneWaiting(): void {
  for (const [ref, groups] of [...waiting]) {
    for (const group of [...groups.keys()]) if (!group.parent) groups.delete(group);
    if (groups.size === 0) waiting.delete(ref);
  }
}

/**
 * Try the missing models the house names again: those missing for longer
 * than `MODEL_RETRY_MS`, or all of them (`force`, the tab shown again,
 * where another tab may have stored one).
 */
export function retryMissingModels(force = false, now: number = Date.now()): void {
  if (!engine) return;
  for (const [ref, at] of [...missing]) {
    if (!(pinned.has(ref) || waiting.has(ref)) || (!force && now - at < MODEL_RETRY_MS)) continue;
    missing.delete(ref);
    void loadImportedModel(engine, ref);
  }
}

/** The house on screen names `refs`: pin them, free any model it no longer names, retry old misses. */
export function keepImportedModels(refs: Iterable<string>, now: number = Date.now()): void {
  pinned = new Set(refs);
  for (const ref of [...waiting.keys()]) if (!pinned.has(ref)) waiting.delete(ref);
  pruneWaiting();
  for (const [ref, model] of [...models]) {
    if (pinned.has(ref)) continue;
    models.delete(ref);
    model.dispose();
  }
  for (const ref of [...missing.keys()]) if (!pinned.has(ref)) missing.delete(ref);
  retryMissingModels(false, now);
}

/** The editor unmounts: free every model and forget every load. */
export function resetImportedModels(): void {
  generation += 1;
  for (const model of models.values()) model.dispose();
  models.clear();
  loading.clear();
  missing.clear();
  waiting.clear();
  pinned = new Set();
  engine = null;
}

/** Tests: how many pieces wait for `ref`. */
export function waitingPiecesForTests(ref: string): number {
  return waiting.get(ref)?.size ?? 0;
}

/** Tests: put `model` in as `ref`'s. */
export function setImportedModelForTests(ref: string, model: ImportedModel): void {
  models.set(ref, model);
}

// ── a piece's box ─────────────────────────────────────────────────────

/** Where a model goes in a piece's group: its box, and the size to fill. */
interface ModelSlot {
  width: number;
  depth: number;
  height: number;
  /** The box drawn until the model is in. */
  box: ThreeNS.Object3D;
}

/** Kept by group, never in `userData` (the GLB would carry it). */
const slots = new WeakMap<ThreeNS.Object3D, ModelSlot>();

/** Called by the piece's builder: `box` is drawn until a model fills `item`'s box. */
export function markModelSlot(group: ThreeNS.Object3D, item: Pick<FurnitureItem, 'width' | 'depth' | 'height'>, box: ThreeNS.Object3D): void {
  slots.set(group, { width: item.width, depth: item.depth, height: item.height, box });
}

/** Whether `group` was marked for a model (tests). */
export function hasModelSlot(group: ThreeNS.Object3D): boolean {
  return slots.has(group);
}

/**
 * A copy of `model` fitted to `slot`: stretched to its sides (an axis the
 * model is flat on keeps its own size), standing on y = 0, centred in x and z.
 */
function fittedCopy(THREE: ThreeModule, model: ImportedModel, slot: ModelSlot): ThreeNS.Group {
  const copy = model.scene.clone(true);
  copy.traverse((node) => {
    const mesh = node as ThreeNS.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map((material) => material.clone()) : mesh.material.clone();
  });
  const { min, max } = model.bounds;
  copy.position.set(-(min.x + max.x) / 2, -min.y, -(min.z + max.z) / 2);
  const wrapper = new THREE.Group();
  wrapper.name = 'imported-model';
  wrapper.add(copy);
  const scale = (side: number, extent: number): number => (extent > 1e-6 ? side / extent : 1);
  wrapper.scale.set(scale(slot.width, max.x - min.x), scale(slot.height, max.y - min.y), scale(slot.depth, max.z - min.z));
  return wrapper;
}

/** Red and see-through, as a colliding item's builder draws it. */
function tintColliding(copy: ThreeNS.Object3D): void {
  copy.traverse((node) => {
    const material = (node as ThreeNS.Mesh).material as ThreeNS.Material | ThreeNS.Material[] | undefined;
    for (const part of Array.isArray(material) ? material : material ? [material] : []) {
      const color = (part as Partial<ThreeNS.MeshStandardMaterial>).color;
      if (color) color.setHex(0xff0000);
    }
  });
  fadeGroup(copy, COLLISION_OPACITY);
}

function putModelIn(THREE: ThreeModule, group: ThreeNS.Object3D, slot: ModelSlot, model: ImportedModel, collision = false): void {
  const copy = fittedCopy(THREE, model, slot);
  if (collision) tintColliding(copy);
  group.add(copy);
  slot.box.visible = false;
}

/**
 * Put the model `ref` names into `group`, a freshly built piece, as soon as
 * it is parsed (`onShown` then, to redraw). Call it once the group is in the
 * scene: one gone from it by then (removed and disposed) is left alone. A
 * colliding piece's copy is tinted red, as its box would be.
 */
export function dressItemModel(THREE: ThreeModule, group: ThreeNS.Object3D, ref: string, collision: boolean, onShown: () => void): void {
  const slot = slots.get(group);
  if (!slot) return;
  const show = (model: ImportedModel): void => {
    if (!group.parent) return;
    putModelIn(THREE, group, slot, model, collision);
    onShown();
  };
  const ready = models.get(ref);
  if (ready) {
    show(ready);
    return;
  }
  pruneWaiting();
  let callbacks = waiting.get(ref);
  if (!callbacks) waiting.set(ref, (callbacks = new Map()));
  callbacks.set(group, show);
  void loadImportedModel(THREE, ref);
}

/** The GLB export: put the model in now if it is in hand (`loadImportedModel` first); the box stays otherwise. */
export function fitModelNow(THREE: ThreeModule, group: ThreeNS.Object3D, ref: string | null): void {
  const slot = slots.get(group);
  const model = ref ? models.get(ref) : undefined;
  if (slot && model) putModelIn(THREE, group, slot, model);
}
