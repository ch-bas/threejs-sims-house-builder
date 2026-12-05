import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { iconForItem } from '../plotcraft/icon';
import { createFurnitureModel } from '../three/furniture-builders';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { catalogueTier } from './career/unlocks';
import { CATEGORIES, FURNITURE_CATALOG } from './constants';
import { contactBlob } from './contact-shadow';
import { collisionReason } from './geometry';
import { setLanguage } from './i18n';
import { catalogueName, openingStyleLabel, variantLabel } from './i18n/names';
import { SLIDING_WINDOW_PANE_SHARE, WINDOW_FRAME, WINDOW_SASH_OFFSET_SHARE, WINDOW_STYLES, openingStyleEntry, openingStyleFits, openingStylePatch } from './opening-style';
import { openingPlanMarks, type PlacedItem } from './plan-export/plan-geometry';
import { parseStoredLayout } from './schema';
import { THEME_EXEMPT_TYPES } from './themes';
import type { CatalogItem, FurnitureItem, WindowStyle } from './types';

/** #621: two window styles, exercise gear, a hot tub and a car. */
const NEW_WINDOWS: readonly WindowStyle[] = ['sash', 'slider'];
const INDOOR = ['treadmill', 'exercise-bike'] as const;
const GARDEN = ['hot-tub', 'car'] as const;
const NEW_TYPES = [...INDOOR, ...GARDEN];

const entry = (type: string): CatalogItem => {
  const found = FURNITURE_CATALOG.filter((c: CatalogItem) => c.type === type);
  expect(found, type).toHaveLength(1);
  return found[0]!;
};
const placed = (type: string, x = 0, z = 0): FurnitureItem => makeItem({ ...entry(type), id: `${type}-1`, position: { x, z }, rotation: 0 });
// A window in the north wall at z = −2, facing +z.
const windowOf = (style: WindowStyle, patch: Partial<FurnitureItem> = {}): PlacedItem =>
  makeItem({ ...openingStyleEntry('window', style)!, id: `window-${style}`, position: { x: 0, z: -2 }, rotation: 0, ...patch }) as PlacedItem;

