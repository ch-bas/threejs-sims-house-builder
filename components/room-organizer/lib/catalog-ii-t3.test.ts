import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { iconForItem } from '../plotcraft/icon';
import { createFurnitureModel } from '../three/furniture-builders';
import { makeItem } from './__testfixtures__/fixtures';
import { FURNITURE_CATALOG } from './constants';
import { contactBlob } from './contact-shadow';
import { hasCollisions, openingUnderDecor } from './geometry';
import { HUNG_CEILING_CLEARANCE, isCeilingHung, isWallHung, mountBand } from './mount-band';
import { findNeedSpots, needOfType } from './npc-needs';
import { classifyRoom } from './room-score';
import type { CatalogItem, FurnitureItem } from './types';

// Catalogue II (#1033): kitchen, bathroom and utility.
const KITCHEN = ['kitchen-island', 'cooker-hood', 'wall-cupboard', 'oven-tower', 'american-fridge', 'corner-counter'];
const BATHROOM = ['double-vanity', 'freestanding-bath', 'corner-shower', 'towel-rail', 'mirror-cabinet'];
const UTILITY = ['tumble-dryer', 'laundry-basket', 'radiator', 'boiler', 'ironing-board'];
const TYPES = [...KITCHEN, ...BATHROOM, ...UTILITY];
const HUNG = ['cooker-hood', 'wall-cupboard', 'towel-rail', 'mirror-cabinet', 'radiator', 'boiler'];

const catalog: readonly CatalogItem[] = FURNITURE_CATALOG;
const entry = (type: string): CatalogItem => {
  const found = catalog.filter((candidate) => candidate.type === type);
  expect(found, type).toHaveLength(1);
  return found[0]!;
};
const placed = (type: string, extra: Partial<FurnitureItem> = {}): FurnitureItem => makeItem({ ...entry(type), id: type, ...extra });
const build = (item: FurnitureItem, storeyHeight?: number): THREE.Group => {
  const group = createFurnitureModel(THREE, item, false, storeyHeight);
  group.updateMatrixWorld(true);
  return group;
};
const meshes = (group: THREE.Object3D): THREE.Mesh[] => {
  const found: THREE.Mesh[] = [];
  group.traverse((node) => {
    if (node instanceof THREE.Mesh) found.push(node);
  });
  return found;
};
/** The mesh may pass its box by a cap's curve, no more. */
const SLACK = 0.01;

describe('catalogue II: kitchen, bathroom and utility (#1033)', () => {
  it('adds sixteen new types, each once, under the kitchen and bathroom categories', () => {
    expect(new Set(TYPES).size).toBe(16);
    for (const type of TYPES) expect(['kitchen', 'bathroom'], type).toContain(entry(type).category);
    for (const type of KITCHEN) expect(entry(type).category).toBe('kitchen');
  });

  it.each(TYPES)('%s: a real-world size and a price on the catalogue scale', (type) => {
    const { width, depth, height, price } = entry(type);
    for (const size of [width, depth, height]) {
      expect(size).toBeGreaterThanOrEqual(0.08);
      expect(size).toBeLessThanOrEqual(2.2);
    }
    expect(price ?? 0).toBeGreaterThan(0);
    expect(price ?? 0).toBeLessThanOrEqual(2000);
  });

  it.each(TYPES)('%s: built by its own builder, not the fallback box', (type) => {
    expect(meshes(build(placed(type))).length).toBeGreaterThan(1);
  });

  it.each(TYPES)('%s: the mesh stays inside its catalogue box and mount band', (type) => {
    const item = placed(type);
    const box = new THREE.Box3().setFromObject(build(item));
    const band = mountBand(item);
    expect(box.min.x).toBeGreaterThanOrEqual(-item.width / 2 - SLACK);
    expect(box.max.x).toBeLessThanOrEqual(item.width / 2 + SLACK);
    expect(box.min.z).toBeGreaterThanOrEqual(-item.depth / 2 - SLACK);
    expect(box.max.z).toBeLessThanOrEqual(item.depth / 2 + SLACK);
    expect(box.min.y).toBeGreaterThanOrEqual(band.bottom - SLACK);
    expect(box.max.y).toBeLessThanOrEqual(band.top + SLACK);
  });

  it.each(TYPES)('%s: has its own catalogue icon', (type) => {
    // Without the category, an unmapped type falls back to the box glyph.
    const icon = iconForItem(type);
    if (type === 'laundry-basket') expect(icon).toBe('box');
    else expect(icon).not.toBe('box');
  });
});

