// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createFakeLocks } from './__testfixtures__/fake-indexeddb';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import {
  BLOB_SWEEP_KEY,
  SWEEP_EVERY_MS,
  SWEEP_GRACE_MS,
  holdTabLock,
  isOnlyTab,
  readFreedBlobs,
  resetTabLockForTests,
  spareBlob,
  sweepBlobs,
  type SweepInput,
  type SweepableStore,
} from './blob-sweep';
import { STORAGE_KEY } from './constants';
import { DESIGN_OPTIONS_KEY, DESIGN_OPTIONS_SAVED_KEY } from './design-options';
import { LIBRARY_KEY_PREFIX } from './library';
import { MY_FURNITURE_STORAGE_KEY } from './my-furniture';
import { PASTEBOARD_STORAGE_KEY, addReceivedLayout } from './pasteboard';
import { RECOVERY_STORAGE_KEY } from './persistence';
import { VERSION_HISTORY_STORAGE_KEY, VERSION_KEPT_STORAGE_KEY } from './version-history';

const ref = (digit: string): string => `sha256-${digit.repeat(64)}`;
const A = ref('a');
const B = ref('b');
const START = 1_800_000_000_000;

function memoryStore(sizes: Record<string, number>): SweepableStore & { records: Map<string, number> } {
  const records = new Map(Object.entries(sizes));
  return {
    records,
    refs: () => Promise.resolve([...records.keys()]),
    remove(refs, mayDelete) {
      const freed = { count: 0, bytes: 0 };
      for (const each of refs) {
        if (!mayDelete(each)) continue;
        freed.count += 1;
        freed.bytes += records.get(each) ?? 0;
        records.delete(each);
      }
      return Promise.resolve(freed);
    },
  };
}

function sweep(store: SweepableStore, now: number, input: Partial<SweepInput> = {}): ReturnType<typeof sweepBlobs> {
  return sweepBlobs({
    storage: localStorage,
    stores: [store],
    otherText: () => Promise.resolve(''),
    heldText: () => '',
    onlyTab: () => Promise.resolve(true),
    now,
    ...input,
  });
}

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

