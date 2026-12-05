import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { dragCollisionTint } from '../hooks/use-item-drag';
import { buildTV } from './builders/builders-electronics';
import { ROOM_OBJECT_TAGS } from './room-builder';
import { TV_GLOW_COLOR, TV_GLOW_INTENSITY, applyTvScreens, clearTvPlayerOff, isTvScreen, setTvPlayerOff, setWatchedTvs, togglePlayerTv, tvLit, tvWatched } from './tv-screens';
import type { BuilderContext } from './builder-utils';
import type { FurnitureItem } from '../lib/types';

const TV: FurnitureItem = { id: 'tv', type: 'tv', name: 'TV Stand', width: 1.5, depth: 0.4, height: 0.5, color: '#2C3E50', icon: '', position: { x: 0, z: 0 } };

function placed(id: string): THREE.Group {
  const context = { THREE, item: { ...TV, id }, hasCollision: false, baseColor: 0x2c3e50, opacity: 1 } as unknown as BuilderContext;
  const group = buildTV(context);
  group.userData.type = ROOM_OBJECT_TAGS.Furniture;
  group.userData.id = id;
  return group;
}

function materials(group: THREE.Object3D): THREE.MeshStandardMaterial[] {
  const found: THREE.MeshStandardMaterial[] = [];
  group.traverse((node) => {
    const material = (node as THREE.Mesh).material;
    if (material && !Array.isArray(material)) found.push(material as THREE.MeshStandardMaterial);
  });
  return found;
}

const glowing = (group: THREE.Object3D) => materials(group).filter((material) => material.emissive.getHex() !== 0);

describe('applyTvScreens (#910)', () => {
  it('lights only the screen of a TV switched on, with no light added', () => {
    const scene = new THREE.Scene();
    const on = placed('on');
    const off = placed('off');
    scene.add(on, off);
    const programs = materials(on).map((material) => material.version);
    expect(applyTvScreens(scene, new Set(['on']))).toBe(true);
    const lit = glowing(on);
    expect(lit).toHaveLength(1);
    expect(lit[0]!.emissive.getHex()).toBe(TV_GLOW_COLOR);
    expect(lit[0]!.emissiveIntensity).toBe(TV_GLOW_INTENSITY);
    expect(glowing(off)).toHaveLength(0);
    // Uniforms only: no material asks for a new program, no light joins.
    expect(materials(on).map((material) => material.version)).toEqual(programs);
    let lights = 0;
    scene.traverse((node) => {
      if ((node as THREE.Light).isLight) lights += 1;
    });
    expect(lights).toBe(0);
  });

  it('writes absolutely: switching off restores the built screen, and a repeat changes nothing', () => {
    const scene = new THREE.Scene();
    const tv = placed('tv');
    scene.add(tv);
    const before = materials(tv).map((material) => [material.emissive.getHex(), material.emissiveIntensity]);
    applyTvScreens(scene, new Set(['tv']));
    expect(applyTvScreens(scene, new Set(['tv']))).toBe(false);
    expect(applyTvScreens(scene, new Set())).toBe(true);
    expect(materials(tv).map((material) => [material.emissive.getHex(), material.emissiveIntensity])).toEqual(before);
  });

  it('walks nothing while no TV is on and none is lit', () => {
    const scene = new THREE.Scene();
    const tv = placed('tv');
    scene.add(tv);
    const traverse = vi.spyOn(tv, 'traverse');
    expect(applyTvScreens(scene, new Set())).toBe(false);
    expect(traverse).not.toHaveBeenCalled();
    // Lit once, switching off walks the screens to darken them, then stops again.
    applyTvScreens(scene, new Set(['tv']));
    expect(applyTvScreens(scene, new Set())).toBe(true);
    expect(glowing(tv)).toHaveLength(0);
    traverse.mockClear();
    expect(applyTvScreens(scene, new Set())).toBe(false);
    expect(traverse).not.toHaveBeenCalled();
  });

  it('leaves every other item alone, whatever its id', () => {
    const scene = new THREE.Scene();
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ emissive: 0x222222 }));
    const group = new THREE.Group();
    group.add(lamp);
    group.userData.type = ROOM_OBJECT_TAGS.Furniture;
    group.userData.id = 'lamp';
    scene.add(group);
    expect(applyTvScreens(scene, new Set(['lamp']))).toBe(false);
    expect((lamp.material as THREE.MeshStandardMaterial).emissive.getHex()).toBe(0x222222);
  });
});

