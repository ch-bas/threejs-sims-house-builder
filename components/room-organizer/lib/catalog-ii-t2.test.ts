import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { iconForItem } from '../plotcraft/icon';
import { createFurnitureModel } from '../three/furniture-builders';
import { makeItem } from './__testfixtures__/fixtures';
import { FURNITURE_CATALOG } from './constants';
import { contactBlob } from './contact-shadow';
import { hasCollisions } from './geometry';
import { needOfType } from './npc-needs';
import { classifyRoom } from './room-score';
import { seatSurfaceHeight } from './seat-surface';
import type { CatalogItem, FurnitureItem } from './types';

// Catalogue II (#1032): sixteen bedroom and storage pieces.

const BEDROOM = ['single-bed', 'bunk-bed', 'cot', 'day-bed', 'vanity-table', 'chest-of-drawers', 'blanket-box'] as const;
const STORAGE = [
  'coat-stand', 'shoe-cabinet', 'sideboard', 'display-cabinet', 'filing-cabinet', 'cube-shelving', 'ladder-shelf', 'wine-rack', 'toy-box',
] as const;
const ADDED: readonly string[] = [...BEDROOM, ...STORAGE];

const catalog: readonly CatalogItem[] = FURNITURE_CATALOG;
const entry = (type: string): CatalogItem => {
  const found = catalog.find((candidate) => candidate.type === type);
  if (!found) throw new Error(`no catalogue entry for ${type}`);
  return found;
};
const placed = (type: string, id = type, x = 0): FurnitureItem => makeItem({ ...entry(type), id, position: { x, z: 0 } });

describe('Catalogue II, bedroom and storage (#1032)', () => {
  it('adds sixteen new types, one entry each', () => {
    expect(ADDED).toHaveLength(16);
    expect(new Set(ADDED).size).toBe(16);
    for (const type of ADDED) expect(catalog.filter((candidate) => candidate.type === type), type).toHaveLength(1);
  });

  it.each(BEDROOM)('files %s under bedroom', (type) => expect(entry(type).category).toBe('bedroom'));
  it.each(STORAGE)('files %s under storage', (type) => expect(entry(type).category).toBe('storage'));

  it.each(ADDED)('%s: a real-world size and a price on the catalogue scale', (type) => {
    const { width, depth, height, price } = entry(type);
    for (const size of [width, depth, height]) {
      expect(size).toBeGreaterThan(0.2);
      expect(size).toBeLessThan(2.2);
    }
    expect(price ?? 0).toBeGreaterThanOrEqual(50);
    expect(price ?? 0).toBeLessThanOrEqual(900);
  });

  it('keeps every bed long enough to lie on, the cot to cot size', () => {
    for (const type of ['single-bed', 'bunk-bed']) expect(entry(type).depth).toBeGreaterThanOrEqual(1.9);
    expect(entry('day-bed').width).toBeGreaterThanOrEqual(1.9);
    expect(entry('cot').depth).toBeLessThan(1.4);
  });

  it.each(ADDED)('%s: has its own builder, more than the fallback box', (type) => {
    const group = createFurnitureModel(THREE, placed(type), false);
    let meshes = 0;
    group.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) meshes += 1;
    });
    expect(meshes).toBeGreaterThan(1);
  });

  it('casts no shadow from the display cabinet glass (#551)', () => {
    const group = createFurnitureModel(THREE, placed('display-cabinet'), false);
    const glass = group.children.filter((child) => ((child as THREE.Mesh).material as THREE.Material | undefined)?.transparent === true);
    expect(glass).toHaveLength(1);
    expect(glass[0]!.castShadow).toBe(false);
  });

  it('maps every new type to a glyph of its own kind', () => {
    const expected: Record<string, string> = {
      'single-bed': 'bed', 'bunk-bed': 'bunk-bed', cot: 'bed', 'day-bed': 'sofa', 'vanity-table': 'mirror',
      'chest-of-drawers': 'dresser', 'blanket-box': 'box', 'coat-stand': 'coat-stand', 'shoe-cabinet': 'cabinet',
      sideboard: 'dresser', 'display-cabinet': 'cabinet', 'filing-cabinet': 'nightstand', 'cube-shelving': 'grid',
      'ladder-shelf': 'bookshelf', 'wine-rack': 'grid', 'toy-box': 'box',
    };
    // A category that has no glyph, so only the type map can answer.
    for (const type of ADDED) expect(iconForItem(type, 'no-such-category'), type).toBe(expected[type]);
  });

  it('makes a bedroom of any bed or a cot', () => {
    for (const type of ['single-bed', 'bunk-bed', 'cot', 'day-bed']) expect(classifyRoom([{ type }]), type).toBe('bedroom');
    expect(classifyRoom([{ type: 'chest-of-drawers' }, { type: 'wardrobe' }])).toBeNull();
  });

  it('lets the player sit on a bed\'s mattress, the lower bunk and the day bed', () => {
    expect(seatSurfaceHeight(placed('single-bed'))).toBeCloseTo(0.5, 1);
    expect(seatSurfaceHeight(placed('bunk-bed'))).toBeCloseTo(0.45, 1);
    expect(seatSurfaceHeight(placed('day-bed'))).toBeCloseTo(0.46, 1);
    expect(seatSurfaceHeight(placed('cot'))).toBeNull();
  });

  it('gives every new piece a contact shadow', () => {
    for (const type of ADDED) expect(contactBlob(placed(type)), type).not.toBeNull();
  });

  it('tucks a chair under the vanity table, not under the chest of drawers', () => {
    const chair = makeItem({ id: 'chair', type: 'chair', width: 0.5, depth: 0.5, height: 0.8, position: { x: 0, z: 0 } });
    const vanity = placed('vanity-table', 'vanity');
    const chest = placed('chest-of-drawers', 'chest');
    expect(hasCollisions(chair, [chair, vanity], 10, 10)).toBe(false);
    expect(hasCollisions(chair, [chair, chest], 10, 10)).toBe(true);
  });

  it('keeps a lamp on the sideboard, the chest and the vanity table', () => {
    for (const type of ['sideboard', 'chest-of-drawers', 'vanity-table', 'shoe-cabinet']) {
      const lamp = makeItem({ id: 'lamp', type: 'lamp', width: 0.3, depth: 0.3, height: 1.5, position: { x: 0, z: 0 } });
      const surface = placed(type, 'surface');
      expect(hasCollisions(lamp, [lamp, surface], 10, 10), type).toBe(false);
    }
  });

  it('makes the toy box a place to play', () => {
    expect(needOfType('toy-box')).toBe('fun');
  });
});
