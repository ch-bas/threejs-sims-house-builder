import { describe, expect, it } from 'vitest';
import { layoutReducer, type LayoutState } from '../hooks/layout-reducer';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import {
  CUSTOM_CATEGORIES,
  CUSTOM_FURNITURE_TYPE,
  customOutline,
  hasCustomOutline,
  lShapeArm,
  pieceToCatalogItem,
  readPieceDraft,
  type CustomPieceSpec,
  type PieceDraft,
} from './custom-furniture';
import { parseLength } from './format';
import { furnitureBuildKey } from './furniture-scene';
import { itemLabel } from './i18n/names';
import { itemWorldOutline } from './plan-export/plan-geometry';
import { parseStoredLayout } from './schema';
import type { FurnitureItem } from './types';

const spec: CustomPieceSpec = {
  name: 'Grandma’s <sofa> & "chair"',
  shape: 'l-shape',
  width: 2.4,
  depth: 1.6,
  height: 0.85,
  color: '#336699',
  category: 'seating',
  price: 350,
};

const draft = (overrides: Partial<PieceDraft> = {}): PieceDraft => ({
  name: 'Desk',
  shape: 'box',
  width: '1.2 m',
  depth: '60 cm',
  height: '0.75',
  color: '#aabbcc',
  category: 'tables',
  price: '120',
  ...overrides,
});

const metric = (text: string): number | null => parseLength(text, 'metric', 'en');
const imperial = (text: string): number | null => parseLength(text, 'imperial', 'en');

describe('the player’s own furniture (#1110)', () => {
  it('is a catalogue entry of the custom type, with its shape, name as typed, size, colour, category and price', () => {
    const entry = pieceToCatalogItem(spec);
    expect(entry).toMatchObject({
      type: CUSTOM_FURNITURE_TYPE,
      customShape: 'l-shape',
      name: spec.name,
      width: 2.4,
      depth: 1.6,
      height: 0.85,
      color: '#336699',
      category: 'seating',
      price: 350,
    });
  });

  it('offers furniture categories only', () => {
    expect(CUSTOM_CATEGORIES).toContain('seating');
    expect(CUSTOM_CATEGORIES).toContain('outdoor');
    expect(CUSTOM_CATEGORIES).not.toContain('people');
    expect(CUSTOM_CATEGORIES).not.toContain('security');
    expect(CUSTOM_CATEGORIES).not.toContain('structure');
  });

  it('places through the catalogue add with its shape, and survives a save and a load', () => {
    let state: LayoutState = { layout: makeLayout({ floors: [makeFloor({ items: [] })] }), activeFloorIndex: 0 };
    state = layoutReducer(state, { type: 'addCatalogItem', catalogItem: pieceToCatalogItem(spec), id: 'mine-1', position: { x: 1, z: 1 } });
    const placed = state.layout.floors[0]!.items[0]!;
    expect(placed.customShape).toBe('l-shape');
    expect(placed.name).toBe(spec.name);
    const loaded = parseStoredLayout(JSON.parse(JSON.stringify(state.layout)));
    expect(loaded!.floors[0]!.items[0]).toEqual(placed);
  });

  it('shows its name exactly as typed, in every language', () => {
    expect(itemLabel(makeItem({ type: CUSTOM_FURNITURE_TYPE, name: 'Chair' }))).toBe('Chair');
    expect(itemLabel(makeItem({ type: CUSTOM_FURNITURE_TYPE, name: spec.name }))).toBe(spec.name);
  });

  it('refuses an unknown shape on load', () => {
    const layout = makeLayout({ floors: [makeFloor({ items: [makeItem({ type: CUSTOM_FURNITURE_TYPE, customShape: 'blob' as never })] })] });
    expect(parseStoredLayout(JSON.parse(JSON.stringify(layout)))).toBeNull();
  });

  it('rebuilds its mesh when the shape, size or colour changes, not when it moves', () => {
    const item = makeItem({ type: CUSTOM_FURNITURE_TYPE, customShape: 'box' });
    const key = (patch: Partial<FurnitureItem>) =>
      furnitureBuildKey({ item: { ...item, ...patch }, collision: false, storeyHeight: 3, ghosted: false, peopleModelReady: false });
    const base = key({});
    expect(key({ customShape: 'cylinder' })).not.toBe(base);
    expect(key({ width: 2 })).not.toBe(base);
    expect(key({ height: 2 })).not.toBe(base);
    expect(key({ color: '#000000' })).not.toBe(base);
    expect(key({ position: { x: 3, z: 3 }, rotation: 1 })).toBe(base);
  });
});