describe('setWatchedTvs (#910)', () => {
  it('a walker watching lights the TV, and its leaving darkens it', () => {
    const scene = new THREE.Scene();
    const tv = placed('tv');
    scene.add(tv);
    expect(setWatchedTvs(scene, new Set(['tv']))).toBe(true);
    expect(glowing(tv)).toHaveLength(1);
    // An equal set, even a new object, changes nothing.
    expect(setWatchedTvs(scene, new Set(['tv']))).toBe(false);
    expect(setWatchedTvs(scene, new Set())).toBe(true);
    expect(glowing(tv)).toHaveLength(0);
  });

  it("never turns off what the player switched on, and the player's switch never darkens a watched TV", () => {
    const scene = new THREE.Scene();
    const tv = placed('tv');
    scene.add(tv);
    applyTvScreens(scene, new Set(['tv']));
    setWatchedTvs(scene, new Set(['tv']));
    expect(setWatchedTvs(scene, new Set())).toBe(false);
    expect(glowing(tv)).toHaveLength(1);
    setWatchedTvs(scene, new Set(['tv']));
    expect(applyTvScreens(scene, new Set())).toBe(false);
    expect(glowing(tv)).toHaveLength(1);
    // A kept or rebuilt group lands on the same picture from either set.
    const rebuilt = placed('tv');
    scene.remove(tv);
    scene.add(rebuilt);
    applyTvScreens(scene, new Set());
    expect(glowing(rebuilt)).toHaveLength(1);
  });

  it('keeps the sets of two scenes apart', () => {
    const a = new THREE.Scene();
    const b = new THREE.Scene();
    const tvA = placed('tv');
    const tvB = placed('tv');
    a.add(tvA);
    b.add(tvB);
    setWatchedTvs(a, new Set(['tv']));
    applyTvScreens(b, new Set());
    expect(glowing(tvA)).toHaveLength(1);
    expect(glowing(tvB)).toHaveLength(0);
  });
});

describe("the player's switch on a watched TV (#910)", () => {
  it('reads lit from either set, and the player switching it off wins over the walker', () => {
    const scene = new THREE.Scene();
    const tv = placed('tv');
    scene.add(tv);
    applyTvScreens(scene, new Set());
    expect(tvLit(scene, 'tv')).toBe(false);
    setWatchedTvs(scene, new Set(['tv']));
    expect(tvLit(scene, 'tv')).toBe(true);
    expect(tvWatched(scene, 'tv')).toBe(true);
    // Off: dark, though the walker still watches.
    expect(setTvPlayerOff(scene, 'tv', true)).toBe(true);
    expect(tvLit(scene, 'tv')).toBe(false);
    expect(glowing(tv)).toHaveLength(0);
    expect(setTvPlayerOff(scene, 'tv', true)).toBe(false);
    // The walker leaving and coming back changes nothing.
    setWatchedTvs(scene, new Set());
    setWatchedTvs(scene, new Set(['tv']));
    expect(glowing(tv)).toHaveLength(0);
    // On again: the override goes.
    expect(setTvPlayerOff(scene, 'tv', false)).toBe(true);
    expect(glowing(tv)).toHaveLength(1);
  });

  it("the player's own switch still lights it under the override, and leaving EXPLORE clears the override", () => {
    const scene = new THREE.Scene();
    const tv = placed('tv');
    scene.add(tv);
    setWatchedTvs(scene, new Set(['tv']));
    setTvPlayerOff(scene, 'tv', true);
    applyTvScreens(scene, new Set(['tv']));
    expect(tvLit(scene, 'tv')).toBe(true);
    applyTvScreens(scene, new Set());
    expect(glowing(tv)).toHaveLength(0);
    expect(clearTvPlayerOff(scene)).toBe(true);
    expect(glowing(tv)).toHaveLength(1);
    expect(clearTvPlayerOff(scene)).toBe(false);
  });

  it('an edit keeps the overrides of TVs still there and drops a deleted one', () => {
    const scene = new THREE.Scene();
    scene.add(placed('a'), placed('b'));
    setWatchedTvs(scene, new Set(['a', 'b']));
    setTvPlayerOff(scene, 'a', true);
    setTvPlayerOff(scene, 'b', true);
    clearTvPlayerOff(scene, (id) => id === 'a');
    expect(tvLit(scene, 'a')).toBe(false);
    expect(tvLit(scene, 'b')).toBe(true);
  });
});

