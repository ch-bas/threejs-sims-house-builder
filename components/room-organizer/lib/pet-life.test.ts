import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { isPeoplesBed } from './career/house-world';
import { FURNITURE_CATALOG, isFigureItem } from './constants';
import { floorKeepOut } from './floor-keep-out';
import { t } from './i18n';
import { gardenNavInput, hasGarden } from './npc-garden';
import { MAX_PATH_POINTS, buildNpcNav, cellAt, findNpcPath, isOutdoorCell } from './npc-path';
import {
  CAT_TREE_PERCH,
  PET_BED_CUSHION,
  type PetNeeds,
  type PetSpot,
  choosePetPlan,
  decayPetNeeds,
  findPetSpots,
  floorsWithout,
  hasPetFlapOut,
  headingTo,
  livingPetOf,
  petFlapDoors,
  petFlapNote,
  petNavItems,
  refillPetNeed,
  sunnySpots,
} from './pet-life';
import type { FurnitureItem, RoomLayout } from './types';

const pet = (id: string, x = 0, z = 0): FurnitureItem =>
  makeItem({ id, type: 'pet', name: 'Pet', category: 'people', width: 0.45, depth: 0.65, height: 0.4, position: { x, z } });
const bed = (x: number, z: number, rotation = 0): FurnitureItem =>
  makeItem({ id: 'bed', type: 'pet-bed', name: 'Pet Bed', category: 'people', width: 0.7, depth: 0.55, height: 0.2, position: { x, z }, rotation });
const bowl = (x: number, z: number, rotation = 0): FurnitureItem =>
  makeItem({ id: 'bowl', type: 'pet-bowl', name: 'Pet Bowls', category: 'people', width: 0.4, depth: 0.22, height: 0.09, position: { x, z }, rotation });
const tree = (x: number, z: number): FurnitureItem =>
  makeItem({ id: 'tree', type: 'cat-tree', name: 'Cat Tree', category: 'people', width: 0.6, depth: 0.6, height: 1.3, position: { x, z } });
const flap = (x: number, z: number, rotation = 0): FurnitureItem =>
  makeItem({ id: 'flap', type: 'pet-flap', name: 'Pet Flap', category: 'people', width: 0.36, depth: 0.05, height: 0.42, position: { x, z }, rotation });
const windowAt = (x: number, z: number, rotation = 0): FurnitureItem =>
  makeItem({ id: `w${x}:${z}`, type: 'window', name: 'Window', category: 'structure', width: 1.2, depth: 0.12, height: 1.2, position: { x, z }, rotation });

const FOOTPRINT = { width: 8, height: 8 };
const NEEDS_MET: PetNeeds = { hunger: 1, energy: 1, company: 1 };
const never = () => 0.99;
const always = () => 0;

describe('the pet that lives (#1123)', () => {
  it('is the first placed pet, lowest storey first; one per house', () => {
    const floors = [makeFloor({ items: [makeItem({ id: 'sofa' })] }), makeFloor({ items: [pet('upstairs'), pet('second')] })];
    expect(livingPetOf(floors)).toMatchObject({ floorIndex: 1, item: { id: 'upstairs' } });
    expect(livingPetOf([makeFloor({ items: [pet('down')] }), ...floors])?.item.id).toBe('down');
    expect(livingPetOf([makeFloor({ items: [] })])).toBeNull();
  });

  it('leaves the walking pet out of the floors the others bump into, and keeps the array when there is none', () => {
    const floors = [makeFloor({ items: [pet('p'), makeItem({ id: 'sofa' })] }), makeFloor({ items: [] })];
    expect(floorsWithout(floors, null)).toBe(floors);
    expect(floorsWithout(floors, 'nobody')).toBe(floors);
    const without = floorsWithout(floors, 'p');
    expect(without[0]!.items.map((item) => item.id)).toEqual(['sofa']);
    expect(without[1]).toBe(floors[1]);
  });
});

describe('the pet spots (#1123)', () => {
  it('a bed: settled in the middle on the cushion, arriving in front of it', () => {
    const [spot] = findPetSpots([bed(1, 1)]);
    expect(spot).toMatchObject({ kind: 'bed', x: 1, z: 1, lift: 0.2 * PET_BED_CUSHION });
    expect(spot!.approachZ).toBeGreaterThan(1 + 0.55 / 2);
    expect(spot!.approachX).toBeCloseTo(1);
  });

  it('a bowl turned to face +x: the pet stands to its +x side, facing it', () => {
    const [spot] = findPetSpots([bowl(0, 0, Math.PI / 2)]);
    expect(spot!.x).toBeGreaterThan(0.11);
    expect(spot!.z).toBeCloseTo(0);
    // Facing back toward the bowl: its nose points to -x.
    expect(Math.sin(spot!.heading)).toBeCloseTo(-1);
    expect(spot!.lift).toBe(0);
  });

  it('a cat tree: up on the perch', () => {
    const [spot] = findPetSpots([tree(2, -1)]);
    expect(spot).toMatchObject({ kind: 'tree', x: 2, z: -1 });
    expect(spot!.lift).toBeCloseTo(1.3 * CAT_TREE_PERCH);
  });

  it('heads from one point to another', () => {
    expect(headingTo(0, 0, 0, 1)).toBeCloseTo(0);
    expect(headingTo(0, 0, 1, 0)).toBeCloseTo(Math.PI / 2);
  });
});

