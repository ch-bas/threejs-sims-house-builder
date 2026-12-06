import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { floorKeepOut } from '../lib/floor-keep-out';
import { gardenChoreSpots } from '../lib/garden-chores';
import { createNpcBody } from '../lib/npc-bodies';
import { gardenNavInput, onTheLot } from '../lib/npc-garden';
import { findNeedSpots } from '../lib/npc-needs';
import { MAX_PATH_POINTS, type NpcNav, buildNpcNav, isFreeAt } from '../lib/npc-path';
import { findNpcSeats } from '../lib/npc-seats';
import { gardenChoreWanted, resetGardenStoreForTests, syncGarden } from './garden-store';
import { type NpcState, stepNpcs } from './use-npcs';
import type { FurnitureItem } from '../lib/types';

const FRAME = 1 / 60;

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function walker(x: number, z: number, needs: NpcState['needs']): NpcState {
  const group = new THREE.Group();
  return {
    group,
    position: { x, z },
    speed: 1,
    scale: 1,
    mode: 'pause',
    phase: 0,
    pause: 0,
    repaintSettle: 0,
    seat: null,
    target: { x: 0, z: 0 },
    lift: 0,
    rig: null,
    anim: null,
    path: new Float32Array(MAX_PATH_POINTS * 2),
    pathLength: 0,
    pathIndex: 0,
    destination: -1,
    goal: { x: 0, z: 0 },
    arrivalHeading: Number.NaN,
    standHeading: Number.NaN,
    stuck: 0,
    body: createNpcBody(x, z, 0, 0),
    needs,
    seeking: null,
    using: null,
    asleep: false,
  };
}

const PATCH = makeItem({
  id: 'veg', type: 'vegetable-patch', name: 'Vegetable Patch', category: 'outdoor', width: 1.6, depth: 1, height: 0.45, position: { x: 1.5, z: 7.5 }, rotation: 0,
});
const ITEMS: FurnitureItem[] = [
  makeItem({ id: 'back', type: 'door', name: 'Door', width: 0.9, depth: 0.12, height: 2.05, position: { x: 0, z: 4 } }),
  makeItem({ id: 'stove', type: 'stove', name: 'Stove', width: 0.6, depth: 0.6, height: 0.9, position: { x: -3, z: -3.6 } }),
  PATCH,
];

describe('the harvest chore (#1122)', () => {
  afterEach(() => resetGardenStoreForTests());

  it('a hungry walker picks the ripe patch, is not fed by picking, cooks it at the stove and is fed there', () => {
    const layout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: ITEMS })] });
    const floor = layout.floors[0]!;
    const nav = buildNpcNav({
      items: floor.items,
      interiorWalls: [],
      keepOut: floorKeepOut(layout, 0),
      roomWidth: layout.width,
      roomDepth: layout.height,
      outdoor: gardenNavInput(layout, 0),
    }) as NpcNav;
    const seatList = findNpcSeats(floor.items, { isFree: (x, z) => isFreeAt(nav, x, z), blockers: nav.colliders });
    const seats = new Map(seatList.map((seat) => [seat.key, seat]));
    const spots = [...findNeedSpots(floor.items, seatList), ...gardenChoreSpots(floor.items).filter((spot) => onTheLot(nav, spot.x, spot.z))];
    const harvest = spots.find((spot) => spot.care === 'harvest')!;
    // The garden first seen: the patch is grown and its crop ripe.
    syncGarden('house', [{ id: 'veg', type: 'vegetable-patch', exposed: true }]);
    expect(gardenChoreWanted(harvest)).toBe(true);

    // Standing by the patch, far from the stove: the ripe crop is the nearest food.
    const npc = walker(1.5, 6.4, { hunger: 0.05, energy: 1, fun: 1, hygiene: 1 });
    const random = seeded(1122);
    let picked = false;
    let hungerAtPatch = Number.NaN;
    let cooking = false;
    for (let t = 0; t < 90 && !(cooking && npc.needs.hunger > 0.5); t += FRAME) {
      stepNpcs([npc], FRAME, nav, 0, random, seats, null, spots, 12);
      if (!picked && !gardenChoreWanted(harvest)) {
        picked = true;
        hungerAtPatch = npc.needs.hunger;
      }
      if (picked && npc.chore === 'cook') cooking = true;
      // Through the whole stop at the patch, picking feeds no one.
      if (picked && !cooking && npc.mode === 'pause') expect(npc.needs.hunger).toBeLessThanOrEqual(hungerAtPatch + 1e-9);
    }
    expect(picked).toBe(true);
    expect(hungerAtPatch).toBeLessThan(0.1);
    expect(cooking).toBe(true);
    // Cooked at the stove (and eaten): now it is fed.
    expect(npc.needs.hunger).toBeGreaterThan(0.5);
    expect(Math.hypot(npc.position.x + 3, npc.position.z + 3.6)).toBeLessThan(1.5);
  });
});
