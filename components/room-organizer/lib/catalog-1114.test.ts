import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { iconForItem } from '../plotcraft/icon';
import { createFurnitureModel } from '../three/furniture-builders';
import { makeItem } from './__testfixtures__/fixtures';
import { basicShopping, generateCommission } from './career/commissions';
import { catalogueTier } from './career/unlocks';
import { CATEGORIES, FURNITURE_CATALOG, ROOM_TEMPLATES } from './constants';
import { contactBlob } from './contact-shadow';
import { setLanguage } from './i18n';
import { catalogueName, templateLabel, variantLabel } from './i18n/names';
import { GRAB_RAIL_MOUNT_Y, isWallHung, mountBand } from './mount-band';
import { needOfType } from './npc-needs';
import { findNpcSeats, isBedType } from './npc-seats';
import { classifyRoom } from './room-score';
import { parseStoredLayout } from './schema';
import { seatSurfaceHeight } from './seat-surface';
import { itemForStorey } from './storeys';
import type { CatalogItem, FurnitureItem } from './types';

/** #1114: flex and multigenerational pieces, and two templates. */
const NEW_TYPES = ['wall-bed', 'grab-rail', 'level-access-shower', 'stair-lift'] as const;
const NEW_TEMPLATES = ['officeGuest', 'inLawSuite'] as const;

const entry = (type: string): CatalogItem => {
  const found = FURNITURE_CATALOG.filter((c: CatalogItem) => c.type === type);
  expect(found, type).toHaveLength(1);
  return found[0]!;
};
const placed = (type: string, x = 0, z = 0): FurnitureItem => {
  const { variants: _variants, ...fields } = entry(type);
  return makeItem({ ...fields, id: `${type}-1`, position: { x, z }, rotation: 0 });
};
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

describe('the #1114 catalogue entries', () => {
  it('adds four types, sized, priced and in sensible categories', () => {
    expect(entry('wall-bed').category).toBe('bedroom');
    expect(entry('grab-rail').category).toBe('bathroom');
    expect(entry('level-access-shower').category).toBe('bathroom');
    expect(entry('stair-lift').category).toBe('structure');
    for (const type of NEW_TYPES) {
      const item = entry(type);
      expect(item.price).toBeGreaterThan(0);
      for (const size of [item.width, item.depth, item.height]) expect(size).toBeGreaterThan(0);
      expect(item.variants?.[0]?.color, type).toBe(item.color);
    }
  });

  it('keeps every category but people and security to at most 30 items', () => {
    for (const { key } of CATEGORIES) {
      expect(FURNITURE_CATALOG.filter((c: CatalogItem) => c.category === key).length, key).toBeLessThanOrEqual(30);
    }
  });

  it('gives every new type a glyph of its own', () => {
    const glyphs = NEW_TYPES.map((type) => iconForItem(type));
    expect(new Set(glyphs).size).toBe(NEW_TYPES.length);
    for (const glyph of glyphs) expect(glyph).not.toBe('box');
  });

  it('names the pieces and the templates in every language, translated, variants included', async () => {
    const names = () => [
      ...NEW_TYPES.map((type) => [type, catalogueName(type, entry(type).name)] as const),
      ...NEW_TEMPLATES.map((key) => [`template:${key}`, templateLabel(key)] as const),
    ];
    try {
      await setLanguage('en');
      const english = new Map(names());
      expect(english.get('wall-bed')).toBe('Fold-down Wall Bed');
      expect(english.get('template:inLawSuite')).toBe('Ground-Floor In-Law Suite');
      for (const lang of ['de', 'tr', 'fr', 'zh', 'ja', 'id', 'es', 'pt', 'hi'] as const) {
        await setLanguage(lang);
        for (const [key, name] of names()) {
          expect(name.trim().length, `${lang} ${key}`).toBeGreaterThan(0);
          expect(name, `${lang} ${key}`).not.toBe(english.get(key));
        }
        for (const type of NEW_TYPES) for (const variant of entry(type).variants ?? []) expect(variantLabel(variant.name).length).toBeGreaterThan(0);
      }
    } finally {
      await setLanguage('en');
    }
  });

  it('opens the stair lift at career tier 2; the grab rail, the wall bed and the shower from the start', () => {
    expect(catalogueTier('stair-lift')).toBe(2);
    expect(catalogueTier('grab-rail')).toBe(1);
    expect(catalogueTier('wall-bed')).toBe(1);
    expect(catalogueTier('level-access-shower')).toBe(1);
  });

  it('keeps every template in the starter catalogue, so it loads whole in game mode', () => {
    for (const [key, template] of Object.entries(ROOM_TEMPLATES)) {
      const locked = template.floors.flatMap((floor) => floor.items).filter((item) => catalogueTier(item.type) > 1);
      expect(locked.map((item) => item.type), key).toEqual([]);
    }
  });
});