describe('the clean-up of stored images and models (#1269)', () => {
  it('deletes an unnamed record only after the grace period, and adds up what it freed', async () => {
    const images = memoryStore({ [A]: 100 });
    const models = memoryStore({ [B]: 2000 });
    const stores = [images, models];
    expect(await sweep(images, START, { stores })).toEqual({ count: 0, bytes: 0 });
    expect(await sweep(images, START + SWEEP_GRACE_MS - 1, { stores })).toEqual({ count: 0, bytes: 0 });
    expect(images.records.size + models.records.size).toBe(2);
    expect(await sweep(images, START + SWEEP_GRACE_MS + SWEEP_EVERY_MS, { stores })).toEqual({ count: 2, bytes: 2100 });
    expect(images.records.size + models.records.size).toBe(0);
    expect(readFreedBlobs()).toEqual({ count: 2, bytes: 2100 });
  });

  it.each([
    ['the main save', STORAGE_KEY],
    ['a library house', `${LIBRARY_KEY_PREFIX}one`],
    ['the design options', DESIGN_OPTIONS_KEY],
    ['a design option’s saved house', DESIGN_OPTIONS_SAVED_KEY],
    ['a restore point', VERSION_HISTORY_STORAGE_KEY],
    ['a kept version', VERSION_KEPT_STORAGE_KEY],
    ['a recovered copy', `${RECOVERY_STORAGE_KEY}-1`],
    ['the pasteboard', PASTEBOARD_STORAGE_KEY],
    ['a piece of my furniture', MY_FURNITURE_STORAGE_KEY],
    ['a key this build doesn’t know', 'standalone-room-organizer-from-a-newer-build'],
  ])('keeps a record %s names, plain or as escaped text', async (_holder, key) => {
    const store = memoryStore({ [A]: 1, [B]: 1 });
    localStorage.setItem(key, JSON.stringify({ floorPlanImageRef: A, raw: JSON.stringify({ photoRef: B }) }));
    await sweep(store, START);
    await sweep(store, START + 2 * SWEEP_GRACE_MS);
    expect([...store.records.keys()]).toEqual([A, B]);
  });

  it('keeps a record named outside localStorage: a safety copy, the house on screen', async () => {
    const store = memoryStore({ [A]: 1 });
    const otherText = (): Promise<string> => Promise.resolve(JSON.stringify([[STORAGE_KEY, JSON.stringify({ modelRef: A })]]));
    await sweep(store, START, { otherText });
    await sweep(store, START + 2 * SWEEP_GRACE_MS, { otherText });
    expect(store.records.has(A)).toBe(true);
  });

  it('keeps a record a house received from a link names: the pasteboard is in localStorage', async () => {
    const store = memoryStore({ [A]: 1, [B]: 1 });
    const received = makeLayout({ floors: [makeFloor({ items: [makeItem({ id: 'model', modelRef: A }), makeItem({ id: 'photo', photoRef: B })] })] });
    expect(addReceivedLayout(received)?.duplicate).toBe(false);
    await sweep(store, START);
    await sweep(store, START + 2 * SWEEP_GRACE_MS);
    expect([...store.records.keys()]).toEqual([A, B]);
    // Taken off the board, nothing names them any more.
    localStorage.removeItem(PASTEBOARD_STORAGE_KEY);
    await sweep(store, START + 4 * SWEEP_GRACE_MS);
    await sweep(store, START + 6 * SWEEP_GRACE_MS);
    expect(store.records.size).toBe(0);
  });

  it('keeps a record this tab’s memory names: an undo step, the clipboard', async () => {
    const store = memoryStore({ [A]: 1, [B]: 1 });
    const heldText = (): string => JSON.stringify({ past: [{ modelRef: A }] });
    await sweep(store, START, { heldText });
    // Never marked while held: its grace period starts when the tab lets go.
    expect(Object.keys((JSON.parse(localStorage.getItem(BLOB_SWEEP_KEY)!) as { unnamed: object }).unnamed)).toEqual([B]);
    await sweep(store, START + 2 * SWEEP_GRACE_MS, { heldText });
    expect([...store.records.keys()]).toEqual([A]);
  });

  it('reads the tab’s memory again for each record inside the deleting transaction', async () => {
    const store = memoryStore({ [A]: 1, [B]: 1 });
    await sweep(store, START);
    let held = '';
    const remove = store.remove.bind(store);
    store.remove = (refs, mayDelete) => {
      // An undo brings a house back between the reading and the deleting.
      held = JSON.stringify({ photoRef: A });
      return remove(refs, mayDelete);
    };
    expect(await sweep(store, START + SWEEP_GRACE_MS, { heldText: () => held })).toEqual({ count: 1, bytes: 1 });
    expect([...store.records.keys()]).toEqual([A]);
  });

  it('deletes nothing when the tab can’t say what it holds, then or inside the transaction', async () => {
    const store = memoryStore({ [A]: 1 });
    await sweep(store, START);
    const remove = store.remove.bind(store);
    let transactions = 0;
    store.remove = (refs, mayDelete) => ((transactions += 1), remove(refs, mayDelete));
    expect(await sweep(store, START + SWEEP_GRACE_MS, { heldText: () => null })).toEqual({ count: 0, bytes: 0 });
    // No deleting transaction is even opened.
    expect(transactions).toBe(0);
    let asked = 0;
    const lateNull = (): string | null => ((asked += 1) > 1 ? null : '');
    expect(await sweep(store, START + SWEEP_GRACE_MS + SWEEP_EVERY_MS, { heldText: lateNull })).toEqual({ count: 0, bytes: 0 });
    expect(asked).toBe(2);
    expect(transactions).toBe(1);
    expect(store.records.has(A)).toBe(true);
  });

  it('deletes nothing while another tab is open', async () => {
    const store = memoryStore({ [A]: 1 });
    await sweep(store, START);
    await sweep(store, START + SWEEP_GRACE_MS, { onlyTab: () => Promise.resolve(false) });
    expect(store.records.has(A)).toBe(true);
  });

  it('a run held back by another tab does not use up the day', async () => {
    const store = memoryStore({ [A]: 1 });
    await sweep(store, START);
    const heldBackAt = START + SWEEP_GRACE_MS;
    expect(await sweep(store, heldBackAt, { onlyTab: () => Promise.resolve(false) })).toEqual({ count: 0, bytes: 0 });
    expect(store.records.has(A)).toBe(true);
    // The marks were written, but the run was held back so the next page load retries.
    const held = JSON.parse(localStorage.getItem(BLOB_SWEEP_KEY)!) as { sweptAt: number; unnamed: Record<string, number> };
    expect(held.unnamed[A]).toBe(START);
    expect(held.sweptAt).toBe(START);
    expect(await sweep(store, heldBackAt + 60 * 60 * 1000)).toEqual({ count: 1, bytes: 1 });
    expect(store.records.size).toBe(0);
  });

  it('a run held back because the tab cannot say what it holds does not use up the day', async () => {
    const store = memoryStore({ [A]: 1 });
    await sweep(store, START);
    const heldBackAt = START + SWEEP_GRACE_MS;
    expect(await sweep(store, heldBackAt, { heldText: () => null })).toEqual({ count: 0, bytes: 0 });
    expect(store.records.has(A)).toBe(true);
    const held = JSON.parse(localStorage.getItem(BLOB_SWEEP_KEY)!) as { sweptAt: number; unnamed: Record<string, number> };
    expect(held.unnamed[A]).toBe(START);
    expect(held.sweptAt).toBe(START);
    expect(await sweep(store, heldBackAt + 60 * 60 * 1000)).toEqual({ count: 1, bytes: 1 });
    expect(store.records.size).toBe(0);
  });

  it('starts the grace period again once a record was named or looked up', async () => {
    const store = memoryStore({ [A]: 1, [B]: 1 });
    await sweep(store, START);
    const later = START + SWEEP_GRACE_MS - SWEEP_EVERY_MS;
    localStorage.setItem(STORAGE_KEY, A);
    await sweep(store, later);
    localStorage.removeItem(STORAGE_KEY);
    spareBlob(B);
    await sweep(store, later + SWEEP_EVERY_MS);
    expect(store.records.size).toBe(2);
  });

  it('keeps a record that is saved or looked up between the reading and the deleting', async () => {
    const store = memoryStore({ [A]: 1, [B]: 1 });
    await sweep(store, START);
    const remove = store.remove.bind(store);
    store.remove = (refs, mayDelete) => {
      expect(refs).toEqual([A, B]);
      localStorage.setItem(STORAGE_KEY, A);
      spareBlob(B);
      return remove(refs, mayDelete);
    };
    expect(await sweep(store, START + SWEEP_GRACE_MS)).toEqual({ count: 0, bytes: 0 });
    expect(store.records.size).toBe(2);
  });

  it('deletes nothing when anything can’t be read or the marks can’t be written', async () => {
    const store = memoryStore({ [A]: 1 });
    await sweep(store, START);
    const due = START + SWEEP_GRACE_MS;
    const broken = (): never => {
      throw new Error('blocked');
    };
    const storage = (over: Partial<SweepInput['storage']>): SweepInput['storage'] => ({
      length: 1,
      key: () => STORAGE_KEY,
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
      ...over,
    });
    const failures: Partial<SweepInput>[] = [
      { stores: [store, { ...store, refs: () => Promise.reject(new Error('blocked')) }] },
      { otherText: () => Promise.reject(new Error('blocked')) },
      { heldText: broken },
      { storage: storage({ key: broken }) },
      { storage: storage({ getItem: broken }) },
      { storage: storage({ setItem: broken }) },
    ];
    for (const failure of failures) await expect(sweep(store, due, failure)).rejects.toThrow('blocked');
    expect(store.records.has(A)).toBe(true);
  });

  it('starts every grace period again when the marks are damaged or from the future', async () => {
    for (const damaged of ['{', 'null', '5', JSON.stringify({ unnamed: { [A]: 'x' } }), JSON.stringify({ unnamed: { [A]: START * 2 } })]) {
      const store = memoryStore({ [A]: 1 });
      localStorage.setItem(BLOB_SWEEP_KEY, damaged);
      await sweep(store, START);
      await sweep(store, START + SWEEP_GRACE_MS - 1);
      expect(store.records.has(A)).toBe(true);
    }
  });

  it('runs once a day', async () => {
    const store = memoryStore({ [A]: 1 });
    await sweep(store, START);
    await expect(sweep(store, START + 1, { otherText: () => Promise.reject(new Error('read')) })).resolves.toEqual({ count: 0, bytes: 0 });
  });
});

