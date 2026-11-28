import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { iconForItem } from '../plotcraft/icon';
import { createFurnitureModel } from '../three/furniture-builders';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { FURNITURE_CATALOG } from './constants';
import { contactBlob } from './contact-shadow';
import { collisionReason } from './geometry';
import { isCeilingHung, isWallHung, mountBand, pendantBulbY } from './mount-band';
import { arcLampShade, collectLampLights, isNightLit } from './night-lights';
import { findGardenSpots, reachableGardenSpots } from './npc-garden';
import { findNeedSpots, householdLacks, needOfType } from './npc-needs';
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
  it('the piano meets fun indoors; the trampoline and the swing set are garden fun, not a second spot', () => {
    expect(needOfType('upright-piano')).toBe('fun');
    const spots = findNeedSpots([placed('upright-piano')], []);
    expect(spots.map((spot) => spot.need)).toEqual(['fun']);
    // In front of the keyboard, on +z.
    expect(spots[0]!.z).toBeGreaterThan(entry('upright-piano').depth / 2);
    for (const type of ['trampoline', 'swing-set']) {
      expect(needOfType(type), type).toBeNull();
      const item = placed(type, 0, 9, Math.PI);
      const garden = findGardenSpots([item], []);
      expect(garden.map((spot) => [spot.key, spot.need])).toEqual([[`${item.id}:front`, 'fun']]);
      // At its front (turned to face −z: toward the house), facing back at it.
      expect(garden[0]!.z).toBeCloseTo(9 - (entry(type).depth / 2 + 0.35));
    }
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

describe('Catalogue II follow-ups (#1035)', () => {
  const backDoor = makeItem({ id: 'back', type: 'door', name: 'Door', width: 0.9, depth: 0.12, height: 2.05, position: { x: 0, z: 4 }, rotation: 0 });
  const house = (items: FurnitureItem[]) => makeLayout({ width: 8, height: 8, floors: [makeFloor({ items })] });
  const bbq = makeItem({ id: 'bbq', type: 'bbq', name: 'BBQ Grill', category: 'outdoor', width: 0.8, depth: 0.6, height: 1.1, position: { x: 3, z: 7 }, rotation: Math.PI });
  const pool = makeItem({ id: 'pool', type: 'pool', name: 'Swimming Pool', category: 'outdoor', width: 4, depth: 2.5, height: 0.1, position: { x: 2, z: -8 } });

  it('the trampoline and the swing set through a door are something to do for the household', () => {
    for (const type of ['trampoline', 'swing-set']) {
      const item = placed(type, 0, 7.5, Math.PI);
      expect(householdLacks(house([backDoor, item]))[0]!.lacks, type).not.toContain('fun');
      expect(householdLacks(house([item]))[0]!.lacks, type).toContain('fun');
      expect(reachableGardenSpots(house([backDoor, item])).map((spot) => spot.itemId), type).toEqual([item.id]);
    }
  });

  it('existing garden fun is unchanged: the barbecue at its front, the pool at both long sides', () => {
    const spots = findGardenSpots([bbq, pool], []);
    expect(spots.map((spot) => spot.key)).toEqual(['bbq:front', 'pool:front', 'pool:back']);
    expect(spots[0]!.x).toBeCloseTo(3);
    expect(spots[0]!.z).toBeCloseTo(7 - (0.3 + 0.35));
    expect(spots[0]!.heading).toBeCloseTo(Math.PI + Math.PI);
    expect(spots[2]!.z).toBeCloseTo(-8 - (1.25 + 0.35));
  });

  it('the hammock and the sun lounger take one person each; other seats keep the width rule', () => {
    for (const type of ['hammock', 'sun-lounger']) {
      const seats = findNpcSeats([placed(type)]);
      expect(seats.every((seat) => seat.places === 1), type).toBe(true);
    }
    // The 2.5 m hammock still has a slot per 0.65 m to sit in.
    expect(findNpcSeats([placed('hammock')])).toHaveLength(3);
    const sofa = makeItem({ id: 'sofa', type: 'sofa', width: 2, depth: 0.9, height: 0.8, position: { x: 0, z: 0 } });
    const bench = makeItem({ id: 'bench', type: 'garden-bench', category: 'outdoor', width: 1.5, depth: 0.5, height: 0.85, position: { x: 0, z: 0 } });
    const double = makeItem({ id: 'bed', type: 'bed', width: 1.6, depth: 2, height: 0.6, position: { x: 0, z: 0 } });
    const single = makeItem({ id: 'bed1', type: 'bed', width: 0.9, depth: 2, height: 0.6, position: { x: 0, z: 0 } });
    expect(findNpcSeats([sofa]).map((seat) => seat.places)).toEqual([3, 3, 3]);
    expect(findNpcSeats([bench]).map((seat) => seat.places)).toEqual([2, 2]);
    expect(findNpcSeats([double]).map((seat) => seat.places)).toEqual([2, 2]);
    expect(findNpcSeats([single]).map((seat) => seat.places)).toEqual([1]);
  });

  const floorOf = (items: FurnitureItem[], height?: number): FloorLayout => ({
    id: 'f', name: 'G', floorColor: '#fff', items, ...(height !== undefined ? { height } : {}),
  });

  it.each([3, 2.6, 2.2])('the chandelier bulb follows a %s m storey, inside its drawn flames', (storey) => {
    const item = placed('chandelier');
    const [light] = collectLampLights([floorOf([item], storey)], { activeFloorIndex: 0, showAllFloors: false });
    const band = mountBand(item, storey);
    expect(light!.y).toBeCloseTo(band.bottom + (band.top - band.bottom) * 0.3);
    // The flames are the emissive spheres; the light is at their height.
    const group = createFurnitureModel(THREE, item, false, storey);
    group.updateMatrixWorld(true);
    const flames: THREE.Box3[] = [];
    group.traverse((node) => {
      const mesh = node as THREE.Mesh;
      const material = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (mesh.isMesh && material?.emissiveIntensity === 0.7) flames.push(new THREE.Box3().setFromObject(mesh));
    });
    expect(flames).toHaveLength(1);
    expect(light!.y).toBeGreaterThan(flames[0]!.min.y);
    expect(light!.y).toBeLessThan(flames[0]!.max.y);
  });

  it('existing lamps are unchanged: pendant by pendantBulbY on its storey, the rest over their centre', () => {
    const pendant = makeItem({ id: 'p', type: 'pendant-light', width: 0.45, depth: 0.45, height: 1, position: { x: 1, z: 2 }, rotation: 1 });
    const lamp = makeItem({ id: 'l', type: 'lamp', width: 0.3, depth: 0.3, height: 1.5, position: { x: -1, z: 0.5 }, rotation: 2 });
    const floorLamp = makeItem({ id: 'fl', type: 'floor-lamp', width: 0.35, depth: 0.35, height: 1.7, position: { x: 2, z: -2 }, rotation: 0.7 });
    const lights = collectLampLights([floorOf([pendant, lamp, floorLamp], 2.6)], { activeFloorIndex: 0, showAllFloors: false });
    expect(lights).toEqual([
      { x: 1, y: pendantBulbY(pendant, 2.6), z: 2, candela: 12, range: 8 },
      { x: -1, y: 1.5 * 0.9, z: 0.5, candela: 10, range: 7 },
      { x: 2, y: 1.7 * 0.9, z: -2, candela: 12, range: 8 },
    ]);
  });

  it.each([0, Math.PI / 2, Math.PI, 2.2])('the arc lamp lights from under its shade, turned %s', (rotation) => {
    const item = placed('arc-floor-lamp', 1, -1, rotation);
    const [light] = collectLampLights([floorOf([item])], { activeFloorIndex: 0, showAllFloors: false });
    const group = createFurnitureModel(THREE, item, false);
    group.position.set(1, 0, -1);
    group.rotation.y = rotation;
    group.updateMatrixWorld(true);
    let shade: THREE.Box3 | null = null;
    group.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (mesh.isMesh && (mesh.geometry as THREE.SphereGeometry).parameters?.thetaLength === Math.PI / 2) shade = new THREE.Box3().setFromObject(mesh);
    });
    const centre = (shade as THREE.Box3 | null)!.getCenter(new THREE.Vector3());
    expect(light!.x).toBeCloseTo(centre.x, 3);
    expect(light!.z).toBeCloseTo(centre.z, 3);
    expect(Math.hypot(light!.x - 1, light!.z + 1)).toBeCloseTo(arcLampShade(item).x, 6);
  });
});
