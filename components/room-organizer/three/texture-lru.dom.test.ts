// @vitest-environment jsdom
import * as THREE from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeItem } from '../lib/__testfixtures__/fixtures';
import { buildFloorMaterial } from './floor-patterns';
import { renderItemLabels } from './item-labels';
import { clearTextureCaches, textureCacheEntries } from './texture-lru';
import { buildWallMaterial } from './wall-patterns';

// #559: the editor's procedural texture masters (wall and floor patterns,
// labels, …) live in module-level caches. Unmounting the editor calls
// `clearTextureCaches` (use-three-scene's cleanup), which must leave none
// holding a canvas, without touching the clones live materials render.

/** A 2D context that accepts any drawing call: jsdom has no canvas. */
function anyContext(): unknown {
  const target = function () {} as unknown as object;
  const any: unknown = new Proxy(target, {
    get: (_t, key) => (key === 'length' ? 0 : key === Symbol.toPrimitive ? () => 0 : any),
    set: () => true,
    apply: () => any,
  });
  return any;
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => anyContext() as never);
  clearTextureCaches();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('texture caches at editor unmount (#559)', () => {
  it('empties the real pattern and label caches and disposes their masters, not the live clones', () => {
    const wall = buildWallMaterial(THREE, { pattern: 'brick', color: '#aa3322', width: 4, height: 3 });
    const floor = buildFloorMaterial(THREE, { pattern: 'wood', color: '#8b5a2b', roomWidth: 4, roomDepth: 4 });
    const scene = new THREE.Scene();
    renderItemLabels(THREE, scene, [makeItem({ id: 'a', name: 'Sofa', position: { x: 0, z: 0 } })], 0);
    expect(wall.map).toBeInstanceOf(THREE.Texture);
    expect(floor.map).toBeInstanceOf(THREE.Texture);
    expect(textureCacheEntries()).toBeGreaterThanOrEqual(3);

    const disposed: THREE.Texture[] = [];
    const listen = (texture: THREE.Texture) => texture.addEventListener('dispose', () => disposed.push(texture));
    listen(wall.map!);
    listen(floor.map!);

    clearTextureCaches();
    expect(textureCacheEntries()).toBe(0);
    // The clones on screen are their materials' to free (disposeObject).
    expect(disposed).toEqual([]);

    // The next editor builds them again (the brick's master, and its relief maps where shown).
    buildWallMaterial(THREE, { pattern: 'brick', color: '#aa3322', width: 4, height: 3 });
    expect(textureCacheEntries()).toBeGreaterThanOrEqual(1);
  });
});