describe('whether another tab is open', () => {
  const locks = (names: string[]): LockManager => ({ query: () => Promise.resolve({ held: names.map((name) => ({ name })) }) }) as unknown as LockManager;
  const TAB = 'standalone-room-organizer-tab';

  it('counts the tab locks, and never says yes where it can’t tell', async () => {
    expect(await isOnlyTab(locks([TAB, 'another-page']))).toBe(true);
    expect(await isOnlyTab(locks([TAB, TAB]))).toBe(false);
    expect(await isOnlyTab(locks([]))).toBe(false);
    expect(await isOnlyTab(undefined)).toBe(false);
  });
});

describe('the tab lock', () => {
  beforeEach(() => resetTabLockForTests());
  afterEach(() => resetTabLockForTests());

  it('is held once per page however often it is asked for, so the page never reads as two tabs', async () => {
    const locks = createFakeLocks();
    expect(await isOnlyTab(locks)).toBe(false);
    holdTabLock(locks);
    holdTabLock(locks);
    holdTabLock(locks);
    expect(locks.requests).toBe(1);
    expect(await isOnlyTab(locks)).toBe(true);
  });

  it('counts a second page', async () => {
    const locks = createFakeLocks();
    holdTabLock(locks);
    // Another tab: its own module, the same browser's locks.
    resetTabLockForTests();
    holdTabLock(locks);
    expect(await isOnlyTab(locks)).toBe(false);
  });

  it('asks again after a request that failed, and does nothing without the Web Locks API', async () => {
    let requests = 0;
    const refusing = { request: () => ((requests += 1), Promise.reject(new DOMException('No', 'SecurityError'))) } as unknown as LockManager;
    holdTabLock(refusing);
    await Promise.resolve();
    await Promise.resolve();
    holdTabLock(refusing);
    expect(requests).toBe(2);
    expect(() => holdTabLock(undefined)).not.toThrow();
  });
});
