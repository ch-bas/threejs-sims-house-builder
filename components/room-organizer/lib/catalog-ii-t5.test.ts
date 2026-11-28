import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { iconForItem } from '../plotcraft/icon';
import { createFurnitureModel } from '../three/furniture-builders';
import { makeItem } from './__testfixtures__/fixtures';
import { FURNITURE_CATALOG } from './constants';
import { contactBlob } from './contact-shadow';
import { collisionReason } from './geometry';
import { isCeilingHung, isWallHung, mountBand } from './mount-band';
import { collectLampLights, isNightLit } from './night-lights';
import { findGardenSpots } from './npc-garden';
import { findNeedSpots, needOfType } from './npc-needs';
import { findNpcSeats } from './npc-seats';
import { hasSeatSurface, seatSurfaceHeight } from './seat-surface';
import type { FloorLayout, FurnitureItem } from './types';

/** Catalogue II, track 5 (#1035): decor, lighting and garden. */
const INDOOR = ['chandelier', 'wall-light', 'arc-floor-lamp', 'upright-piano', 'aquarium', 'hifi-speakers', 'cactus', 'indoor-palm'] as const;
const GARDEN = ['sun-lounger', 'parasol', 'hammock', 'swing-set', 'trampoline', 'garden-shed', 'vegetable-patch', 'fire-pit'] as const;
const TYPES = [...INDOOR, ...GARDEN];

const entry = (type: string) => {
  const found = FURNITURE_CATALOG.filter((c) => c.type === type);
  expect(found, type).toHaveLength(1);
  return found[0]!;
};
const placed = (type: string, x = 0, z = 0, rotation = 0): FurnitureItem => makeItem({ ...entry(type), id: `${type}-1`, position: { x, z }, rotation });

describe('Catalogue II decor, lighting and garden entries (#1035)', () => {
  it('adds sixteen new types, each once', () => {
    expect(new Set(TYPES).size).toBe(16);
    for (const type of TYPES) entry(type);
  });

  it.each(TYPES)('%s: a real size, a price on the scale and an en-GB name', (type) => {
    const item = entry(type);
    for (const size of [item.width, item.depth, item.height]) {
      expect(size).toBeGreaterThan(0);
      expect(size).toBeLessThanOrEqual(3.2);
    }
    expect(item.price).toBeGreaterThan(0);
    expect(item.price).toBeLessThanOrEqual(3000);
    expect(item.name).not.toMatch(/color|center|meter/i);
  });

  it('puts the garden items in the outdoor category and the rest indoors', () => {
    for (const type of GARDEN) expect(entry(type).category).toBe('outdoor');
    for (const type of INDOOR) expect(entry(type).category).not.toBe('outdoor');
  });

  it.each(TYPES)('%s: has its own builder and a glyph', (type) => {
    const group = createFurnitureModel(THREE, placed(type), false);
    // The fallback is a single box.
    let meshes = 0;
    group.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) meshes += 1;
    });
    expect(meshes).toBeGreaterThan(1);
    // Mapped by type: with no category to fall back on, an unmapped type gets the generic glyph.
    expect(iconForItem(type)).not.toBe(iconForItem('unknown-type'));
  });

  it('variants carry names and colours only', () => {
    for (const type of TYPES) {
      const variants = (entry(type) as { variants?: ReadonlyArray<{ name: string; color: string }> }).variants ?? [];
      for (const variant of variants) expect(Object.keys(variant).sort()).toEqual(['color', 'name']);
    }
  });
});

