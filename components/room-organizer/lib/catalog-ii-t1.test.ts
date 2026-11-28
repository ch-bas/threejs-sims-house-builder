import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { iconForItem } from '../plotcraft/icon';
import { createFurnitureModel } from '../three/furniture-builders';
import { makeItem } from './__testfixtures__/fixtures';
import { FURNITURE_CATALOG } from './constants';
import { contactBlob } from './contact-shadow';
import { hasCollisions } from './geometry';
import { findNeedSpots } from './npc-needs';
import { findNpcSeats, isNpcSeat, tableInFront } from './npc-seats';
import { classifyRoom } from './room-score';
import { hasSeatSurface, seatSurfaceHeight } from './seat-surface';
import type { CatalogItem, FurnitureItem } from './types';

// Catalogue II, seating and tables (#1031).
const SEATING = [
  'office-chair', 'rocking-chair', 'recliner', 'loveseat', 'corner-sofa',
  'chaise-longue', 'ottoman', 'bean-bag', 'high-chair', 'dining-bench',
] as const;
const TABLES = ['round-dining-table', 'bistro-table', 'console-table', 'farmhouse-table', 'glass-coffee-table', 'bar-table'] as const;
const ALL: readonly string[] = [...SEATING, ...TABLES];

const catalog: readonly CatalogItem[] = FURNITURE_CATALOG;
const entry = (type: string): CatalogItem => {
  const found = catalog.find((c) => c.type === type);
  if (!found) throw new Error(`no catalogue entry for ${type}`);
  return found;
};
const place = (type: string, x: number, z: number, rotation = 0, id = type): FurnitureItem =>
  makeItem({ ...entry(type), id, position: { x, z }, rotation });