describe('the #1114 meshes', () => {
  it.each(NEW_TYPES)('%s: builds its own mesh inside its catalogue box (the mount band for the rail)', (type) => {
    const item = placed(type);
    const group = build(item);
    const parts = meshes(group);
    expect(parts.length === 1 && parts[0]!.geometry instanceof THREE.BoxGeometry).toBe(false);
    const box = new THREE.Box3().setFromObject(group);
    const band = mountBand(item);
    const EPS = 0.005;
    expect(box.min.x).toBeGreaterThanOrEqual(-item.width / 2 - EPS);
    expect(box.max.x).toBeLessThanOrEqual(item.width / 2 + EPS);
    expect(box.min.z).toBeGreaterThanOrEqual(-item.depth / 2 - EPS);
    expect(box.max.z).toBeLessThanOrEqual(item.depth / 2 + EPS);
    expect(box.min.y).toBeGreaterThanOrEqual(band.bottom - EPS);
    expect(box.max.y).toBeLessThanOrEqual(band.top + EPS);
    expect(box.max.y - box.min.y).toBeGreaterThan((band.top - band.bottom) * 0.9);
  });

  it.each(NEW_TYPES)('%s: merges parts that share a material', (type) => {
    expect(meshes(build(placed(type))).length).toBeLessThanOrEqual(8);
  });

  it('takes the item\'s colour on the cabinet, the bar, the tiles and the seat', () => {
    for (const type of NEW_TYPES) {
      const item = { ...placed(type), color: '#123456' };
      const colours = meshes(build(item)).map((m) => (m.material as THREE.MeshStandardMaterial).color.getHexString());
      expect(colours, type).toContain('123456');
    }
  });

  it('hangs the grab rail on the wall at hand height, and lowers it under a loft ceiling', () => {
    expect(isWallHung('grab-rail')).toBe(true);
    const item = placed('grab-rail');
    expect(mountBand(item)).toEqual({ bottom: GRAB_RAIL_MOUNT_Y, top: GRAB_RAIL_MOUNT_Y + item.height });
    expect(mountBand(item, 0.8).top).toBeLessThanOrEqual(0.8 - 0.05 + 1e-9);
  });

  it('keeps the shower\'s glass casting no shadow, and gives the bed and the lift a contact shadow', () => {
    const glass = meshes(build(placed('level-access-shower'))).filter((m) => (m.material as THREE.MeshStandardMaterial).transparent);
    expect(glass).toHaveLength(1);
    expect(glass[0]!.castShadow).toBe(false);
    expect(contactBlob(placed('wall-bed'))).not.toBeNull();
    expect(contactBlob(placed('stair-lift'))).not.toBeNull();
  });

  it('builds the wall bed\'s mattress top where the walkers sit', () => {
    const item = placed('wall-bed');
    const top = seatSurfaceHeight(item)!;
    expect(top).toBeGreaterThan(0.4);
    expect(top).toBeLessThan(0.7);
    // A ray straight down onto the middle of the bed lands on the duvet, a little over the mattress.
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 5, 0.5), new THREE.Vector3(0, -1, 0));
    const hit = ray.intersectObject(build(item), true)[0];
    expect(hit!.point.y).toBeGreaterThan(top - 0.01);
    expect(hit!.point.y).toBeLessThan(top + 0.08);
  });
});

describe('the #1114 pieces in the house', () => {
  it('lets walkers sleep in the wall bed as in any double bed, and wash in the shower', () => {
    expect(isBedType('wall-bed')).toBe(true);
    expect(needOfType('wall-bed')).toBe('energy');
    expect(needOfType('level-access-shower')).toBe('hygiene');
    const seats = findNpcSeats([placed('wall-bed')]);
    expect(seats.length).toBeGreaterThan(0);
    expect(seats[0]!.places).toBe(2);
    expect(classifyRoom([placed('wall-bed')])).toBe('bedroom');
  });

  it.each(NEW_TEMPLATES)('the %s template loads with the new pieces in it', (key) => {
    const template = ROOM_TEMPLATES[key];
    const loaded = parseStoredLayout(JSON.parse(JSON.stringify({ ...template, id: 'house' })));
    expect(loaded?.name).toBe(template.name);
    const types = new Set(loaded!.floors.flatMap((floor) => floor.items.map((item) => item.type)));
    if (key === 'officeGuest') {
      expect(types.has('wall-bed')).toBe(true);
      expect(types.has('desk')).toBe(true);
    } else {
      for (const type of ['level-access-shower', 'grab-rail', 'bed', 'toilet']) expect(types.has(type), type).toBe(true);
      expect(loaded!.floors).toHaveLength(1);
      expect(loaded!.floors[0]!.interiorWalls?.length).toBe(2);
    }
    for (const item of loaded!.floors.flatMap((floor) => floor.items)) expect('variants' in item, item.id).toBe(false);
  });

  it('counts the wall bed as a bed and the shower as a wash in the basics of every brief', () => {
    const lines = basicShopping(generateCommission(7, 1));
    expect(lines.some((line) => line.types.includes('wall-bed'))).toBe(true);
    expect(lines.some((line) => line.types.includes('level-access-shower'))).toBe(true);
  });

  it('runs the stair lift up the same rise as the stairs, whatever the storey height', () => {
    const lift = placed('stair-lift');
    const stairs = makeItem({ id: 's', type: 'stairs', height: 3 });
    for (const height of [2.4, 3, 3.6]) {
      expect(itemForStorey(lift, { height }).height).toBe(itemForStorey(stairs, { height }).height);
    }
    expect(itemForStorey(lift, { height: 3.6 }).height).toBeCloseTo(3.6);
  });
});