describe('Catalogue II lights and hung pieces (#1035)', () => {
  it('hangs the chandelier from the ceiling and the wall light on the wall', () => {
    expect(isWallHung('chandelier') && isCeilingHung('chandelier')).toBe(true);
    expect(isWallHung('wall-light') && !isCeilingHung('wall-light')).toBe(true);
    const chandelier = mountBand(placed('chandelier'), 3);
    expect(chandelier.top).toBe(3);
    expect(chandelier.bottom).toBeCloseTo(3 - entry('chandelier').height);
    const wall = mountBand(placed('wall-light'), 3);
    expect(wall.bottom).toBeGreaterThan(1.4);
    expect(wall.top).toBeLessThan(3 - 0.05);
  });

  it('lights the three lamps from the pool, not the aquarium or the fire pit', () => {
    for (const type of ['chandelier', 'wall-light', 'arc-floor-lamp']) expect(isNightLit(type), type).toBe(true);
    for (const type of ['aquarium', 'fire-pit']) expect(isNightLit(type), type).toBe(false);
  });

  it('puts each bulb inside its mesh', () => {
    const floor: FloorLayout = { id: 'f', name: 'G', floorColor: '#fff', items: ['chandelier', 'wall-light', 'arc-floor-lamp'].map((t) => placed(t)) };
    const lights = collectLampLights([floor], { activeFloorIndex: 0, showAllFloors: false });
    expect(lights).toHaveLength(3);
    for (const [index, light] of lights.entries()) {
      const item = floor.items[index]!;
      const box = new THREE.Box3().setFromObject(createFurnitureModel(THREE, item, false, 3));
      expect(light.y, item.type).toBeGreaterThan(box.min.y);
      expect(light.y, item.type).toBeLessThan(box.max.y);
    }
  });
});

describe('Catalogue II needs and seats (#1035)', () => {
  it('the piano, the trampoline and the swing set meet fun', () => {
    for (const type of ['upright-piano', 'trampoline', 'swing-set']) expect(needOfType(type), type).toBe('fun');
    const spots = findNeedSpots([placed('upright-piano')], []);
    expect(spots.map((spot) => spot.need)).toEqual(['fun']);
    // In front of the keyboard, on +z.
    expect(spots[0]!.z).toBeGreaterThan(entry('upright-piano').depth / 2);
  });

  it('the sun lounger and the hammock are seats with a sitting height', () => {
    for (const type of ['sun-lounger', 'hammock']) {
      expect(hasSeatSurface({ type }), type).toBe(true);
      const height = seatSurfaceHeight(placed(type))!;
      expect(height).toBeGreaterThan(0.25);
      expect(height).toBeLessThan(0.65);
      expect(findNpcSeats([placed(type)]).length, type).toBeGreaterThan(0);
    }
  });

  it('garden walkers rest on the sun lounger and the hammock', () => {
    const items = [placed('sun-lounger', 0, 8), placed('hammock', 4, 8)];
    const spots = findGardenSpots(items, findNpcSeats(items));
    expect(new Set(spots.map((spot) => spot.itemType))).toEqual(new Set(['sun-lounger', 'hammock']));
    expect(spots.every((spot) => spot.need === 'energy')).toBe(true);
  });

  it('the solid indoor pieces get a contact shadow; the arc lamp, hung pieces and garden ones do not', () => {
    for (const type of ['upright-piano', 'aquarium', 'hifi-speakers', 'cactus', 'indoor-palm']) expect(contactBlob(placed(type)), type).not.toBeNull();
    for (const type of ['arc-floor-lamp', 'chandelier', 'wall-light', ...GARDEN]) expect(contactBlob(placed(type)), type).toBeNull();
  });
});

describe('Catalogue II garden items keep off the house (#1035)', () => {
  it.each(GARDEN)('%s: refused on or across the 10 x 8 house, fine on the lot', (type) => {
    const item = entry(type);
    const off = 5 + Math.max(item.width, item.depth) / 2 + 0.1;
    expect(collisionReason(placed(type, 0, 0), [], 10, 8)).toEqual({ kind: 'building' });
    expect(collisionReason(placed(type, 5, 0), [], 10, 8)).toEqual({ kind: 'building' });
    expect(collisionReason(placed(type, off, 0), [], 10, 8)).toBeNull();
  });
});