describe('Catalogue II seating and tables (#1031)', () => {
  it('adds sixteen new types, each once, under seating or tables', () => {
    expect(ALL).toHaveLength(16);
    for (const type of ALL) {
      expect(catalog.filter((c) => c.type === type), type).toHaveLength(1);
    }
    for (const type of SEATING) expect(entry(type).category, type).toBe('seating');
    for (const type of TABLES) expect(entry(type).category, type).toBe('tables');
  });

  it('gives real-world sizes and prices on the catalogue scale', () => {
    for (const type of ALL) {
      const { width, depth, height, price } = entry(type);
      expect(Math.max(width, depth), type).toBeLessThanOrEqual(2.6);
      expect(Math.min(width, depth), type).toBeGreaterThanOrEqual(0.3);
      expect(height, type).toBeGreaterThan(0.3);
      expect(height, type).toBeLessThanOrEqual(1.1);
      expect(price, type).toBeGreaterThan(0);
      expect(price, type).toBeLessThanOrEqual(1200);
    }
    // The farmhouse table seats eight: three a side at 0.75 m or more each.
    expect(entry('farmhouse-table').width / 3).toBeGreaterThanOrEqual(0.75);
    // The bar table is at pub height, over a bar stool's seat.
    expect(entry('bar-table').height).toBeGreaterThan(entry('bar-stool').height + 0.2);
  });

  it('builds each with its own builder, not the fallback box, and maps it to its own glyph', () => {
    const fallback = iconForItem('no-such-type');
    for (const type of ALL) {
      const group = createFurnitureModel(THREE, makeItem({ ...entry(type), id: type }), false);
      const geometries: string[] = [];
      group.traverse((node) => {
        if ((node as THREE.Mesh).isMesh) geometries.push((node as THREE.Mesh).geometry.type);
      });
      expect(geometries.length, type).toBeGreaterThan(0);
      // The fallback is one plain BoxGeometry; the builders use softBox and merged parts.
      expect(geometries, type).not.toContain('BoxGeometry');
      expect(iconForItem(type), type).not.toBe(fallback);
    }
  });

  it('keeps the glass coffee table see-through and shadowless', () => {
    const group = createFurnitureModel(THREE, makeItem({ ...entry('glass-coffee-table'), id: 'g' }), false);
    const glass = group.children.filter((child) => ((child as THREE.Mesh).material as THREE.Material).transparent);
    expect(glass.length).toBeGreaterThan(0);
    for (const pane of glass) expect(pane.castShadow).toBe(false);
  });

  it('seats walkers on every seat but the corner sofa and the high chair', () => {
    for (const type of SEATING) {
      const expected = type !== 'corner-sofa' && type !== 'high-chair';
      expect(isNpcSeat({ type }), type).toBe(expected);
      if (expected) expect(hasSeatSurface({ type }), type).toBe(true);
    }
    expect(hasSeatSurface({ type: 'high-chair' })).toBe(false);
    for (const type of TABLES) expect(isNpcSeat({ type }), type).toBe(false);
  });

  it('puts the sitting surface on the built seat', () => {
    // A ray straight down where the hips land meets the built mesh within 3 cm of the table's height.
    for (const type of ['office-chair', 'rocking-chair', 'loveseat', 'ottoman', 'dining-bench', 'chaise-longue', 'recliner']) {
      const item = makeItem({ ...entry(type), id: type });
      const group = createFurnitureModel(THREE, item, false);
      group.updateMatrixWorld(true);
      const hipZ = item.depth * 0.08;
      // The first slot along the width (lib/npc-seats: one per 0.65 m).
      const slots = Math.max(1, Math.floor(item.width / 0.65));
      const hipX = item.width / slots / 2 - item.width / 2;
      const ray = new THREE.Raycaster(new THREE.Vector3(hipX, 5, hipZ), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObject(group, true)[0];
      expect(hit, type).toBeDefined();
      expect(Math.abs((hit?.point.y ?? 0) - seatSurfaceHeight(item)!), type).toBeLessThanOrEqual(0.03);
    }
  });

  it('lets chairs and benches tuck under the new dining tables, and stools under the bar table', () => {
    const W = 10;
    const D = 10;
    const pairs: ReadonlyArray<readonly [string, string, number]> = [
      ['farmhouse-table', 'dining-chair', 0.35],
      ['round-dining-table', 'chair', 0.4],
      ['bistro-table', 'chair', 0.2],
      ['farmhouse-table', 'dining-bench', 0.4],
      ['bar-table', 'bar-stool', 0.25],
    ];
    for (const [table, seat, offset] of pairs) {
      const t = place(table, 0, 0);
      const s = place(seat, 0, offset, Math.PI);
      expect(hasCollisions(s, [t, s], W, D), `${seat} under ${table}`).toBe(false);
    }
    // A desk takes the office chair; a console table and the glass coffee table take no seat.
    const desk = place('desk', 0, 0);
    const office = place('office-chair', 0, 0.2, Math.PI);
    expect(hasCollisions(office, [desk, office], W, D)).toBe(false);
    for (const table of ['console-table', 'glass-coffee-table']) {
      const t = place(table, 0, 0);
      const chair = place('chair', 0, 0.1, Math.PI);
      expect(hasCollisions(chair, [t, chair], W, D), table).toBe(true);
    }
  });

  it('lets small things stand on the new tables', () => {
    for (const type of TABLES) {
      const t = place(type, 0, 0);
      const lamp = makeItem({ id: 'lamp', type: 'lamp', width: 0.3, depth: 0.3, height: 0.5, position: { x: 0, z: 0 } });
      expect(hasCollisions(lamp, [t, lamp], 10, 10), type).toBe(false);
    }
  });

  it('makes the dining bench and the new dining tables a place to eat', () => {
    for (const type of ['farmhouse-table', 'round-dining-table', 'bistro-table']) {
      const table = place(type, 0, 0);
      const chair = place('dining-chair', 0, -(table.depth / 2 + 0.3), 0);
      const seats = findNpcSeats([table, chair]);
      expect(tableInFront([table, chair], seats[0]!)?.id, type).toBe(table.id);
    }
    const table = place('farmhouse-table', 0, 0);
    const bench = place('dining-bench', 0, -(table.depth / 2 + 0.25), 0);
    const items = [table, bench];
    const meals = findNeedSpots(items, findNpcSeats(items)).filter((spot) => spot.meal);
    expect(meals.length).toBeGreaterThanOrEqual(2);
  });

  it('casts a contact shadow under each', () => {
    for (const type of ALL) expect(contactBlob(place(type, 0, 0)), type).not.toBeNull();
  });

  it('makes a living room of a loveseat or a corner sofa, a dining room of the new dining tables', () => {
    expect(classifyRoom([{ type: 'loveseat' }])).toBe('living');
    expect(classifyRoom([{ type: 'corner-sofa' }])).toBe('living');
    expect(classifyRoom([{ type: 'round-dining-table' }])).toBe('dining');
    expect(classifyRoom([{ type: 'farmhouse-table' }])).toBe('dining');
  });
});