describe('a piece’s plan outline (#1110)', () => {
  it('is its rectangle for a box', () => {
    expect(hasCustomOutline({ type: CUSTOM_FURNITURE_TYPE, customShape: 'box' })).toBe(false);
    expect(customOutline({ width: 2, depth: 1, customShape: 'box' })).toEqual([
      { x: -1, z: -0.5 },
      { x: 1, z: -0.5 },
      { x: 1, z: 0.5 },
      { x: -1, z: 0.5 },
    ]);
  });

  it('is an L along the back and the left side, half the shorter side thick, on the right when mirrored', () => {
    expect(lShapeArm(2.4, 1.6)).toBeCloseTo(0.8);
    const outline = customOutline({ width: 2, depth: 2, customShape: 'l-shape' });
    expect(outline).toHaveLength(6);
    expect(outline).toContainEqual({ x: 0, z: 0 });
    const mirrored = customOutline({ width: 2, depth: 2, customShape: 'l-shape', mirrored: true });
    expect(mirrored.map((point) => point.x)).toEqual(outline.map((point) => -point.x));
  });

  it('is an ellipse inside the box for a cylinder', () => {
    const outline = customOutline({ width: 2, depth: 1, customShape: 'cylinder' });
    expect(outline.length).toBeGreaterThan(16);
    for (const point of outline) expect((point.x / 1) ** 2 + (point.z / 0.5) ** 2).toBeCloseTo(1);
  });

  it('turns with the item in world space, as the corners do', () => {
    const item = { ...makeItem({ type: CUSTOM_FURNITURE_TYPE, customShape: 'l-shape', width: 2, depth: 2, rotation: Math.PI / 2 }), position: { x: 1, z: 1 } };
    const outline = itemWorldOutline(item);
    expect(outline).toHaveLength(6);
    // Local (−1, −1), the back-left corner, turns to world (1 − 1, 1 + 1).
    expect(outline[0]!.x).toBeCloseTo(0);
    expect(outline[0]!.z).toBeCloseTo(2);
    // An ordinary item keeps its four corners.
    expect(itemWorldOutline({ ...makeItem(), position: { x: 0, z: 0 } })).toHaveLength(4);
  });
});

describe('the new-piece form (#1110)', () => {
  it('reads metric lengths and a whole price', () => {
    const read = readPieceDraft(draft(), metric);
    expect(read).toEqual({
      ok: true,
      spec: { name: 'Desk', shape: 'box', width: 1.2, depth: 0.6, height: 0.75, color: '#aabbcc', category: 'tables', price: 120 },
    });
  });

  it('reads feet and inches', () => {
    const read = readPieceDraft(draft({ width: '6\' 11"', depth: '2\'', height: '30"' }), imperial);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.spec.width).toBeCloseTo(2.108, 3);
    expect(read.spec.depth).toBeCloseTo(0.61, 2);
    expect(read.spec.height).toBeCloseTo(0.762, 3);
  });

  it('keeps the name as typed, trimmed and capped', () => {
    const read = readPieceDraft(draft({ name: `  ${'x'.repeat(60)}  ` }), metric);
    expect(read.ok && read.spec.name).toBe('x'.repeat(40));
  });

  it('names the first wrong field', () => {
    expect(readPieceDraft(draft({ name: '  ' }), metric)).toEqual({ ok: false, field: 'name' });
    expect(readPieceDraft(draft({ width: 'wide' }), metric)).toEqual({ ok: false, field: 'width' });
    expect(readPieceDraft(draft({ depth: '1 cm' }), metric)).toEqual({ ok: false, field: 'depth' });
    expect(readPieceDraft(draft({ height: '20 m' }), metric)).toEqual({ ok: false, field: 'height' });
    expect(readPieceDraft(draft({ price: '-5' }), metric)).toEqual({ ok: false, field: 'price' });
  });

  it('takes an empty price as free and a bad colour as the default', () => {
    const read = readPieceDraft(draft({ price: '', color: 'red' }), metric);
    expect(read.ok && read.spec.price).toBe(0);
    expect(read.ok && read.spec.color).toBe('#8d6e63');
  });
});
