// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearFloorPlanDecodes, ensureFloorPlanImageDecoded, floorPlanDecodesForTests, keepFloorPlanDecodes } from '../canvas-2d/render';
import { makeFloor, makeLayout } from './__testfixtures__/fixtures';
import { backupNamesPlanImages, createBackup, inlineBackupPlanImages, parseBackup, restoreBackup, snapshotPlanRefs, storeBackupPlanImages } from './backup';
import { compactPlanImage } from './plan-image-ref';
import {
  createMemoryPlanImageBackend,
  hashPlanImage,
  loadPlanImage,
  resetPlanImageStoreForTests,
  setPersistenceManagerForTests,
  setPlanImageBackendForTests,
  storePlanImage,
} from './plan-image-store';
import { planUploadLanding } from './storey-plans';
import { MAX_STORAGE_ENTRY_CHARS, getSnapshot, keepLayout, listKeptVersions, listSnapshots, recordSnapshot, withSnapshotPlans } from './version-history';
import type { RoomLayout } from './types';

const GROUND = `data:image/jpeg;base64,${'G'.repeat(4000)}`;
const UPPER = `data:image/jpeg;base64,${'U'.repeat(4000)}`;
const KEPT = `data:image/png;base64,${'K'.repeat(4000)}`;
const PERSISTENT = { persisted: () => Promise.resolve(true) };

function twoStoreys(id: string, upper: string): RoomLayout {
  return makeLayout({
    id,
    name: id,
    floorPlanImage: GROUND,
    floors: [makeFloor(), makeFloor({ id: 'first', name: 'First', floorPlanImage: upper })],
  });
}

describe('backups carry the images restore points and kept versions name (#936)', () => {
  let records: Map<string, string>;
  beforeEach(() => {
    window.localStorage.clear();
    records = new Map();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(records));
    setPersistenceManagerForTests(PERSISTENT);
  });
  afterEach(() => {
    resetPlanImageStoreForTests();
    window.localStorage.clear();
  });

  it('a backup carries each image once, and a fresh browser restores points that open whole', async () => {
    await storePlanImage(GROUND);
    await storePlanImage(UPPER);
    await storePlanImage(KEPT);
    // Only a restore point and a kept version name these images now.
    recordSnapshot(twoStoreys('h1', UPPER), { now: () => 1000 });
    keepLayout(twoStoreys('h2', KEPT), { now: () => 2000 });
    const asStored = createBackup(makeLayout({ name: 'Open, no plans' }));
    expect(snapshotPlanRefs(asStored).sort()).toEqual([await hashPlanImage(GROUND), await hashPlanImage(UPPER), await hashPlanImage(KEPT)].sort());
    // Refs alone: a partial backup.
    expect(backupNamesPlanImages(asStored)).toBe(true);
    const whole = await inlineBackupPlanImages(asStored);
    expect(backupNamesPlanImages(whole)).toBe(false);
    expect(Object.values(whole.planImages ?? {}).sort()).toEqual([GROUND, KEPT, UPPER].sort());
    // The entries themselves stay refs only.
    expect(JSON.stringify(whole.restorePoints)).not.toContain('data:image');
    expect(JSON.stringify(whole.keptVersions)).not.toContain('data:image');

    // A fresh browser.
    window.localStorage.clear();
    resetPlanImageStoreForTests();
    const fresh = new Map<string, string>();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(fresh));
    setPersistenceManagerForTests(PERSISTENT);
    const parsed = parseBackup(JSON.stringify(whole));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    await storeBackupPlanImages(parsed.bundle);
    expect([...fresh.values()].sort()).toEqual([GROUND, KEPT, UPPER].sort());
    restoreBackup(parsed.bundle, makeLayout({ name: 'Open' }));
    const [point] = listSnapshots();
    const restored = await withSnapshotPlans(getSnapshot(point!.id)!, point!, makeLayout());
    expect(restored.floorPlanImage).toBe(GROUND);
    expect(restored.floors[1]?.floorPlanImage).toBe(UPPER);
    const [kept] = listKeptVersions();
    expect(kept?.storeyPlans.first?.ref).toBe(await hashPlanImage(KEPT));
  });

  it('an image the store lost leaves the backup partial', async () => {
    const ref = (await storePlanImage(UPPER))!;
    recordSnapshot(twoStoreys('h1', UPPER), { now: () => 1000 });
    records.delete(ref);
    resetPlanImageStoreForTests();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(records));
    expect(backupNamesPlanImages(await inlineBackupPlanImages(createBackup(null)))).toBe(true);
  });

  it('an image past the restore cap is left out, and the backup counts as partial', async () => {
    const huge = `data:image/jpeg;base64,${'H'.repeat(MAX_STORAGE_ENTRY_CHARS)}`;
    await storePlanImage(huge);
    recordSnapshot(twoStoreys('h1', huge), { now: () => 1000 });
    const bundle = await inlineBackupPlanImages(createBackup(null));
    expect(Object.values(bundle.planImages ?? {})).not.toContain(huge);
    expect(backupNamesPlanImages(bundle)).toBe(true);
    // Even a file that carries it counts as partial: a restore would leave it out.
    const ref = (await hashPlanImage(huge))!;
    expect(backupNamesPlanImages({ ...bundle, planImages: { ...bundle.planImages, [ref]: huge } })).toBe(true);
  });

  it('a file’s image part is validated entry by entry', () => {
    const ok = `sha256-${'a'.repeat(64)}`;
    const parsed = parseBackup(
      JSON.stringify({
        format: 'house-builder-backup',
        version: 1,
        exportedAt: 1,
        main: null,
        planImages: { [ok]: GROUND, 'sha256-bad': GROUND, [`sha256-${'b'.repeat(64)}`]: 'javascript:alert(1)' },
      })
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.bundle.planImages).toEqual({ [ok]: GROUND });
    expect(parsed.bundle.invalid).toBe(2);
  });
});

