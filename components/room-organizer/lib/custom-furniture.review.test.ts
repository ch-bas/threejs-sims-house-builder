// @vitest-environment jsdom
// Review round on #1110: goals, the plan label, the storage meter and backups of entries this version can't read.
import { beforeEach, describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { ACHIEVEMENTS } from './achievements';
import { createBackup, parseBackup, restoreBackup } from './backup';
import { CUSTOM_FURNITURE_TYPE, pieceLabelSpot } from './custom-furniture';
import { MY_FURNITURE_STORAGE_KEY, listMyFurniture, saveMyPiece } from './my-furniture';
import { scoreZone } from './room-score';
import { measureStorage, tenantOfKey } from './storage-meter';
import { resetTourPhaseForTests, setTourPhase } from './tour-session';
import type { FurnitureItem } from './types';

beforeEach(() => {
  localStorage.clear();
  resetTourPhaseForTests();
  setTourPhase('none');
});

describe('the player’s own pieces earn no goals (#1110)', () => {
  const zone = { x: 0, z: 0, w: 4, d: 4 };
  const placed = (id: string, type: string, x: number, z: number, extra: Partial<FurnitureItem> = {}): FurnitureItem =>
    makeItem({ id, type, name: type, width: 0.4, depth: 0.4, height: 1, position: { x, z }, ...extra });
  const bed = placed('bed', 'bed', 2, 2, { width: 1.6, depth: 2 });
  const plant = placed('plant', 'plant', 3.5, 3.5, { category: 'decor' });
  const mine = placed('mine', CUSTOM_FURNITURE_TYPE, 0.5, 3.5, { category: 'decor', customShape: 'box', price: 0 });
  const vase = placed('vase', 'vase', 3.5, 0.5, { category: 'decor' });
  const none = (): boolean => false;

  it('a decor-filed piece doesn’t count towards the decor star', () => {
    expect(scoreZone({ zone, floorItems: [bed, plant, mine], area: 16, collides: none }).missing).toContain('decor');
    expect(scoreZone({ zone, floorItems: [bed, plant, vase], area: 16, collides: none }).missing).not.toContain('decor');
  });

  it('free pieces don’t make up the open-plan five', () => {
    const openPlan = ACHIEVEMENTS.find((entry) => entry.id === 'open-plan')!;
    const four = [1, 2, 3, 4].map((n) => makeItem({ id: `c${n}`, price: 100 }));
    const house = (items: FurnitureItem[]) => makeLayout({ floors: [makeFloor({ items })] });
    expect(openPlan.isMet(house([...four, { ...mine, id: 'm1' }]))).toBe(false);
    expect(openPlan.isMet(house([...four, makeItem({ id: 'c5', price: 100 })]))).toBe(true);
  });
});

describe('where the plan writes a piece’s name (#1110)', () => {
  const at = (extra: Partial<FurnitureItem>) => ({ ...makeItem({ type: CUSTOM_FURNITURE_TYPE, width: 2, depth: 1, ...extra }), position: { x: 0, z: 0 } });

  it('is the centre of a box, held to its width across the sheet', () => {
    const spot = pieceLabelSpot(at({ customShape: 'box' }));
    expect(spot.x).toBeCloseTo(0);
    expect(spot.z).toBeCloseTo(0);
    expect(spot.span).toBeCloseTo(2);
    // Turned a quarter, its depth is what lies across the sheet.
    expect(pieceLabelSpot(at({ customShape: 'box', rotation: Math.PI / 2 })).span).toBeCloseTo(1);
  });

  it('is the middle of an L’s longer arm, not its empty corner', () => {
    const wide = pieceLabelSpot(at({ customShape: 'l-shape', width: 2, depth: 1.6 }));
    // The back arm: 0.8 thick, its middle 0.4 in from the back (z = −0.8).
    expect(wide.x).toBeCloseTo(0);
    expect(wide.z).toBeCloseTo(-0.4);
    expect(wide.span).toBeCloseTo(2);
    const deep = pieceLabelSpot(at({ customShape: 'l-shape', width: 1, depth: 2 }));
    expect(deep.x).toBeCloseTo(-0.25);
    expect(deep.z).toBeCloseTo(0);
    expect(deep.span).toBeCloseTo(0.5);
    expect(pieceLabelSpot(at({ customShape: 'l-shape', width: 1, depth: 2, mirrored: true })).x).toBeCloseTo(0.25);
  });

  it('is the centre of a cylinder, held to its chord', () => {
    expect(pieceLabelSpot(at({ customShape: 'cylinder' })).span).toBeCloseTo(2);
    expect(pieceLabelSpot(at({ customShape: 'cylinder', rotation: Math.PI / 2 })).span).toBeCloseTo(1);
  });
});

const piece = { name: 'Old sofa', shape: 'box', width: 2, depth: 0.9, height: 0.8, color: '#336699', category: 'seating', price: 10 } as const;

describe('My furniture in the storage meter (#1110)', () => {
  it('is its own tenant', () => {
    expect(tenantOfKey(MY_FURNITURE_STORAGE_KEY)).toBe('myFurniture');
    saveMyPiece(piece, { now: () => 1, idTag: 'a' });
    expect(measureStorage(localStorage).byTenant.myFurniture).toBeGreaterThan(0);
  });
});

describe('a newer version’s pieces survive a backup and a restore here (#1110, #340)', () => {
  it('carries entries it can’t read verbatim, and a restore keeps them, once', () => {
    const future = { id: 'piece-future', name: 'Bean', shape: 'torus', savedAt: 9 };
    localStorage.setItem(MY_FURNITURE_STORAGE_KEY, JSON.stringify({ pieces: [future] }));
    saveMyPiece(piece, { now: () => 1, idTag: 'a' });
    const bundle = createBackup(makeLayout());
    expect(bundle.myFurniture).toContainEqual(future);
    expect(bundle.myFurniture).toHaveLength(2);

    localStorage.clear();
    const parsed = parseBackup(JSON.stringify(bundle));
    if (!parsed.ok) throw new Error('parse');
    expect(parsed.bundle.invalid).toBe(0);
    restoreBackup(parsed.bundle, makeLayout());
    restoreBackup(parsed.bundle, makeLayout());
    const stored = JSON.parse(localStorage.getItem(MY_FURNITURE_STORAGE_KEY)!) as { pieces: unknown[] };
    expect(stored.pieces.filter((entry) => JSON.stringify(entry) === JSON.stringify(future))).toHaveLength(1);
    expect(listMyFurniture()).toHaveLength(1);
  });

  it('still counts junk as unreadable and stores none of it', () => {
    const bundle = { ...createBackup(makeLayout()), myFurniture: ['junk', { no: 'id' }, { id: 'big', blob: 'x'.repeat(5000) }] };
    const parsed = parseBackup(JSON.stringify(bundle));
    if (!parsed.ok) throw new Error('parse');
    expect(parsed.bundle.invalid).toBe(3);
    restoreBackup(parsed.bundle, makeLayout());
    expect(localStorage.getItem(MY_FURNITURE_STORAGE_KEY)).toBeNull();
  });
});
