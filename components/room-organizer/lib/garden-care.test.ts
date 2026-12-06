import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import {
  advanceGardenClock, gardenChoreDone, gardenChoreWanted, gardenLooks, resetGardenStoreForTests, setGardenSeason, syncGarden,
} from '../hooks/garden-store';
import { layoutStore } from '../hooks/use-layout-store';
import { createFurnitureModel } from '../three/furniture-builders';
import { makeItem } from './__testfixtures__/fixtures';
import {
  GARDEN_DAY_HOURS, GONE_DAYS, MAX_GARDENS, MAX_GONE, RIPEN_DAYS, THIRSTY_DAYS, WILT_DAYS, advanceGarden, growthOf, isRipe, isThirsty, isWilted, parseGardens,
  pickPlant, plantLook, reconcileGarden, serialiseGardens, waterPlant,
} from './garden-care';
import { gardenChoreSpots } from './garden-chores';

const bed = { id: 'veg', type: 'vegetable-patch' };
const tree = { id: 'oak', type: 'tree' };

describe('the growing garden (#1122)', () => {
  afterEach(() => resetGardenStoreForTests());

  it('counts what is there when the garden is first seen as grown, and plants what comes later today', () => {
    const first = reconcileGarden(null, [tree, { id: 'sofa', type: 'sofa' }]);
    expect([...first.plants.keys()]).toEqual(['oak']);
    expect(growthOf(first.plants.get('oak')!, 'tree', first.day)).toBe(1);
    const later = advanceGarden(first, 2, false);
    const planted = reconcileGarden(later, [tree, bed]);
    expect(growthOf(planted.plants.get('veg')!, 'vegetable-patch', planted.day)).toBe(0);
    expect(reconcileGarden(planted, [tree, bed])).toBe(planted);
    // Taken away, the tree is remembered (gone), not drawn or tended.
    const felled = reconcileGarden(planted, [bed]);
    expect(felled.plants.get('oak')?.gone).toBe(planted.day);
    expect(reconcileGarden(felled, [bed])).toBe(felled);
  });

  it('brings a plant back as it was after an undo, a paste or a design option switched back, for a while', () => {
    // The review's repro: undo of a deleted grown tree replants it young.
    let care = reconcileGarden(null, [{ id: 't', type: 'tree' }]);
    care = advanceGarden(care, 10, false);
    expect(plantLook(care.plants.get('t')!, 'tree', care.day, true)).toBeNull();
    care = reconcileGarden(care, []);
    care = reconcileGarden(care, [{ id: 't', type: 'tree' }]);
    expect(care.plants.get('t')).toEqual({ planted: -1000, watered: 0, picked: -1000 });
    expect(plantLook(care.plants.get('t')!, 'tree', care.day, true)).toBeNull();
    // Gone longer than GONE_DAYS: forgotten, and planted anew if it comes back.
    care = reconcileGarden(care, []);
    care = advanceGarden(care, GONE_DAYS + 0.5, false);
    expect(care.plants.has('t')).toBe(false);
    care = reconcileGarden(care, [{ id: 't', type: 'tree' }]);
    expect(growthOf(care.plants.get('t')!, 'tree', care.day)).toBe(0);
  });

  it('remembers only the latest MAX_GONE plants taken away', () => {
    const many = Array.from({ length: MAX_GONE + 30 }, (_, i) => ({ id: `p${i}`, type: 'bush' }));
    let care = reconcileGarden(null, []);
    for (const plant of many) {
      care = reconcileGarden(care, [plant]);
      care = advanceGarden(care, 0.001, false);
    }
    care = reconcileGarden(care, []);
    const gone = [...care.plants].filter(([, plant]) => plant.gone !== undefined).map(([id]) => id);
    expect(gone.length).toBe(MAX_GONE);
    expect(gone).toContain(`p${many.length - 1}`);
    expect(gone).not.toContain('p0');
    // Kept through storage.
    expect(parseGardens(serialiseGardens(new Map([['h', care]]))).get('h')?.plants.get(`p${many.length - 1}`)?.gone).toBeDefined();
  });

  it('lets only beds out on the ground storey\'s lot go thirsty or wilt; others are always watered', () => {
    let care = reconcileGarden(reconcileGarden(null, []), [bed]);
    care = advanceGarden(care, WILT_DAYS + 1, false);
    const plant = care.plants.get('veg')!;
    expect(isWilted(plant, 'vegetable-patch', care.day, true)).toBe(true);
    expect(isThirsty(plant, 'vegetable-patch', care.day, false)).toBe(false);
    expect(isWilted(plant, 'vegetable-patch', care.day, false)).toBe(false);
    expect(isRipe(plant, 'vegetable-patch', care.day, false)).toBe(true);
    expect(plantLook(plant, 'vegetable-patch', care.day, false)).toBeNull();
  });

  it('grows to full size, thirsts, wilts, and is watered by rain', () => {
    let care = reconcileGarden(reconcileGarden(null, []), [bed]);
    let plant = care.plants.get('veg')!;
    expect(plantLook(plant, 'vegetable-patch', care.day, true)).toEqual({ growth: 0, unripe: true });
    care = advanceGarden(care, THIRSTY_DAYS, false);
    plant = care.plants.get('veg')!;
    expect(isThirsty(plant, 'vegetable-patch', care.day, true)).toBe(true);
    care = advanceGarden(care, WILT_DAYS, false);
    plant = care.plants.get('veg')!;
    expect(isWilted(plant, 'vegetable-patch', care.day, true)).toBe(true);
    care = advanceGarden(care, 0.1, true);
    plant = care.plants.get('veg')!;
    expect(isWilted(plant, 'vegetable-patch', care.day, true)).toBe(false);
    expect(growthOf(plant, 'vegetable-patch', care.day)).toBeGreaterThan(0.9);
  });

  it('ripens a grown, watered patch, and picking starts it again', () => {
    let care = reconcileGarden(null, [bed]);
    care = waterPlant(care, 'veg');
    expect(isRipe(care.plants.get('veg')!, 'vegetable-patch', care.day, true)).toBe(true);
    care = pickPlant(care, 'veg');
    expect(isRipe(care.plants.get('veg')!, 'vegetable-patch', care.day, true)).toBe(false);
    care = waterPlant(advanceGarden(care, RIPEN_DAYS, false), 'veg');
    expect(isRipe(care.plants.get('veg')!, 'vegetable-patch', care.day, true)).toBe(true);
    expect(plantLook(care.plants.get('veg')!, 'vegetable-patch', care.day, true)).toBeNull();
  });

  it('stores and reads back the gardens, the last few houses, and refuses junk', () => {
    const gardens = new Map(Array.from({ length: MAX_GARDENS + 2 }, (_, i) => [`h${i}`, reconcileGarden(null, [bed])] as const));
    const back = parseGardens(serialiseGardens(gardens));
    expect(back.size).toBe(MAX_GARDENS);
    expect(back.get(`h${MAX_GARDENS + 1}`)?.plants.get('veg')).toEqual(gardens.get('h0')!.plants.get('veg'));
    expect(parseGardens('{bad').size).toBe(0);
    expect(parseGardens(JSON.stringify([['h', [1, [['__proto__', 1, 2, 'x'], ['ok', 1, 2, 3]]]]])).get('h')?.plants.size).toBe(1);
  });

  it('makes a garden day three to five days of the time cycle', () => {
    expect(GARDEN_DAY_HOURS / 24).toBeGreaterThanOrEqual(3);
    expect(GARDEN_DAY_HOURS / 24).toBeLessThanOrEqual(5);
  });

  it('offers the chores only while the garden wants them, and never edits the house', () => {
    const items = [makeItem({ ...bed, width: 2, depth: 1.2, height: 0.45, position: { x: 0, z: 5 }, rotation: 0 })];
    const spots = gardenChoreSpots(items);
    const water = spots.find((spot) => spot.care === 'water')!;
    const harvest = spots.find((spot) => spot.care === 'harvest')!;
    // Sought by the hungry; picking itself feeds no one (hooks/use-npcs.chores.test).
    expect(harvest.need).toBe('hunger');
    const house = layoutStore.getState();
    let houseChanges = 0;
    const stop = layoutStore.subscribe(() => {
      houseChanges += 1;
    });
    syncGarden('house', [{ id: 'other', type: 'sofa' }]);
    syncGarden('house', items);
    expect(gardenLooks().get('veg')).toEqual({ growth: 0, unripe: true });
    expect(gardenChoreWanted(water)).toBe(false);
    advanceGardenClock(1, false);
    expect(gardenChoreWanted(water)).toBe(true);
    gardenChoreDone(water);
    expect(gardenChoreWanted(water)).toBe(false);
    advanceGardenClock(3, true);
    expect(gardenChoreWanted(harvest)).toBe(true);
    gardenChoreDone(harvest);
    expect(gardenChoreWanted(harvest)).toBe(false);
    setGardenSeason('winter');
    expect(gardenChoreWanted({ care: 'snowman', itemId: 's', itemType: 'snowman' })).toBe(true);
    setGardenSeason(null);
    expect(gardenChoreWanted({ care: 'snowman', itemId: 's', itemType: 'snowman' })).toBe(false);
    stop();
    // Time passing and chores done: the house itself is untouched, and so is its history.
    expect(houseChanges).toBe(0);
    expect(layoutStore.getState()).toBe(house);
  });

  it('never asks for water on a bed indoors or upstairs', () => {
    const items = [makeItem({ ...bed, width: 2, depth: 1.2, height: 0.45, position: { x: 0, z: 0 }, rotation: 0 })];
    const water = gardenChoreSpots(items).find((spot) => spot.care === 'water')!;
    syncGarden('house', []);
    syncGarden('house', [{ id: 'veg', type: 'vegetable-patch', exposed: false }]);
    advanceGardenClock(WILT_DAYS + 1, false);
    expect(gardenChoreWanted(water)).toBe(false);
    expect(gardenLooks().get('veg')?.wilted).toBeUndefined();
  });

  it('draws a young plant smaller inside its box, a wilted one lower, an unripe patch without its crop', () => {
    const oak = makeItem({ id: 'oak', type: 'tree', width: 1.4, depth: 1.4, height: 3.8, color: '#2E7D32', position: { x: 0, z: 0 } });
    const size = (group: THREE.Object3D) => new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
    const full = size(createFurnitureModel(THREE, oak, false));
    const young = size(createFurnitureModel(THREE, oak, false, undefined, 0, undefined, undefined, { growth: 0 }));
    expect(young.y).toBeLessThan(full.y * 0.4);
    const wilted = size(createFurnitureModel(THREE, oak, false, undefined, 0, undefined, undefined, { wilted: true }));
    expect(wilted.y).toBeLessThan(full.y);
    const bare = createFurnitureModel(THREE, oak, false, undefined, 0, undefined, undefined, { season: 'winter' });
    expect(size(bare).y).toBeLessThan(full.y);
    const patch = makeItem({ id: 'veg', type: 'vegetable-patch', width: 2, depth: 1.2, height: 0.45, color: '#8D6E63', position: { x: 0, z: 0 } });
    const count = (group: THREE.Object3D) => group.children.length;
    expect(count(createFurnitureModel(THREE, patch, false, undefined, 0, undefined, undefined, { unripe: true }))).toBe(count(createFurnitureModel(THREE, patch, false)) - 2);
    // A young bed keeps its frame and soil at full size; only the planting is smaller, growing from the soil.
    const fullBed = createFurnitureModel(THREE, patch, false);
    const youngBed = createFurnitureModel(THREE, patch, false, undefined, 0, undefined, undefined, { growth: 0, unripe: true });
    expect(size(youngBed).x).toBeCloseTo(size(fullBed).x, 5);
    expect(size(youngBed).z).toBeCloseTo(size(fullBed).z, 5);
    const soilTop = 0.45 * 0.62 - 0.04;
    const lowest = (group: THREE.Object3D, index: number) => new THREE.Box3().setFromObject(group.children[index]!).min.y;
    // The lettuces (third part) still sit on the soil, not sunk into it.
    expect(lowest(youngBed, 2)).toBeGreaterThan(soilTop - 0.01);
    expect(new THREE.Box3().setFromObject(youngBed.children[2]!).getSize(new THREE.Vector3()).x).toBeLessThan(
      new THREE.Box3().setFromObject(fullBed.children[2]!).getSize(new THREE.Vector3()).x * 0.4
    );
    const flowerbed = makeItem({ id: 'fb', type: 'flowerbed', width: 1.2, depth: 0.6, height: 0.3, color: '#E91E63', position: { x: 0, z: 0 } });
    expect(size(createFurnitureModel(THREE, flowerbed, false, undefined, 0, undefined, undefined, { growth: 0 })).x).toBeCloseTo(size(createFurnitureModel(THREE, flowerbed, false)).x, 5);
  });
});