describe('nothing deletes a stored plan image (#936)', () => {
  afterEach(() => resetPlanImageStoreForTests());

  it('an image removed from the house stays readable, so an older tab’s undo can name it again', async () => {
    const records = new Map<string, string>();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(records));
    setPersistenceManagerForTests(PERSISTENT);
    const ref = (await storePlanImage(GROUND))!;
    const named = compactPlanImage(makeLayout({ floorPlanImage: GROUND }));
    expect(named.floorPlanImageRef).toBe(ref);
    // The house drops it, many sessions later the store still has it.
    resetPlanImageStoreForTests();
    setPlanImageBackendForTests(createMemoryPlanImageBackend(records));
    expect(await loadPlanImage(ref)).toBe(GROUND);
    const store = await import('./plan-image-store');
    expect(Object.keys(store).filter((name) => /sweep|delete|remove|forget/i.test(name))).toEqual([]);
  });
});

describe('an upload read while the house changed is dropped (#936)', () => {
  const house = makeLayout({ id: 'h', floors: [makeFloor(), makeFloor({ id: 'first', name: 'First' })] });

  it('lands on the storey it was picked for', () => {
    expect(planUploadLanding({ houseId: 'h', floorId: 'first' }, house, false)).toBe('first');
  });

  it('is dropped after a whole-house load, even of a copy with the same ids', () => {
    expect(planUploadLanding({ houseId: 'h', floorId: 'first' }, house, true)).toBeNull();
  });

  it('is dropped for another house or a storey gone meanwhile', () => {
    expect(planUploadLanding({ houseId: 'other', floorId: 'first' }, house, false)).toBeNull();
    expect(planUploadLanding({ houseId: 'h', floorId: 'gone' }, house, false)).toBeNull();
  });
});

describe('the 2D plan’s decoded images (#936)', () => {
  afterEach(() => clearFloorPlanDecodes());

  it('keeps only the house’s images, and none at unmount', () => {
    void ensureFloorPlanImageDecoded(GROUND);
    void ensureFloorPlanImageDecoded(UPPER);
    void ensureFloorPlanImageDecoded(KEPT);
    expect(floorPlanDecodesForTests().sort()).toEqual([GROUND, KEPT, UPPER].sort());
    // The upper storey's plan was removed.
    keepFloorPlanDecodes(new Set([GROUND, KEPT]));
    expect(floorPlanDecodesForTests().sort()).toEqual([GROUND, KEPT].sort());
    clearFloorPlanDecodes();
    expect(floorPlanDecodesForTests()).toEqual([]);
  });

  it('holds at most two on a phone', () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({ matches: true, media: query }) as MediaQueryList) as typeof window.matchMedia;
    try {
      for (const image of [GROUND, UPPER, KEPT]) void ensureFloorPlanImageDecoded(image);
      expect(floorPlanDecodesForTests()).toEqual([UPPER, KEPT]);
    } finally {
      window.matchMedia = original;
    }
  });
});
