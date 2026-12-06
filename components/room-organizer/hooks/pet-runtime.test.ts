import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { createNpcHandOff, type NpcHandOff } from '../lib/npc-bodies';
import * as THREE from '../three/three-runtime';
import { createPetRuntime, type PetInputs, type PetRuntime } from './pet-runtime';
import type { FurnitureItem } from '../lib/types';

// The figure's contact patch paints a canvas: a stand-in that draws nothing.
const noop: unknown = new Proxy(function () {}, {
  get: (_target, key) => (key === 'data' ? new Uint8ClampedArray(4) : noop),
  apply: () => noop,
});
beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => noop }) });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

const STEP = 1 / 30;

const pet = (x = 0, z = 0): FurnitureItem => makeItem({ id: 'pet', type: 'pet', category: 'people', width: 0.45, depth: 0.65, height: 0.4, position: { x, z } });

interface Sim {
  runtime: PetRuntime;
  handOff: NpcHandOff;
  inputs: PetInputs;
  scene: InstanceType<typeof THREE.Scene>;
  walking: boolean[];
}

function simulate(items: FurnitureItem[], hour = 12, seed = 1): Sim {
  const layout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items })] });
  const scene = new THREE.Scene();
  // The placed pet as the furniture effect builds it.
  const placed = new THREE.Group();
  placed.userData = { type: 'furniture', id: 'pet', floorIndex: 0 };
  placed.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4)));
  scene.add(placed);
  const handOff = createNpcHandOff();
  const inputs: PetInputs = {
    building: layout,
    pet: { floorIndex: 0, item: items.find((item) => item.type === 'pet')! },
    shownFrom: 0,
    shownTo: 0,
    handOff,
    hour,
    weather: 'clear',
    sunSite: null,
  };
  let state = seed;
  const random = (): number => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const walking: boolean[] = [];
  const runtime = createPetRuntime(THREE, scene, () => inputs, () => {}, random, (on) => walking.push(on));
  runtime.sync();
  return { runtime, handOff, inputs, scene, walking };
}

const petAt = (sim: Sim): { x: number; z: number } => ({ x: sim.handOff.pet!.collider.cx, z: sim.handOff.pet!.collider.cz });

describe('the pet and the player (#1123)', () => {
  it('keeps out of the way of a player who walks at it, again and again', () => {
    const sim = simulate([pet(0, 0)]);
    const player = sim.handOff.player;
    player.present = true;
    player.floorIndex = 0;
    player.x = -2.5;
    player.z = 0;
    // The player heads for the pet; its body stops them where they'd touch (0.25 m + 0.17 m).
    let touching = 0;
    for (let i = 0; i < 30 * 30; i++) {
      const at = petAt(sim);
      const gap = Math.hypot(at.x - player.x, at.z - player.z);
      if (gap > 0.45) {
        const stride = Math.min(1.1 * STEP, gap - 0.45);
        player.x += ((at.x - player.x) / gap) * stride;
        player.z += ((at.z - player.z) / gap) * stride;
      } else touching += STEP;
      sim.runtime.step(STEP);
    }
    // Over half a minute of being walked at, it stood in the way for moments only.
    expect(touching).toBeLessThan(1);
  });

  it('never sits for long right beside a player who stands still', () => {
    const sim = simulate([pet(0, 0)]);
    const player = sim.handOff.player;
    player.present = true;
    player.floorIndex = 0;
    player.x = 0.5;
    player.z = 0;
    let close = 0;
    let longest = 0;
    for (let i = 0; i < 30 * 120; i++) {
      sim.runtime.step(STEP);
      const at = petAt(sim);
      close = Math.hypot(at.x - player.x, at.z - player.z) < 0.6 ? close + STEP : 0;
      longest = Math.max(longest, close);
    }
    expect(longest).toBeLessThan(1.5);
  });

  it('does not stand at its bed while the player stands in front of it at night', () => {
    const bed = makeItem({ id: 'bed', type: 'pet-bed', category: 'people', width: 0.7, depth: 0.55, height: 0.2, position: { x: 0, z: -3.5 } });
    const sim = simulate([pet(-2, 0), bed], 23.5);
    const player = sim.handOff.player;
    player.present = true;
    player.floorIndex = 0;
    player.x = 0;
    player.z = -3.0;
    let close = 0;
    let longest = 0;
    for (let i = 0; i < 30 * 90; i++) {
      sim.runtime.step(STEP);
      const at = petAt(sim);
      close = Math.hypot(at.x - player.x, at.z - player.z) < 0.6 ? close + STEP : 0;
      longest = Math.max(longest, close);
    }
    expect(longest).toBeLessThan(1.5);
  });
});

