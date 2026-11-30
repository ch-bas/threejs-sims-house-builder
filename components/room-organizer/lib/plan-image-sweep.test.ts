import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeFloor, makeLayout } from './__testfixtures__/fixtures';
import { STORAGE_KEY } from './constants';
import { compactPlanImage, pinPlanImages } from './plan-image-ref';
import {
  PLAN_IMAGE_SWEEP_GRACE_MS,
  createSweepableMemoryBackend,
  hashPlanImage,
  namedPlanImageRefs,
  receiveForgottenPlanImages,
  resetPlanImageStoreForTests,
  setPersistenceManagerForTests,
  setPlanImageBackendForTests,
  storePlanImage,
  storedPlanImageRef,
  sweepOrphanPlanImages,
  type PlanImageNameSource,
} from './plan-image-store';
import { VERSION_HISTORY_STORAGE_KEY, VERSION_KEPT_STORAGE_KEY, keepLayout, recordSnapshot } from './version-history';

const A = `data:image/jpeg;base64,${'A'.repeat(3000)}`;
const B = `data:image/jpeg;base64,${'B'.repeat(3000)}`;
const C = `data:image/png;base64,${'C'.repeat(3000)}`;
const WEEK = PLAN_IMAGE_SWEEP_GRACE_MS;
const LATER = 10 * WEEK;