describe('patches of sun (#1123)', () => {
  // A window in the south wall (z = +4), the sun high in the south.
  const south = windowAt(0, 4);
  const highSouth = { x: 0, y: 0.8, z: 0.6, strength: 1 };

  it('lie on the floor inside a window the sun shines through, further in for a lower sun', () => {
    const [spot] = sunnySpots([south], FOOTPRINT, highSouth);
    expect(spot).toBeDefined();
    expect(spot!.kind).toBe('sun');
    expect(spot!.z).toBeLessThan(4);
    expect(spot!.x).toBeCloseTo(0);
    const [low] = sunnySpots([south], FOOTPRINT, { x: 0, y: 0.4, z: 0.9, strength: 1 });
    expect(low!.z).toBeLessThan(spot!.z);
    // It lies down facing the window.
    expect(Math.cos(spot!.heading)).toBeCloseTo(1);
  });

  it('there are none from a sun behind the wall, a weak sun or one too low', () => {
    expect(sunnySpots([south], FOOTPRINT, { x: 0, y: 0.8, z: -0.6, strength: 1 })).toEqual([]);
    expect(sunnySpots([south], FOOTPRINT, { ...highSouth, strength: 0.2 })).toEqual([]);
    expect(sunnySpots([south], FOOTPRINT, { x: 0, y: 0.05, z: 1, strength: 1 })).toEqual([]);
    expect(sunnySpots([makeItem({ id: 'sofa', position: { x: 0, z: 3 } })], FOOTPRINT, highSouth)).toEqual([]);
  });
});

describe('what the pet does next (#1123)', () => {
  const spots: PetSpot[] = findPetSpots([bed(-2, -2), bowl(2, 2), tree(2, -2)]);

  it('eats when hungry, naps when tired, sleeps at night', () => {
    expect(choosePetPlan({ ...NEEDS_MET, hunger: 0.1 }, spots, [], 0, 0, 12, never)).toMatchObject({ kind: 'eat', spot: { kind: 'bowl' } });
    expect(choosePetPlan({ ...NEEDS_MET, energy: 0.1 }, spots, [], -1.5, -1.5, 12, never)).toMatchObject({ kind: 'nap', spot: { kind: 'bed' } });
    expect(choosePetPlan(NEEDS_MET, spots, [], 0, 0, 2, never)).toMatchObject({ kind: 'nap', spot: { kind: 'bed' } });
  });

  it('goes after the nearest person when lonely, or now and then', () => {
    const people = [{ x: 3, z: 3 }, { x: 1, z: 0 }];
    expect(choosePetPlan({ ...NEEDS_MET, company: 0.1 }, spots, people, 0, 0, 12, never)).toMatchObject({ kind: 'follow', person: 1 });
    expect(choosePetPlan(NEEDS_MET, spots, people, 0, 0, 12, always).kind).toBe('follow');
    expect(choosePetPlan(NEEDS_MET, spots, [], 0, 0, 12, never).kind).toBe('wander');
  });

  it('climbs the cat tree now and then, and passes over spots it cannot reach', () => {
    expect(choosePetPlan(NEEDS_MET, spots, [], 0, 0, 12, always)).toMatchObject({ kind: 'perch', spot: { kind: 'tree' } });
    const noBowl = (spot: PetSpot) => spot.kind !== 'bowl';
    expect(choosePetPlan({ ...NEEDS_MET, hunger: 0 }, spots, [], 0, 0, 12, never, noBowl).kind).toBe('wander');
  });

  it('needs run down and are met by using things', () => {
    const needs = { ...NEEDS_MET };
    decayPetNeeds(needs, 60);
    expect(needs.hunger).toBeLessThan(1);
    expect(needs.company).toBeLessThan(needs.energy);
    decayPetNeeds(needs, 1e6);
    expect(needs).toEqual({ hunger: 0, energy: 0, company: 0 });
    refillPetNeed(needs, 'eat');
    refillPetNeed(needs, 'nap');
    refillPetNeed(needs, 'follow');
    expect(needs).toEqual({ hunger: 1, energy: 1, company: 1 });
  });
});