describe('the pet and the walkers (#1123)', () => {
  it('is settled, for the walkers, while it naps in its bed', () => {
    const bed = makeItem({ id: 'bed', type: 'pet-bed', category: 'people', width: 0.7, depth: 0.55, height: 0.2, position: { x: 0, z: -3.5 } });
    const sim = simulate([pet(0, 0), bed], 23.5);
    let settled = false;
    for (let i = 0; i < 30 * 60 && !settled; i++) {
      sim.runtime.step(STEP);
      settled = sim.handOff.petSettled;
    }
    expect(settled).toBe(true);
    expect(sim.handOff.pet!.collider.bottom).toBeGreaterThan(0.05);
  });
});

describe('the pet parked (#1123)', () => {
  it('shows the placed pet while its storey is not drawn, and hides it again after', () => {
    const sim = simulate([pet(0, 0)]);
    const placed = sim.scene.children.find((child) => child.userData.type === 'furniture')!;
    expect(placed.layers.isEnabled(0)).toBe(false);
    expect(sim.walking).toEqual([true]);
    sim.inputs.shownFrom = 1;
    sim.inputs.shownTo = 1;
    sim.runtime.sync();
    expect(placed.layers.isEnabled(0)).toBe(true);
    expect(sim.handOff.pet).toBeNull();
    expect(sim.walking).toEqual([true, false]);
    sim.inputs.shownFrom = 0;
    sim.inputs.shownTo = 0;
    sim.runtime.sync();
    expect(placed.layers.isEnabled(0)).toBe(false);
    expect(sim.walking).toEqual([true, false, true]);
    sim.runtime.dispose();
    expect(placed.layers.isEnabled(0)).toBe(true);
    expect(sim.walking.at(-1)).toBe(false);
  });

  it('waits to show until the player moves off its spot', () => {
    const sim = simulate([pet(0, 0)]);
    sim.inputs.shownFrom = 1;
    sim.inputs.shownTo = 1;
    sim.runtime.sync();
    const player = sim.handOff.player;
    player.present = true;
    player.floorIndex = 0;
    player.x = 0.1;
    player.z = 0;
    sim.inputs.shownFrom = 0;
    sim.inputs.shownTo = 0;
    sim.runtime.sync();
    expect(sim.handOff.pet).toBeNull();
    sim.runtime.step(STEP);
    expect(sim.handOff.pet).toBeNull();
    player.x = 2;
    sim.runtime.step(STEP);
    expect(sim.handOff.pet).not.toBeNull();
  });
});

describe('the pet and doorways (#1123)', () => {
  it('never stops in the doorway of its flap', () => {
    const flap = makeItem({ id: 'flap', type: 'pet-flap', category: 'people', width: 0.36, depth: 0.05, height: 0.42, position: { x: 1, z: 3.975 } });
    const bbq = makeItem({ id: 'bbq', type: 'bbq', category: 'outdoor', width: 1, depth: 0.6, height: 1, position: { x: 0, z: 7 } });
    const sim = simulate([pet(0, 0), flap, bbq]);
    let still = 0;
    let longest = 0;
    let last = { x: Number.NaN, z: Number.NaN };
    let through = 0;
    for (let i = 0; i < 30 * 300; i++) {
      sim.runtime.step(STEP);
      const at = petAt(sim);
      const moved = Math.hypot(at.x - last.x, at.z - last.z) > 1e-4;
      last = at;
      const inDoorway = Math.hypot(at.x - 1, at.z - 4) < 0.5;
      if (inDoorway) through += 1;
      still = inDoorway && !moved ? still + STEP : 0;
      longest = Math.max(longest, still);
    }
    // It used the flap, and never lingered in it.
    expect(through).toBeGreaterThan(0);
    expect(longest).toBeLessThan(1);
  });
});
