import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import {
  advanceGardenClock, gardenChoreDone, gardenChoreWanted, gardenLooks, resetGardenStoreForTests, setGardenSeason, syncGarden,
} from '../hooks/garden-store';
import { createFurnitureModel } from '../three/furniture-builders';
import { makeItem } from './__testfixtures__/fixtures';
import {
  MAX_GARDENS, RIPEN_DAYS, THIRSTY_DAYS, WILT_DAYS, advanceGarden, growthOf, isRipe, isThirsty, isWilted, parseGardens,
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
    expect([...reconcileGarden(planted, [bed]).plants.keys()]).toEqual(['veg']);
  });

  it('grows to full size, thirsts, wilts, and is watered by rain', () => {
    let care = reconcileGarden(reconcileGarden(null, []), [bed]);
    let plant = care.plants.get('veg')!;
    expect(plantLook(plant, 'vegetable-patch', care.day)).toEqual({ growth: 0, unripe: true });
    care = advanceGarden(care, THIRSTY_DAYS, false);
    plant = care.plants.get('veg')!;
    expect(isThirsty(plant, 'vegetable-patch', care.day)).toBe(true);
    care = advanceGarden(care, WILT_DAYS, false);
    plant = care.plants.get('veg')!;
    expect(isWilted(plant, 'vegetable-patch', care.day)).toBe(true);
    care = advanceGarden(care, 0.1, true);
    plant = care.plants.get('veg')!;
    expect(isWilted(plant, 'vegetable-patch', care.day)).toBe(false);
    expect(growthOf(plant, 'vegetable-patch', care.day)).toBeGreaterThan(0.9);
  });

  it('ripens a grown, watered patch, and picking starts it again', () => {
    let care = reconcileGarden(null, [bed]);
    care = waterPlant(care, 'veg');
    expect(isRipe(care.plants.get('veg')!, 'vegetable-patch', care.day)).toBe(true);
    care = pickPlant(care, 'veg');
    expect(isRipe(care.plants.get('veg')!, 'vegetable-patch', care.day)).toBe(false);
    care = waterPlant(advanceGarden(care, RIPEN_DAYS, false), 'veg');
    expect(isRipe(care.plants.get('veg')!, 'vegetable-patch', care.day)).toBe(true);
    expect(plantLook(care.plants.get('veg')!, 'vegetable-patch', care.day)).toBeNull();
  });

  it('stores and reads back the gardens, the last few houses, and refuses junk', () => {
    const gardens = new Map(Array.from({ length: MAX_GARDENS + 2 }, (_, i) => [`h${i}`, reconcileGarden(null, [bed])] as const));
    const back = parseGardens(serialiseGardens(gardens));
    expect(back.size).toBe(MAX_GARDENS);
    expect(back.get(`h${MAX_GARDENS + 1}`)?.plants.get('veg')).toEqual(gardens.get('h0')!.plants.get('veg'));
    expect(parseGardens('{bad').size).toBe(0);
    expect(parseGardens(JSON.stringify([['h', [1, [['__proto__', 1, 2, 'x'], ['ok', 1, 2, 3]]]]])).get('h')?.plants.size).toBe(1);
  });

  it('offers the chores only while the garden wants them, and never edits the house', () => {
    const items = [makeItem({ ...bed, width: 2, depth: 1.2, height: 0.45, position: { x: 0, z: 5 }, rotation: 0 })];
    const spots = gardenChoreSpots(items);
    const water = spots.find((spot) => spot.care === 'water')!;
    const harvest = spots.find((spot) => spot.care === 'harvest')!;
    expect(harvest.need).toBe('hunger');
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
  });
});