/** A localStorage stand-in a sweep can enumerate. */
class Source implements PlanImageNameSource {
  readonly map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe('the orphan sweep (#936)', () => {
  let records: Map<string, { image: string; storedAt: number }>;
  let source: Source;
  let refA: string;
  let refB: string;
  let refC: string;

  /** Store each image as a past session did, then start a fresh session that holds none of them. */
  async function storedLongAgo(...images: string[]): Promise<void> {
    for (const image of images) await storePlanImage(image);
    resetPlanImageStoreForTests();
    setPlanImageBackendForTests(createSweepableMemoryBackend(records, () => 0));
    setPersistenceManagerForTests({ persisted: () => Promise.resolve(true) });
  }

  beforeEach(async () => {
    records = new Map();
    source = new Source();
    setPlanImageBackendForTests(createSweepableMemoryBackend(records, () => 0));
    setPersistenceManagerForTests({ persisted: () => Promise.resolve(true) });
    refA = (await hashPlanImage(A))!;
    refB = (await hashPlanImage(B))!;
    refC = (await hashPlanImage(C))!;
  });
  afterEach(() => resetPlanImageStoreForTests());

  const sweep = (now = LATER): Promise<string[]> => sweepOrphanPlanImages({ sources: [source], now });

  it('deletes an image nothing names, once it is past the grace', async () => {
    await storedLongAgo(A);
    expect(await sweep(WEEK - 1)).toEqual([]);
    expect(records.has(refA)).toBe(true);
    expect(await sweep(WEEK)).toEqual([refA]);
    expect(records.has(refA)).toBe(false);
  });

  it('never deletes an image written “in the future” (a clock change)', async () => {
    records.set(refA, { image: A, storedAt: LATER * 2 });
    expect(await sweep()).toEqual([]);
    expect(records.has(refA)).toBe(true);
  });

  it('keeps an image the autosave names, on any storey', async () => {
    await storedLongAgo(A, B, C);
    const house = makeLayout({
      floorPlanImageRef: refA,
      floors: [makeFloor(), makeFloor({ id: 'first', name: 'First', floorPlanImageRef: refB })],
    });
    source.setItem(STORAGE_KEY, JSON.stringify(house));
    expect(await sweep()).toEqual([refC]);
    expect([...records.keys()].sort()).toEqual([refA, refB].sort());
  });

  it('keeps an image a library house, a recovered copy or a received house names', async () => {
    await storedLongAgo(A, B, C);
    source.setItem('standalone-room-organizer-library:x', JSON.stringify(makeLayout({ floorPlanImageRef: refA })));
    // A recovered copy holds a house's raw JSON as a string: escaped, still named.
    source.setItem('standalone-room-organizer-layout-recovered', JSON.stringify({ raw: JSON.stringify(makeLayout({ floorPlanImageRef: refB })) }));
    source.setItem('some-other-app-on-this-origin', `{"x":"${refC}"}`);
    expect(await sweep()).toEqual([]);
    expect(records.size).toBe(3);
  });

  it('keeps an image a restore point or a kept version names, on any storey', async () => {
    await storePlanImage(A);
    await storePlanImage(B);
    const house = makeLayout({
      id: 'h',
      floorPlanImage: A,
      floors: [makeFloor(), makeFloor({ id: 'first', name: 'First', floorPlanImage: B })],
    });
    recordSnapshot(house, { storage: source, now: () => 1 });
    keepLayout(makeLayout({ id: 'k', floors: [makeFloor(), makeFloor({ id: 'up', name: 'Up', floorPlanImage: B })] }), { storage: source, now: () => 2 });
    // Only the restore points and kept versions are left naming them.
    expect([...source.map.keys()].every((key) => key.startsWith(VERSION_HISTORY_STORAGE_KEY))).toBe(true);
    expect(source.getItem(VERSION_KEPT_STORAGE_KEY)).toContain(refB);
    expect(source.getItem(VERSION_HISTORY_STORAGE_KEY)).not.toContain('data:image');
    await storedLongAgo(C);
    expect(await sweep()).toEqual([refC]);
    expect(records.has(refA)).toBe(true);
    expect(records.has(refB)).toBe(true);
    // The ring gives way: the kept version alone still keeps B.
    source.removeItem(VERSION_HISTORY_STORAGE_KEY);
    expect(await sweep()).toEqual([refA]);
    expect(records.has(refB)).toBe(true);
  });

  it('keeps an image a save holds inline: a tab could swap it for its ref', async () => {
    await storedLongAgo(A, B);
    source.setItem(STORAGE_KEY, JSON.stringify(makeLayout({ floors: [makeFloor(), makeFloor({ id: 'first', name: 'First', floorPlanImage: A })] })));
    expect(await sweep()).toEqual([refB]);
    expect(records.has(refA)).toBe(true);
  });

  it('keeps what this tab holds: on screen, or confirmed this session', async () => {
    await storedLongAgo(A, B, C);
    pinPlanImages([A]);
    // Read back this session (a load by ref): confirmed.
    await storePlanImage(B);
    expect(storedPlanImageRef(B)).toBe(refB);
    expect(await sweep()).toEqual([refC]);
    expect(records.has(refA)).toBe(true);
    expect(records.has(refB)).toBe(true);
  });

  it('deletes nothing when any key can’t be read', async () => {
    await storedLongAgo(A);
    const broken: PlanImageNameSource = {
      length: 2,
      key: (index) => (index === 0 ? 'fine' : 'broken'),
      getItem: (key) => {
        if (key === 'broken') throw new Error('SecurityError');
        return '{}';
      },
    };
    expect(await sweepOrphanPlanImages({ sources: [broken], now: LATER })).toEqual([]);
    const lying: PlanImageNameSource = { length: 1, key: () => null, getItem: () => null };
    expect(await sweepOrphanPlanImages({ sources: [lying], now: LATER })).toEqual([]);
    expect(records.has(refA)).toBe(true);
  });

  it('reads storage again before deleting: a save meanwhile keeps its image', async () => {
    await storedLongAgo(A);
    let reads = 0;
    const racing: PlanImageNameSource = {
      length: 1,
      key: () => 'house',
      getItem: () => {
        reads += 1;
        // The first pass sees nothing; another tab then saves naming A.
        return reads === 1 ? '{}' : JSON.stringify({ floorPlanImageRef: refA });
      },
    };
    expect(await sweepOrphanPlanImages({ sources: [racing], now: LATER })).toEqual([]);
    expect(reads).toBe(2);
    expect(records.has(refA)).toBe(true);
  });

  it('a swept ref is never written by a save afterwards', async () => {
    await storePlanImage(A);
    const house = makeLayout({ floorPlanImage: A });
    expect(compactPlanImage(house).floorPlanImageRef).toBe(refA);
    // Another tab swept it: this tab forgets it, and the save stays inline.
    records.delete(refA);
    receiveForgottenPlanImages([refA]);
    expect(storedPlanImageRef(A)).toBeNull();
    expect(compactPlanImage(house)).toBe(house);
  });

  it('a tab told of a sweep stores again the image it has on screen', async () => {
    await storePlanImage(A);
    pinPlanImages([A]);
    records.delete(refA);
    receiveForgottenPlanImages([refA, refB]);
    // Re-stored in the background.
    await new Promise((resolve) => setTimeout(resolve, 0));
    await storePlanImage(A);
    expect(records.get(refA)?.image).toBe(A);
    expect(storedPlanImageRef(A)).toBe(refA);
  });

  it('without a store that lists, nothing is swept', async () => {
    setPlanImageBackendForTests(null);
    expect(await sweep()).toEqual([]);
  });

  it('finds every ref and inline image a stored value holds', async () => {
    source.setItem('a', JSON.stringify({ floors: [{ floorPlanImageRef: refA }], x: [refB] }));
    source.setItem('b', JSON.stringify({ raw: JSON.stringify({ floorPlanImage: C }) }));
    const named = await namedPlanImageRefs([source]);
    expect(named && [...named].sort()).toEqual([refA, refB, refC].sort());
  });
});