describe('the pet flap (#1123)', () => {
  const bbq = makeItem({ id: 'bbq', type: 'bbq', name: 'BBQ', category: 'outdoor', width: 1, depth: 0.6, height: 1, position: { x: 0, z: 7 } });

  it('in an outside wall is a door-sized way out on the wall line, for the pet only', () => {
    const doors = petFlapDoors([flap(1, 3.975)], FOOTPRINT);
    expect(doors).toHaveLength(1);
    expect(doors[0]).toMatchObject({ type: 'door', position: { x: 1, z: 4 }, rotation: 0 });
    const east = petFlapDoors([flap(3.975, -1, Math.PI / 2)], FOOTPRINT);
    expect(east[0]).toMatchObject({ position: { x: 4, z: -1 }, rotation: Math.PI / 2 });
    expect(petFlapDoors([flap(0, 0)], FOOTPRINT)).toEqual([]);
    expect(hasPetFlapOut([flap(0, 0)], FOOTPRINT)).toBe(false);
  });

  it('keeps the way out within the wall by a corner', () => {
    const [door] = petFlapDoors([flap(3.9, 3.975)], FOOTPRINT);
    expect(door!.position!.x + door!.width / 2).toBeCloseTo(4);
    expect(door!.position!.z).toBe(4);
  });

  it('says why a flap leads nowhere: upstairs, off an outside wall, or no garden', () => {
    expect(petFlapNote(flap(1, 3.975), FOOTPRINT, 1, true)).toBe(t('aItem.petFlapUpstairs'));
    expect(petFlapNote(flap(0, 0), FOOTPRINT, 0, true)).toBe(t('aItem.petFlapNoWall'));
    expect(petFlapNote(flap(1, 3.975), FOOTPRINT, 0, false)).toBe(t('aItem.petFlapNoGarden'));
    expect(petFlapNote(flap(1, 3.975), FOOTPRINT, 0, true)).toBeNull();
    expect(petFlapNote(bed(0, 0), FOOTPRINT, 0, false)).toBeNull();
    const layout: RoomLayout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: [flap(1, 3.975)] })] });
    expect(hasGarden(layout)).toBe(false);
    expect(hasGarden({ ...layout, floors: [makeFloor({ items: [flap(1, 3.975), bbq] })] })).toBe(true);
  });

  it('leaves the pets and flaps out of the pet nav and adds the way out on the ground storey only', () => {
    const items = [pet('p'), flap(1, 3.975), bed(-2, -2)];
    expect(petNavItems(items, 0, FOOTPRINT).map((item) => item.type)).toEqual(['pet-bed', 'door']);
    expect(petNavItems(items, 1, FOOTPRINT).map((item) => item.type)).toEqual(['pet-bed']);
  });

  it('joins the garden to the house for the pet: a route from the kitchen out to the barbecue', () => {
    const layout: RoomLayout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: [flap(1, 3.975), bbq] })] });
    const items = petNavItems(layout.floors[0]!.items, 0, FOOTPRINT);
    const building = { ...layout, floors: [{ ...layout.floors[0]!, items }] };
    // The walkers have no way out: no door.
    expect(gardenNavInput(layout, 0)).toBeNull();
    const outdoor = gardenNavInput(building, 0);
    expect(outdoor).not.toBeNull();
    const nav = buildNpcNav({ items, interiorWalls: [], keepOut: floorKeepOut(building, 0), roomWidth: 8, roomDepth: 8, outdoor });
    expect(nav?.outdoor).not.toBeNull();
    const goal = cellAt(nav!, 0, 5.5);
    expect(isOutdoorCell(nav!, goal)).toBe(true);
    const path = new Float32Array(MAX_PATH_POINTS * 2);
    expect(findNpcPath(nav!, 0, 0, goal, path)).toBeGreaterThan(0);
  });
});

describe('the pet things are furniture (#1123)', () => {
  it('only people and the pet are figures in the People tab', () => {
    const figures = FURNITURE_CATALOG.filter((entry) => entry.category === 'people' && isFigureItem(entry)).map((entry) => entry.type);
    expect(figures).toEqual(['person', 'pet']);
    for (const type of ['pet-bed', 'pet-bowl', 'cat-tree', 'pet-flap']) expect(isFigureItem({ type, category: 'people' })).toBe(false);
  });

  it('a pet bed is not a bed people sleep in', () => {
    expect(isPeoplesBed('pet-bed')).toBe(false);
    for (const type of ['bed', 'single-bed', 'bunk-bed', 'day-bed', 'wall-bed']) expect(isPeoplesBed(type)).toBe(true);
    expect(isPeoplesBed('flowerbed')).toBe(false);
  });
});
