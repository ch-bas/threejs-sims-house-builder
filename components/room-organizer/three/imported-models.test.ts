import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tinyGlb } from '../lib/__testfixtures__/tiny-glb';
import { createMemoryModelBackend, keepModel, setModelBackendForTests } from '../lib/model-store';
import { disposeObject, isSharedGeometry } from './builder-utils';
import { createFurnitureModel } from './furniture-builders';
import {
  dressItemModel,
  fitModelNow,
  hasModelSlot,
  importedModelState,
  keepImportedModels,
  loadImportedModel,
  resetImportedModels,
  MODEL_RETRY_MS,
  retryImportedModel,
  retryMissingModels,
  setImportedModelForTests,
  waitingPiecesForTests,
} from './imported-models';
import { parseModel } from './model-loader';
import type { FurnitureItem } from '../lib/types';

const engine = THREE as unknown as typeof import('./three-runtime');
const MISSING = `sha256-${'c'.repeat(64)}`;

function piece(fields: Partial<FurnitureItem> = {}): FurnitureItem {
  return {
    id: 'p1', type: 'custom-box', name: 'Sofa', width: 2, depth: 0.9, height: 0.8, color: '#a1887f', icon: '📦', customShape: 'box',
    position: { x: 0, z: 0 }, ...fields,
  };
}

function bytesOf(data: Uint8Array): ArrayBuffer {
  return data.slice().buffer;
}

/** The world-space box of what `group` draws (hidden parts left out). */
function shownBox(group: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  group.updateWorldMatrix(true, true);
  group.traverse((node) => {
    const mesh = node as THREE.Mesh;
    let visible = true;
    for (let at: THREE.Object3D | null = node; at; at = at.parent) visible &&= at.visible;
    if (mesh.isMesh && visible) box.expandByObject(mesh);
  });
  return box;
}

afterEach(() => {
  resetImportedModels();
  setModelBackendForTests(null);
});

