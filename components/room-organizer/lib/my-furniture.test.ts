// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeLayout } from './__testfixtures__/fixtures';
import { createBackup, describeRestore, parseBackup, restoreBackup, summarizeBackup } from './backup';
import { describeContents } from './backup-file';
import {
  MAX_MY_PIECES,
  MY_FURNITURE_STORAGE_KEY,
  deleteMyPiece,
  importMyFurniture,
  listMyFurniture,
  parseMyPiece,
  saveMyPiece,
  subscribeMyFurniture,
} from './my-furniture';
import { resetTourPhaseForTests, setTourPhase } from './tour-session';
import type { CustomPieceSpec } from './custom-furniture';

const sofa: CustomPieceSpec = {
  name: 'Old sofa',
  shape: 'l-shape',
  width: 2.4,
  depth: 1.6,
  height: 0.85,
  color: '#336699',
  category: 'seating',
  price: 350,
};

beforeEach(() => {
  localStorage.clear();
  resetTourPhaseForTests();
  setTourPhase('none');
});

afterEach(() => {
  resetTourPhaseForTests();
});

describe('My furniture storage (#1110)', () => {
  it('saves, lists newest first and deletes, telling the panel each time', () => {
    let signals = 0;
    const stop = subscribeMyFurniture(() => {
      signals += 1;
    });
    const first = saveMyPiece(sofa, { now: () => 100, idTag: 'a' });
    const second = saveMyPiece({ ...sofa, name: 'Desk', shape: 'box' }, { now: () => 200, idTag: 'b' });
    expect(first).not.toBeNull();
    expect(listMyFurniture().map((piece) => piece.name)).toEqual(['Desk', 'Old sofa']);
    expect(deleteMyPiece(first!.id)).toBe(true);
    expect(listMyFurniture().map((piece) => piece.id)).toEqual([second!.id]);
    expect(deleteMyPiece('missing')).toBe(false);
    expect(signals).toBe(3);
    stop();
  });

  it('keeps an entry it can’t read through every write (#340)', () => {
    localStorage.setItem(MY_FURNITURE_STORAGE_KEY, JSON.stringify({ pieces: [{ id: 'x', name: 'From the future', shape: 'torus' }], extra: 1 }));
    expect(listMyFurniture()).toEqual([]);
    saveMyPiece(sofa, { now: () => 5, idTag: 'z' });
    const stored = JSON.parse(localStorage.getItem(MY_FURNITURE_STORAGE_KEY)!) as { pieces: unknown[]; extra: number };
    expect(stored.extra).toBe(1);
    expect(stored.pieces).toContainEqual({ id: 'x', name: 'From the future', shape: 'torus' });
    expect(listMyFurniture()).toHaveLength(1);
  });

  it('validates every field and keeps only its own', () => {
    const good = { ...sofa, id: 'p1', savedAt: 1 };
    // A newer build's field is carried, not dropped (#1179).
    expect(parseMyPiece({ ...good, sneaky: true })).toEqual({ ...good, sneaky: true });
    expect(parseMyPiece({ ...good, huge: 'x'.repeat(5000) })).toEqual(good);
    expect(parseMyPiece({ ...good, width: 0 })).toBeNull();
    expect(parseMyPiece({ ...good, height: 50 })).toBeNull();
    expect(parseMyPiece({ ...good, color: 'url(x)' })).toBeNull();
    expect(parseMyPiece({ ...good, category: 'people' })).toBeNull();
    expect(parseMyPiece({ ...good, category: 'constructor' })).toBeNull();
    expect(parseMyPiece({ ...good, price: -1 })).toBeNull();
    expect(parseMyPiece({ ...good, name: '' })).toBeNull();
    expect(parseMyPiece({ ...good, shape: 'cube' })).toBeNull();
  });

  it('writes and reads nothing in a tour', () => {
    saveMyPiece(sofa, { now: () => 1, idTag: 'a' });
    setTourPhase('touring');
    expect(listMyFurniture()).toEqual([]);
    expect(saveMyPiece(sofa, { now: () => 2, idTag: 'b' })).toBeNull();
    expect(importMyFurniture([{ ...sofa, id: 'c', savedAt: 3 }])).toBeNull();
    setTourPhase('none');
    expect(listMyFurniture()).toHaveLength(1);
  });

  it('stops at the cap', () => {
    for (let i = 0; i < MAX_MY_PIECES; i += 1) saveMyPiece(sofa, { now: () => i, idTag: String(i) });
    expect(saveMyPiece(sofa, { now: () => 1_000, idTag: 'over' })).toBeNull();
    expect(listMyFurniture()).toHaveLength(MAX_MY_PIECES);
  });
});

describe('My furniture in backups (#1110)', () => {
  it('rides in the backup, is counted, and a restore adds what this browser lacks', () => {
    saveMyPiece(sofa, { now: () => 100, idTag: 'a' });
    const bundle = createBackup(makeLayout());
    expect(bundle.myFurniture).toHaveLength(1);

    localStorage.clear();
    saveMyPiece({ ...sofa, name: 'Lamp table', shape: 'cylinder' }, { now: () => 50, idTag: 'b' });
    const parsed = parseBackup(JSON.stringify(bundle));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const summary = summarizeBackup(parsed.bundle);
    expect(summary.myFurniture).toBe(1);
    expect(describeContents(summary)).toContain('1 piece of My furniture');

    const report = restoreBackup(parsed.bundle, makeLayout());
    expect(report.myFurniture).toBe(1);
    expect(describeRestore(report)).toContain('1 piece of My furniture');
    expect(listMyFurniture().map((piece) => piece.name)).toEqual(['Old sofa', 'Lamp table']);

    // Restoring the same file again adds nothing new.
    const again = restoreBackup(parsed.bundle, makeLayout());
    expect(again.myFurniture).toBe(0);
    expect(listMyFurniture()).toHaveLength(2);
  });

  it('leaves the part out when there are no pieces, and counts junk as unreadable', () => {
    expect('myFurniture' in createBackup(makeLayout())).toBe(false);
    const bundle = { ...createBackup(makeLayout()), myFurniture: ['bad', { id: 'newer' }, { ...sofa, id: 'ok', savedAt: 1 }] };
    const parsed = parseBackup(JSON.stringify(bundle));
    expect(parsed.ok && parsed.bundle.myFurniture?.length).toBe(1);
    expect(parsed.ok && parsed.bundle.invalid).toBe(1);
    // An object with an id is a newer version's piece: kept, not counted as unreadable.
    expect(parsed.ok && parsed.bundle.myFurnitureKept).toEqual([{ id: 'newer' }]);
  });
});