const build = (item: FurnitureItem): THREE.Group => {
  const group = createFurnitureModel(THREE, item, false);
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

describe('the #621 catalogue entries', () => {
  it('adds a sash and a sliding window as window styles, each with one catalogue entry', () => {
    for (const style of NEW_WINDOWS) {
      expect(WINDOW_STYLES).toContain(style);
      const found: readonly CatalogItem[] = (FURNITURE_CATALOG as readonly CatalogItem[]).filter((c) => c.type === 'window' && c.openingStyle === style);
      expect(found, style).toHaveLength(1);
      expect(found[0]!.category).toBe('structure');
      expect((found[0]!.sillHeight ?? 0.9) + found[0]!.height, style).toBeLessThanOrEqual(2.2);
    }
    expect(openingStyleFits('door', 'sash')).toBe(false);
    expect(openingStyleFits('door', 'slider')).toBe(false);
  });

  it('adds four new types, sized, priced and in sensible categories', () => {
    for (const type of INDOOR) expect(entry(type).category).toBe('electronics');
    for (const type of GARDEN) expect(entry(type).category).toBe('outdoor');
    for (const type of NEW_TYPES) {
      const item = entry(type);
      expect(item.price).toBeGreaterThan(0);
      for (const size of [item.width, item.depth, item.height]) expect(size).toBeGreaterThan(0);
      expect(item.name).not.toMatch(/color|center|meter/i);
    }
  });

  it('keeps every category but people and security to at most 30 items', () => {
    for (const { key } of CATEGORIES) {
      const count = FURNITURE_CATALOG.filter((c: CatalogItem) => c.category === key).length;
      expect(count, key).toBeLessThanOrEqual(30);
    }
  });

  it('gives each variant a name and a colour, the first one the entry\'s own colour', () => {
    for (const type of NEW_TYPES) {
      const item = entry(type);
      if (!item.variants) continue;
      expect(item.variants[0]!.color, type).toBe(item.color);
      for (const variant of item.variants) expect(Object.keys(variant).sort()).toEqual(['color', 'name']);
    }
  });

  it('gives every new style and type a glyph of its own', () => {
    const glyphs = NEW_WINDOWS.map((style) => iconForItem('window', 'structure', style));
    const others = [...['standard', 'tall', 'fixed', 'round', 'casement', 'arched', 'strip', 'shuttered'].map((style) => iconForItem('window', 'structure', style))];
    expect(new Set(glyphs).size).toBe(2);
    for (const glyph of glyphs) expect(others).not.toContain(glyph);
    expect(new Set(NEW_TYPES.map((type) => iconForItem(type))).size).toBe(NEW_TYPES.length);
    for (const type of NEW_TYPES) expect(iconForItem(type), type).not.toBe('box');
  });

  it('names them in every language, translated wherever the language has its own word, variants included', async () => {
    // Names a language really does borrow from English: "treadmill" in Indonesian.
    const BORROWED = new Set(['id:treadmill']);
    const names = () => [
      ...NEW_TYPES.map((type) => [type, catalogueName(type, entry(type).name)] as const),
      ...NEW_WINDOWS.flatMap((style) => [
        [`window:${style}`, catalogueName('window', openingStyleEntry('window', style)!.name, style)] as const,
        [`style:window:${style}`, openingStyleLabel('window', style)] as const,
      ]),
    ];
    try {
      await setLanguage('en');
      const english = new Map(names());
      expect(english.get('car')).toBe('Car');
      expect(english.get('style:window:slider')).toBe('Sliding');
      for (const lang of ['de', 'tr', 'fr', 'zh', 'ja', 'id', 'es', 'pt', 'hi'] as const) {
        await setLanguage(lang);
        for (const [key, name] of names()) {
          expect(name.trim().length, `${lang} ${key}`).toBeGreaterThan(0);
          if (!BORROWED.has(`${lang}:${key}`)) expect(name, `${lang} ${key}`).not.toBe(english.get(key));
        }
        for (const type of NEW_TYPES) for (const variant of entry(type).variants ?? []) expect(variantLabel(variant.name).length).toBeGreaterThan(0);
      }
    } finally {
      await setLanguage('en');
    }
  });

  it('keeps the car and the hot tub out of the themes, and the car unlocked late in a career', () => {
    expect(THEME_EXEMPT_TYPES.has('car')).toBe(true);
    expect(THEME_EXEMPT_TYPES.has('hot-tub')).toBe(true);
    expect(catalogueTier('car')).toBe(3);
    expect(catalogueTier('exercise-bike')).toBe(2);
  });
});

describe('the sash and sliding windows (#621)', () => {
  it('loads both styles from a save, and a type change takes the catalogue\'s name, price, size and sill', () => {
    const items = NEW_WINDOWS.map((style) => windowOf(style));
    const loaded = parseStoredLayout(JSON.parse(JSON.stringify(makeLayout({ floors: [makeFloor({ items })] }))));
    expect(loaded?.floors[0]?.items.map((item) => item.openingStyle)).toEqual(['sash', 'slider']);
    const pane = makeItem({ ...FURNITURE_CATALOG.find((c: CatalogItem) => c.type === 'window')!, id: 'w' });
    expect(openingStylePatch(pane, 'sash')).toEqual({ openingStyle: 'sash', name: 'Sash Window', price: 380, width: 0.9, height: 1.6, sillHeight: 0.6 });
    expect(openingStylePatch(pane, 'slider')).toEqual({ openingStyle: 'slider', name: 'Sliding Window', price: 330, width: 1.5, height: 1.1 });
  });

  it('draws a sliding window\'s two panes on the plan, overlapping, one either side of the glass line; a sash window only its frame', () => {
    expect(openingPlanMarks(windowOf('sash'), 0.12)).toEqual({ solid: [], overhead: [] });
    const { solid, overhead } = openingPlanMarks(windowOf('slider'), 0.12);
    expect(overhead).toEqual([]);
    expect(solid).toHaveLength(2);
    const [back, front] = solid as [(typeof solid)[0], (typeof solid)[0]];
    // As deep either side of the glass line as the mesh builds them.
    expect(back.from.z).toBeCloseTo(-2 - 0.12 * WINDOW_SASH_OFFSET_SHARE);
    expect(front.from.z).toBeCloseTo(-2 + 0.12 * WINDOW_SASH_OFFSET_SHARE);
    const inner = 1.5 / 2 - WINDOW_FRAME;
    expect(back.from.x).toBeCloseTo(-inner);
    expect(back.to.x).toBeCloseTo(-inner + 2 * inner * SLIDING_WINDOW_PANE_SHARE);
    expect(front.to.x).toBeCloseTo(inner);
    // They overlap in the middle.
    expect(back.to.x).toBeGreaterThan(front.from.x);
    // A mirrored window puts its back pane at +X.
    const mirrored = openingPlanMarks(windowOf('slider', { mirrored: true }), 0.12).solid[0]!;
    expect(mirrored.from.x).toBeCloseTo(inner);
  });

  it('builds lit glass that casts no shadow, inside the opening, with merged sash frames', () => {
    for (const style of NEW_WINDOWS) {
      const item = windowOf(style);
      const group = build(item);
      const lit = meshes(group).filter((m) => m.userData.litGlass === true);
      expect(lit, style).toHaveLength(1);
      expect(lit[0]!.castShadow).toBe(false);
      const box = new THREE.Box3().setFromObject(group);
      // The outside sill overhangs 4 cm as on every window.
      expect(box.min.x, style).toBeGreaterThanOrEqual(-item.width / 2 - 0.045);
      expect(box.max.x, style).toBeLessThanOrEqual(item.width / 2 + 0.045);
      expect(box.max.y, style).toBeLessThanOrEqual((item.sillHeight ?? 0.9) + item.height + 0.01);
      // No deeper than a four-pane window: its outside sill sets the depth.
      const standard = new THREE.Box3().setFromObject(build(windowOf('standard', { width: item.width, height: item.height })));
      expect(box.max.z, style).toBeLessThanOrEqual(standard.max.z + 1e-6);
      expect(box.min.z, style).toBeGreaterThanOrEqual(standard.min.z - 1e-6);
      // Frame, glass, sashes, fittings, sill: a few draw calls, not a mesh per bar.
      expect(meshes(group).length, style).toBeLessThanOrEqual(9);
    }
  });

  it('builds the sash window two sashes deep and the sliding window two panes deep', () => {
    for (const style of NEW_WINDOWS) {
      const plain = meshes(build(windowOf('fixed'))).length;
      expect(meshes(build(windowOf(style))).length, style).toBeGreaterThan(plain);
    }
  });
});

describe('the exercise gear, the hot tub and the car (#621)', () => {
  it.each(NEW_TYPES)('%s: builds its own mesh, inside its catalogue box, on the ground', (type) => {
    const item = placed(type);
    const group = build(item);
    const parts = meshes(group);
    expect(parts.length === 1 && parts[0]!.geometry instanceof THREE.BoxGeometry).toBe(false);
    const box = new THREE.Box3().setFromObject(group);
    const EPS = 0.005;
    expect(box.min.x).toBeGreaterThanOrEqual(-item.width / 2 - EPS);
    expect(box.max.x).toBeLessThanOrEqual(item.width / 2 + EPS);
    expect(box.min.z).toBeGreaterThanOrEqual(-item.depth / 2 - EPS);
    expect(box.max.z).toBeLessThanOrEqual(item.depth / 2 + EPS);
    expect(box.min.y).toBeGreaterThanOrEqual(-EPS);
    expect(box.max.y).toBeLessThanOrEqual(item.height + EPS);
    // It fills most of its box: no part left at the origin.
    expect(box.max.y).toBeGreaterThan(item.height * 0.9);
  });

  it.each(NEW_TYPES)('%s: merges parts that share a material', (type) => {
    expect(meshes(build(placed(type))).length).toBeLessThanOrEqual(8);
  });

  it('takes the item\'s colour on the frame, the cladding and the paint', () => {
    for (const type of NEW_TYPES) {
      const item = { ...placed(type), color: '#123456' };
      const colours = meshes(build(item)).map((m) => (m.material as THREE.MeshStandardMaterial).color.getHexString());
      expect(colours, type).toContain('123456');
    }
  });

  it('leaves a parked car\'s lamps all but dark', () => {
    const glowing = meshes(build(placed('car'))).map((m) => m.material as THREE.MeshStandardMaterial).filter((m) => m.emissive.getHex() !== 0);
    expect(glowing).toHaveLength(2);
    for (const lamp of glowing) expect(lamp.emissiveIntensity).toBeLessThanOrEqual(0.05);
  });

  it('builds a sliding window\'s panes where the plan draws them', () => {
    const item = windowOf('slider');
    const local = { ...item, position: { x: 0, z: 0 } };
    const frames = meshes(build(local)).filter((m) => !m.userData.litGlass && (m.material as THREE.MeshStandardMaterial).color.getHex() === 0xf5f5f5);
    const [back, front] = openingPlanMarks(local as PlacedItem, item.depth).solid;
    const marks = [back!.from.z, front!.from.z];
    // The merged pane frames centre at the glass line; their two halves stand at the plan's offsets.
    const paneFrames = frames.find((m) => {
      const box = new THREE.Box3().setFromObject(m);
      return box.max.z - box.min.z < item.depth * 0.6 && box.max.z - box.min.z > item.depth * 0.4;
    });
    expect(paneFrames).toBeDefined();
    const box = new THREE.Box3().setFromObject(paneFrames!);
    expect((box.min.z + box.max.z) / 2 - (marks[0]! + marks[1]!) / 2).toBeCloseTo(0, 5);
    expect(box.max.z).toBeCloseTo(marks[1]! + (item.depth * 0.22) / 2, 5);
  });

  it('keeps the hot tub\'s water fixed and casting no shadow', () => {
    const water = meshes(build({ ...placed('hot-tub'), color: '#123456' })).filter((m) => (m.material as THREE.MeshStandardMaterial).transparent);
    expect(water).toHaveLength(1);
    expect(water[0]!.castShadow).toBe(false);
    expect((water[0]!.material as THREE.MeshStandardMaterial).color.getHexString()).not.toBe('123456');
  });

  it('keeps the hot tub and the car off the house, fine on the lot', () => {
    for (const type of GARDEN) {
      const item = entry(type);
      const off = 5 + Math.max(item.width, item.depth) / 2 + 0.1;
      expect(collisionReason(placed(type, 0, 0), [], 10, 8)).toEqual({ kind: 'building' });
      expect(collisionReason(placed(type, off, 0), [], 10, 8)).toBeNull();
    }
  });

  it('gives the exercise gear a contact shadow indoors, and the garden pieces none', () => {
    for (const type of INDOOR) expect(contactBlob(placed(type)), type).not.toBeNull();
    for (const type of GARDEN) expect(contactBlob(placed(type)), type).toBeNull();
  });
});