describe('imported models in the scene (#1179)', () => {
  it('parses a GLB into a model with its bounds, its geometry shared between copies', async () => {
    const model = await parseModel(engine, bytesOf(tinyGlb({ size: [1, 0.5, 0.4] })));
    expect(model.bounds.min).toMatchObject({ x: -0.5, y: 0, z: -0.2 });
    expect(model.bounds.max).toMatchObject({ x: 0.5, y: 0.5, z: 0.2 });
    let shared = 0;
    model.scene.traverse((node) => {
      if ((node as THREE.Mesh).isMesh && isSharedGeometry((node as THREE.Mesh).geometry)) shared += 1;
    });
    expect(shared).toBe(1);
    model.dispose();
  });

  it('draws a piece with a model as its box until the model is in, then fits the model to the box', async () => {
    const ref = `sha256-${'d'.repeat(64)}`;
    setImportedModelForTests(ref, await parseModel(engine, bytesOf(tinyGlb({ size: [1, 0.5, 0.4] }))));
    const item = piece({ modelRef: ref });
    const group = createFurnitureModel(engine, item, false);
    expect(hasModelSlot(group)).toBe(true);
    const scene = new THREE.Scene();
    scene.add(group);
    const shown = vi.fn();
    dressItemModel(engine, group, ref, false, shown);
    expect(shown).toHaveBeenCalledOnce();
    const box = shownBox(group);
    expect(box.min.x).toBeCloseTo(-1);
    expect(box.max.x).toBeCloseTo(1);
    expect(box.min.y).toBeCloseTo(0);
    expect(box.max.y).toBeCloseTo(0.8);
    expect(box.max.z - box.min.z).toBeCloseTo(0.9);
    // The box stays for the pointer, hidden.
    expect(group.children[0]!.visible).toBe(false);
  });

  it('gives each copy its own materials, so a tint or a removal touches that copy only', async () => {
    const ref = `sha256-${'e'.repeat(64)}`;
    const model = await parseModel(engine, bytesOf(tinyGlb()));
    setImportedModelForTests(ref, model);
    const scene = new THREE.Scene();
    const a = createFurnitureModel(engine, piece({ id: 'a', modelRef: ref }), false);
    const b = createFurnitureModel(engine, piece({ id: 'b', modelRef: ref }), true);
    scene.add(a, b);
    dressItemModel(engine, a, ref, false, () => undefined);
    dressItemModel(engine, b, ref, true, () => undefined);
    const materialOf = (group: THREE.Object3D): THREE.MeshStandardMaterial => {
      let found: THREE.MeshStandardMaterial | null = null;
      group.getObjectByName('imported-model')!.traverse((node) => {
        if ((node as THREE.Mesh).isMesh) found = (node as THREE.Mesh).material as THREE.MeshStandardMaterial;
      });
      return found!;
    };
    expect(materialOf(a)).not.toBe(materialOf(b));
    expect(materialOf(b).color.getHex()).toBe(0xff0000);
    expect(materialOf(b).transparent).toBe(true);
    expect(materialOf(a).transparent).toBe(false);
    const geometry = (model.scene.children[0] as THREE.Mesh).geometry;
    const disposed = vi.fn();
    geometry.addEventListener('dispose', disposed);
    disposeObject(a);
    expect(disposed).not.toHaveBeenCalled();
    model.dispose();
    expect(disposed).toHaveBeenCalled();
  });

  it('leaves a piece removed before its model loads alone', async () => {
    setModelBackendForTests(createMemoryModelBackend());
    const kept = await keepModel(bytesOf(tinyGlb({ size: [0.7, 0.7, 0.7] })));
    const ref = kept!.ref;
    // Built, never added to a scene: as if removed while the model loaded.
    const group = createFurnitureModel(engine, piece({ modelRef: ref }), false);
    const shown = vi.fn();
    dressItemModel(engine, group, ref, false, shown);
    await loadImportedModel(engine, ref);
    expect(shown).not.toHaveBeenCalled();
    expect(group.getObjectByName('imported-model')).toBeUndefined();
  });

  it('reports a model that is not here as missing and tries it again once stored', async () => {
    setModelBackendForTests(createMemoryModelBackend());
    keepImportedModels([MISSING]);
    expect(await loadImportedModel(engine, MISSING)).toBeNull();
    expect(importedModelState(MISSING)).toBe('missing');
    const bytes = bytesOf(tinyGlb({ size: [0.6, 0.6, 0.6] }));
    const kept = await keepModel(bytes);
    keepImportedModels([kept!.ref]);
    const scene = new THREE.Scene();
    const group = createFurnitureModel(engine, piece({ modelRef: kept!.ref }), false);
    scene.add(group);
    const shown = vi.fn();
    dressItemModel(engine, group, kept!.ref, false, shown);
    await loadImportedModel(engine, kept!.ref);
    expect(shown).toHaveBeenCalledOnce();
    expect(importedModelState(kept!.ref)).toBe('ready');
    retryImportedModel(engine, kept!.ref);
    expect(importedModelState(kept!.ref)).toBe('ready');
  });

  it('frees a model the house no longer names', async () => {
    const ref = `sha256-${'1'.repeat(64)}`;
    const model = await parseModel(engine, bytesOf(tinyGlb()));
    const dispose = vi.spyOn(model, 'dispose');
    setImportedModelForTests(ref, model);
    keepImportedModels([ref]);
    expect(dispose).not.toHaveBeenCalled();
    keepImportedModels([]);
    expect(dispose).toHaveBeenCalledOnce();
    expect(importedModelState(ref)).toBe('unknown');
  });

  it('puts the model in at once for the GLB export, and leaves the box where it is missing', async () => {
    const ref = `sha256-${'2'.repeat(64)}`;
    setImportedModelForTests(ref, await parseModel(engine, bytesOf(tinyGlb())));
    const ready = createFurnitureModel(engine, piece({ modelRef: ref }), false);
    fitModelNow(engine, ready, ref);
    expect(ready.getObjectByName('imported-model')).toBeDefined();
    const missing = createFurnitureModel(engine, piece({ modelRef: MISSING }), false);
    fitModelNow(engine, missing, MISSING);
    expect(missing.getObjectByName('imported-model')).toBeUndefined();
    expect(missing.children[0]!.visible).toBe(true);
  });

  it('marks no slot on a plain piece or a piece of another shape', () => {
    expect(hasModelSlot(createFurnitureModel(engine, piece(), false))).toBe(false);
    expect(hasModelSlot(createFurnitureModel(engine, piece({ type: 'sofa', modelRef: MISSING }), false))).toBe(false);
  });

  it('checks a stored model again before parsing it: a crafted file is missing, never parsed (blockers 1-3)', async () => {
    setModelBackendForTests(createMemoryModelBackend());
    const crafted = tinyGlb({ edit: (json) => { const accessor = (json.accessors as Record<string, unknown>[])[0]!; delete accessor.bufferView; accessor.count = 30_000_000; } });
    const kept = await keepModel(bytesOf(crafted));
    keepImportedModels([kept!.ref]);
    expect(await loadImportedModel(engine, kept!.ref)).toBeNull();
    expect(importedModelState(kept!.ref)).toBe('missing');
  });

  it('tries a missing model again on a later pin or when the tab is shown (minor 6)', async () => {
    const records = new Map<string, ArrayBuffer>();
    setModelBackendForTests(createMemoryModelBackend(records));
    const bytes = bytesOf(tinyGlb({ size: [0.9, 0.9, 0.9] }));
    const { hashModel } = await import('../lib/model-store');
    const ref = (await hashModel(bytes))!;
    keepImportedModels([ref]);
    expect(await loadImportedModel(engine, ref)).toBeNull();
    expect(importedModelState(ref)).toBe('missing');
    // Stored meanwhile (another tab, a slow IndexedDB that woke up).
    records.set(ref, bytes);
    keepImportedModels([ref]);
    expect(importedModelState(ref)).toBe('missing');
    keepImportedModels([ref], Date.now() + MODEL_RETRY_MS + 1);
    expect(importedModelState(ref)).toBe('loading');
    await loadImportedModel(engine, ref);
    expect(importedModelState(ref)).toBe('ready');
    // Shown again: at once, whatever the time.
    resetImportedModels();
    records.delete(ref);
    setModelBackendForTests(createMemoryModelBackend(records));
    keepImportedModels([ref]);
    await loadImportedModel(engine, ref);
    records.set(ref, bytes);
    retryMissingModels(true);
    expect(importedModelState(ref)).toBe('loading');
  });

  it('drops pieces waiting for a model once their group has left the scene (minor 7)', async () => {
    setModelBackendForTests(createMemoryModelBackend());
    const kept = await keepModel(bytesOf(tinyGlb({ size: [0.4, 0.4, 0.4] })));
    keepImportedModels([kept!.ref]);
    const scene = new THREE.Scene();
    const groups = Array.from({ length: 50 }, (_, i) => createFurnitureModel(engine, piece({ id: `p${i}`, modelRef: kept!.ref }), false));
    for (const group of groups) {
      scene.add(group);
      dressItemModel(engine, group, kept!.ref, false, () => undefined);
      scene.remove(group);
    }
    const last = createFurnitureModel(engine, piece({ id: 'last', modelRef: kept!.ref }), false);
    scene.add(last);
    const shown = vi.fn();
    dressItemModel(engine, last, kept!.ref, false, shown);
    expect(waitingPiecesForTests(kept!.ref)).toBe(1);
    await loadImportedModel(engine, kept!.ref);
    expect(shown).toHaveBeenCalledOnce();
    expect(groups.every((group) => group.getObjectByName('imported-model') === undefined)).toBe(true);
  });
});
