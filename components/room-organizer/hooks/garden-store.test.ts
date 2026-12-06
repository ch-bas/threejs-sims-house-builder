// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeLayout } from '../lib/__testfixtures__/fixtures';
import { createBackup, parseBackup, restoreBackup } from '../lib/backup';
import { parseGardens } from '../lib/garden-care';
import { measureStorage, tenantOfKey } from '../lib/storage-meter';
import { resetTourPhaseForTests, setTourPhase } from '../lib/tour-session';
import { GARDEN_STORAGE_KEY, advanceGardenClock, flushGarden, gardenLooks, resetGardenStoreForTests, syncGarden } from './garden-store';

const stored = () => parseGardens(localStorage.getItem(GARDEN_STORAGE_KEY));

describe('the garden kept beside the house (#1122)', () => {
  beforeEach(() => {
    localStorage.clear();
    resetTourPhaseForTests();
    resetGardenStoreForTests();
  });
  afterEach(() => {
    vi.useRealTimers();
    resetGardenStoreForTests();
    resetTourPhaseForTests();
  });

  it('writes a little after a change, and at once on a flush', () => {
    vi.useFakeTimers();
    syncGarden('home', [{ id: 'p', type: 'flowerbed' }]);
    syncGarden('home', [{ id: 'p', type: 'flowerbed' }, { id: 'q', type: 'tulips' }]);
    expect(localStorage.getItem(GARDEN_STORAGE_KEY)).toBeNull();
    vi.advanceTimersByTime(3000);
    expect([...stored().get('home')!.plants.keys()]).toEqual(['p', 'q']);
    advanceGardenClock(0.5, false);
    flushGarden();
    expect(stored().get('home')!.day).toBe(0.5);
    // A house with nothing planted is not kept.
    syncGarden('bare', []);
    advanceGardenClock(1, false);
    flushGarden();
    expect(stored().has('bare')).toBe(false);
    expect(stored().has('home')).toBe(true);
  });

  it('never writes a tour, and leaving the tour forgets its garden and keeps the stored ones (review repro)', () => {
    vi.useFakeTimers();
    const before = JSON.stringify([['home', [5, [['p', 1, 4, 1]]]], ['other', [3, [['q', 0, 0, 0]]]]]);
    localStorage.setItem(GARDEN_STORAGE_KEY, before);
    setTourPhase('touring');
    syncGarden('shared', [{ id: 'x', type: 'flowerbed' }]);
    advanceGardenClock(1, false);
    flushGarden();
    vi.advanceTimersByTime(10_000);
    expect(localStorage.getItem(GARDEN_STORAGE_KEY)).toBe(before);
    // Kept or left: the tour's garden is dropped, its pending write too.
    setTourPhase('none');
    vi.advanceTimersByTime(10_000);
    expect(localStorage.getItem(GARDEN_STORAGE_KEY)).toBe(before);
    syncGarden('home', [{ id: 'p', type: 'flowerbed' }]);
    advanceGardenClock(0.1, false);
    flushGarden();
    const after = stored();
    expect([...after.keys()].sort()).toEqual(['home', 'other']);
    expect(after.get('home')!.day).toBeCloseTo(5.1);
    expect(after.get('other')!.day).toBe(3);
    expect(after.has('shared')).toBe(false);
  });

  it('starts the kept copy of a toured house from what this browser stored, not the tour', () => {
    setTourPhase('touring');
    syncGarden('shared', []);
    syncGarden('shared', [{ id: 'x', type: 'flowerbed' }]);
    expect(gardenLooks().get('x')).toEqual({ growth: 0 });
    setTourPhase('kept');
    // Synced again, outside the tour: first seen here, so grown.
    expect(gardenLooks().has('x')).toBe(false);
    advanceGardenClock(0.25, false);
    flushGarden();
    expect(stored().get('shared')!.plants.get('x')!.planted).toBe(-1000);
  });

  it("re-reads the key before writing, so another tab's gardens survive", () => {
    syncGarden('mine', [{ id: 'p', type: 'flowerbed' }]);
    flushGarden();
    // Another tab writes its own house meanwhile.
    const other = JSON.parse(localStorage.getItem(GARDEN_STORAGE_KEY)!) as unknown[];
    localStorage.setItem(GARDEN_STORAGE_KEY, JSON.stringify([...other, ['theirs', [2, [['t', 0, 0, 0]]]]]));
    advanceGardenClock(0.5, false);
    flushGarden();
    expect(stored().get('theirs')!.day).toBe(2);
    expect(stored().get('mine')!.day).toBe(0.5);
  });

  it('rides in backups, restored only where none is stored and only as read back, and shows in the storage meter', () => {
    syncGarden('home', [{ id: 'p', type: 'flowerbed' }]);
    advanceGardenClock(2, false);
    flushGarden();
    const mine = localStorage.getItem(GARDEN_STORAGE_KEY);
    expect(tenantOfKey(GARDEN_STORAGE_KEY)).toBe('garden');
    expect(measureStorage(localStorage).byTenant.garden).toBeGreaterThan(0);
    const bundle = createBackup(makeLayout());
    expect(bundle.settings[GARDEN_STORAGE_KEY]).toBe(mine);

    // A browser with a garden of its own keeps it (add-only).
    const parsed = parseBackup(JSON.stringify(bundle));
    if (!parsed.ok) throw new Error('backup refused');
    restoreBackup(parsed.bundle, makeLayout());
    expect(localStorage.getItem(GARDEN_STORAGE_KEY)).toBe(mine);
    // A browser without one gets it, read back through the parser: junk rows are dropped.
    localStorage.clear();
    const junk = JSON.stringify([['home', [2, [['p', -1000, 2, -1000], ['bad', 'x', 0, 0]]]], ['nope', 'x']]);
    const crafted = parseBackup(JSON.stringify({ ...bundle, settings: { [GARDEN_STORAGE_KEY]: junk } }));
    if (!crafted.ok) throw new Error('backup refused');
    restoreBackup(crafted.bundle, makeLayout());
    expect(stored().get('home')!.plants.size).toBe(1);
    expect(stored().has('nope')).toBe(false);
  });
});