describe("the player's E on a TV (togglePlayerTv, #910)", () => {
  /** The store's session set and its toggle, with the screens painted as the store's effect would. */
  function playerStore(scene: THREE.Scene) {
    let on = new Set<string>();
    const switchTv = (id: string) => {
      on = new Set(on);
      if (on.has(id)) on.delete(id);
      else on.add(id);
      applyTvScreens(scene, on);
    };
    return { get on() { return on; }, switchTv };
  }

  it('on a TV a walker watches: E switches it off and it stays dark while they sit; E again lights it for good', () => {
    const scene = new THREE.Scene();
    const tv = placed('tv');
    scene.add(tv);
    const store = playerStore(scene);
    applyTvScreens(scene, store.on);
    setWatchedTvs(scene, new Set(['tv']));
    expect(tvLit(scene, 'tv', store.on)).toBe(true);
    expect(togglePlayerTv(scene, 'tv', store.on, store.switchTv)).toBe(true);
    expect(tvLit(scene, 'tv', store.on)).toBe(false);
    expect(tvWatched(scene, 'tv')).toBe(true);
    expect(glowing(tv)).toHaveLength(0);
    togglePlayerTv(scene, 'tv', store.on, store.switchTv);
    expect(store.on.has('tv')).toBe(true);
    expect(glowing(tv)).toHaveLength(1);
    // The walker leaves: the player's switch keeps it on.
    setWatchedTvs(scene, new Set());
    expect(glowing(tv)).toHaveLength(1);
  });

  it('on a TV nobody watches it is the plain switch', () => {
    const scene = new THREE.Scene();
    const tv = placed('tv');
    scene.add(tv);
    const store = playerStore(scene);
    togglePlayerTv(scene, 'tv', store.on, store.switchTv);
    expect(glowing(tv)).toHaveLength(1);
    togglePlayerTv(scene, 'tv', store.on, store.switchTv);
    expect(store.on.size).toBe(0);
    expect(glowing(tv)).toHaveLength(0);
    // No override was left behind: a walker who sits down lights it.
    setWatchedTvs(scene, new Set(['tv']));
    expect(glowing(tv)).toHaveLength(1);
  });

  it('switching off one the player and a walker both have on darkens it', () => {
    const scene = new THREE.Scene();
    const tv = placed('tv');
    scene.add(tv);
    const store = playerStore(scene);
    store.switchTv('tv');
    setWatchedTvs(scene, new Set(['tv']));
    togglePlayerTv(scene, 'tv', store.on, store.switchTv);
    expect(store.on.size).toBe(0);
    expect(glowing(tv)).toHaveLength(0);
  });
});

describe('a drag over a lit TV (#910)', () => {
  it("tints the stand but never the screen, so a walker switching it off mid-drag isn't undone on release", () => {
    const scene = new THREE.Scene();
    const tv = placed('tv');
    scene.add(tv);
    setWatchedTvs(scene, new Set(['tv']));
    const screen = glowing(tv)[0]!;
    expect(isTvScreen(screen)).toBe(true);
    dragCollisionTint(tv, true);
    expect(screen.emissive.getHex()).toBe(TV_GLOW_COLOR);
    expect(materials(tv).filter((material) => !isTvScreen(material)).every((material) => material.emissive.getHex() === 0x7f1d1d)).toBe(true);
    // The walker gets up mid-drag; the drop must leave the screen dark.
    setWatchedTvs(scene, new Set());
    dragCollisionTint(tv, false);
    expect(glowing(tv)).toHaveLength(0);
  });
});