describe('the hung pieces hang like wall decor (#1033)', () => {
  it('flags exactly the six wall pieces as wall-hung', () => {
    expect(TYPES.filter(isWallHung)).toEqual(HUNG);
    for (const type of HUNG) expect(isCeilingHung(type)).toBe(false);
  });

  it.each(HUNG)('%s: hangs off the floor, under the ceiling of a 3 m storey, its back off the wall', (type) => {
    const item = placed(type);
    const band = mountBand(item);
    expect(band.bottom).toBeGreaterThan(0);
    expect(band.top).toBeLessThanOrEqual(3 - HUNG_CEILING_CLEARANCE);
    const box = new THREE.Box3().setFromObject(build(item));
    expect(box.min.y).toBeCloseTo(band.bottom, 2);
    expect(Math.abs(box.max.y - band.top)).toBeLessThan(0.01);
    expect(box.min.z).toBeGreaterThan(-item.depth / 2 + 1e-4);
  });

  it.each(HUNG)('%s: fits under a 1.2 m loft ceiling where mountBand says', (type) => {
    const item = placed(type);
    const band = mountBand(item, 1.2);
    expect(band.top).toBeLessThanOrEqual(1.2 - HUNG_CEILING_CLEARANCE + 1e-9);
    expect(band.bottom).toBeGreaterThanOrEqual(0);
    const box = new THREE.Box3().setFromObject(build(item, 1.2));
    expect(box.min.y).toBeCloseTo(band.bottom, 2);
    expect(Math.abs(box.max.y - band.top)).toBeLessThan(0.01);
  });

  it('hangs the cooker hood over a stove and the wall cupboard over a counter without a collision', () => {
    const stove = placed('stove', { id: 'stove', type: 'stove', width: 0.7, depth: 0.65, height: 0.9, position: { x: 0, z: -1.675 } });
    const hood = placed('cooker-hood', { position: { x: 0, z: -1.75 } });
    expect(hasCollisions(hood, [stove, hood], 4, 4)).toBe(false);
    const counter = makeItem({ id: 'counter', type: 'counter', width: 1.2, depth: 0.6, height: 0.9, position: { x: 1.2, z: -1.7 } });
    const cupboard = placed('wall-cupboard', { position: { x: 1.2, z: -1.825 } });
    expect(hasCollisions(cupboard, [counter, cupboard], 4, 4)).toBe(false);
  });

  it('hangs the mirror cabinet clear of the double vanity under it', () => {
    const vanity = placed('double-vanity', { position: { x: 0, z: -1.75 } });
    const cabinet = placed('mirror-cabinet', { position: { x: 0, z: -1.93 } });
    expect(hasCollisions(cabinet, [vanity, cabinet], 4, 4)).toBe(false);
  });

  it('still collides with other wall decor where the bands meet', () => {
    const cupboard = placed('wall-cupboard', { position: { x: 0, z: -1.8 } });
    const clock = makeItem({ id: 'clock', type: 'wall-clock', width: 0.5, depth: 0.08, height: 0.5, position: { x: 0, z: -1.96 } });
    expect(hasCollisions(cupboard, [cupboard, clock], 4, 4)).toBe(true);
  });

  it('counts as covering a door or window it hangs over (openingUnderDecor)', () => {
    const door = makeItem({ id: 'door', type: 'door', width: 0.9, depth: 0.12, height: 2.05, position: { x: 0, z: -2 } });
    const rail = placed('towel-rail', { position: { x: 0, z: -2 + 0.06 + 0.05 } });
    expect(openingUnderDecor(rail, [door])?.id).toBe('door');
    const window = makeItem({ id: 'window', type: 'window', width: 1.2, depth: 0.12, height: 1.2, position: { x: 0, z: -2 } });
    // A radiator stands under the sill, as it should.
    const radiator = placed('radiator', { position: { x: 0, z: -2 + 0.06 + 0.05 } });
    expect(openingUnderDecor(radiator, [window])).toBeNull();
    const cupboard = placed('wall-cupboard', { position: { x: 0, z: -2 + 0.06 + 0.175 } });
    expect(openingUnderDecor(cupboard, [window])?.id).toBe('window');
  });
});

describe('what the new pieces are for (#1033)', () => {
  it('feeds a walker from the American fridge and the oven tower, and washes one at the bath, shower and vanity', () => {
    expect(needOfType('american-fridge')).toBe('hunger');
    expect(needOfType('oven-tower')).toBe('hunger');
    for (const type of ['freestanding-bath', 'corner-shower', 'double-vanity']) expect(needOfType(type)).toBe('hygiene');
    for (const type of ['towel-rail', 'radiator', 'boiler', 'laundry-basket', 'cooker-hood']) expect(needOfType(type)).toBeNull();
  });

  it('offers a spot in front of each of them', () => {
    const items = ['american-fridge', 'oven-tower', 'freestanding-bath', 'corner-shower', 'double-vanity'].map((type, i) => placed(type, { position: { x: i * 2, z: 0 } }));
    const spots = findNeedSpots(items, []);
    expect(spots.map((spot) => spot.itemType).sort()).toEqual(['american-fridge', 'corner-shower', 'double-vanity', 'freestanding-bath', 'oven-tower']);
    for (const spot of spots) expect(spot.z).toBeGreaterThan(0);
  });

  it('makes a kitchen from the new appliances and worktops, and a bathroom with the double vanity', () => {
    expect(classifyRoom([{ type: 'american-fridge' }, { type: 'oven-tower' }, { type: 'kitchen-island' }])).toBe('kitchen');
    expect(classifyRoom([{ type: 'fridge' }, { type: 'stove' }, { type: 'corner-counter' }])).toBe('kitchen');
    expect(classifyRoom([{ type: 'toilet' }, { type: 'double-vanity' }])).toBe('bathroom');
    expect(classifyRoom([{ type: 'american-fridge' }, { type: 'kitchen-island' }])).toBeNull();
  });

  it('gives the standing pieces a contact shadow, raised for the bath on feet and the ironing board, none for the hung ones', () => {
    for (const type of ['kitchen-island', 'oven-tower', 'american-fridge', 'corner-counter', 'double-vanity', 'corner-shower', 'tumble-dryer', 'laundry-basket']) {
      expect(contactBlob(placed(type))?.raised, type).toBe(false);
    }
    for (const type of ['freestanding-bath', 'ironing-board']) expect(contactBlob(placed(type))?.raised, type).toBe(true);
    for (const type of HUNG) expect(contactBlob(placed(type)), type).toBeNull();
  });

  it('lets a lamp stand on the island and the corner counter', () => {
    for (const type of ['kitchen-island', 'corner-counter']) {
      const surface = placed(type);
      const lamp = makeItem({ id: 'lamp', type: 'lamp', width: 0.3, depth: 0.3, height: 1.5, position: { x: 0, z: 0 } });
      expect(hasCollisions(lamp, [surface, lamp], 4, 4), type).toBe(false);
    }
  });
});
