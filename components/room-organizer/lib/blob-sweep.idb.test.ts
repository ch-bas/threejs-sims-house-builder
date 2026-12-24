// @vitest-environment jsdom
// The clean-up against IndexedDB (#1269), on the test fixtures' small one.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createFakeIndexedDb, type FakeIndexedDb } from './__testfixtures__/fake-indexeddb';
import { BLOB_SWEEP_KEY, SWEEP_GRACE_MS, indexedDbSweepableStore, indexedDbText, readFreedBlobs, sweepBlobs } from './blob-sweep';
import { STORAGE_KEY } from './constants';
import { MODEL_RECORDS, createIndexedDbModelBackend } from './model-store';
import { PLAN_IMAGE_RECORDS, createIndexedDbPlanImageBackend } from './plan-image-store';
import { RECOVERY_PAYLOADS } from './replace-recovery';

const ref = (digit: string): string => `sha256-${digit.repeat(64)}`;
const A = ref('a');
const B = ref('b');
const C = ref('c');
const START = 1_800_000_000_000;
const IMAGE = `data:image/png;base64,${'Z'.repeat(100)}`;

const marks = (): Record<string, number> => (JSON.parse(localStorage.getItem(BLOB_SWEEP_KEY) ?? '{}') as { unnamed?: Record<string, number> }).unnamed ?? {};
const mark = (...refs: string[]): void =>
  localStorage.setItem(BLOB_SWEEP_KEY, JSON.stringify({ sweptAt: 0, unnamed: Object.fromEntries(refs.map((each) => [each, START - SWEEP_GRACE_MS])), freed: { count: 0, bytes: 0 } }));

let idb: FakeIndexedDb;
beforeEach(() => {
  localStorage.clear();
  idb = createFakeIndexedDb();
});
afterEach(() => localStorage.clear());

describe('the clean-up on IndexedDB (#1269)', () => {
  it('lists a store’s refs, and never creates a database that isn’t there', async () => {
    const images = indexedDbSweepableStore(idb.factory, PLAN_IMAGE_RECORDS);
    expect(await images.refs()).toEqual([]);
    expect(await images.remove([A], () => true)).toEqual({ count: 0, bytes: 0 });
    expect(await indexedDbText(idb.factory, RECOVERY_PAYLOADS)).toBe('');
    expect(idb.names()).toEqual([]);
    idb.seed(PLAN_IMAGE_RECORDS.database, PLAN_IMAGE_RECORDS.objectStore, [{ ref: A, image: IMAGE }, { ref: B, image: IMAGE }]);
    expect(await images.refs()).toEqual([A, B]);
    expect(idb.transactions).toEqual(['readonly']);
    expect(idb.openConnections()).toBe(0);
  });

  it('deletes only what it is still allowed to, asked inside one readwrite transaction, and adds up the sizes', async () => {
    idb.seed(PLAN_IMAGE_RECORDS.database, PLAN_IMAGE_RECORDS.objectStore, [{ ref: A, image: IMAGE }, { ref: B, image: IMAGE }]);
    idb.seed(MODEL_RECORDS.database, MODEL_RECORDS.objectStore, [{ ref: C, bytes: new ArrayBuffer(2000) }]);
    const images = indexedDbSweepableStore(idb.factory, PLAN_IMAGE_RECORDS);
    const asked: string[] = [];
    const freed = await images.remove([A, B, C], (each) => {
      asked.push(each);
      // The record is still there when the question is put.
      expect(idb.keys(PLAN_IMAGE_RECORDS.database, PLAN_IMAGE_RECORDS.objectStore)).toContain(each);
      return each === A;
    });
    expect(freed).toEqual({ count: 1, bytes: IMAGE.length });
    // C is not in this store: never asked about, never counted.
    expect(asked).toEqual([A, B]);
    expect(idb.keys(PLAN_IMAGE_RECORDS.database, PLAN_IMAGE_RECORDS.objectStore)).toEqual([B]);
    expect(idb.transactions).toEqual(['readwrite']);
    const models = indexedDbSweepableStore(idb.factory, MODEL_RECORDS);
    expect(await models.remove([C], () => true)).toEqual({ count: 1, bytes: 2000 });
    expect(idb.keys(MODEL_RECORDS.database, MODEL_RECORDS.objectStore)).toEqual([]);
    expect(idb.openConnections()).toBe(0);
  });

  it('reads a safety copy’s refs as text, and rejects on a database it can’t read', async () => {
    idb.seed(RECOVERY_PAYLOADS.database, RECOVERY_PAYLOADS.objectStore, [{ id: 'one', entries: [[STORAGE_KEY, JSON.stringify({ floorPlanImageRef: A })]] }], 'id');
    expect(await indexedDbText(idb.factory, RECOVERY_PAYLOADS)).toContain(A);
    await expect(indexedDbText(idb.factory, { database: RECOVERY_PAYLOADS.database, objectStore: 'gone' })).rejects.toThrow('gone');
    await expect(indexedDbSweepableStore(idb.factory, { database: RECOVERY_PAYLOADS.database, objectStore: 'gone' }).refs()).rejects.toThrow('gone');
    expect(idb.openConnections()).toBe(0);
  });

  it('sweeps the real stores: only the record nothing names goes, after its grace period', async () => {
    idb.seed(PLAN_IMAGE_RECORDS.database, PLAN_IMAGE_RECORDS.objectStore, [{ ref: A, image: IMAGE }, { ref: B, image: IMAGE }]);
    idb.seed(MODEL_RECORDS.database, MODEL_RECORDS.objectStore, [{ ref: C, bytes: new ArrayBuffer(8) }]);
    idb.seed(RECOVERY_PAYLOADS.database, RECOVERY_PAYLOADS.objectStore, [{ id: 'one', entries: [[STORAGE_KEY, JSON.stringify({ floorPlanImageRef: B })]] }], 'id');
    mark(A, B);
    const freed = await sweepBlobs({
      storage: localStorage,
      stores: [PLAN_IMAGE_RECORDS, MODEL_RECORDS].map((where) => indexedDbSweepableStore(idb.factory, where)),
      otherText: () => indexedDbText(idb.factory, RECOVERY_PAYLOADS),
      heldText: () => '',
      onlyTab: () => Promise.resolve(true),
      now: START,
    });
    // A was due; the safety copy names B; C is marked from now.
    expect(freed).toEqual({ count: 1, bytes: IMAGE.length });
    expect(idb.keys(PLAN_IMAGE_RECORDS.database, PLAN_IMAGE_RECORDS.objectStore)).toEqual([B]);
    expect(idb.keys(MODEL_RECORDS.database, MODEL_RECORDS.objectStore)).toEqual([C]);
    expect(marks()[C]).toBe(START);
    expect(marks()[B]).toBeUndefined();
    expect(readFreedBlobs()).toEqual({ count: 1, bytes: IMAGE.length });
  });
});

describe('reading a record takes its mark off (#1269)', () => {
  it('an image read from the store starts its grace period again, found or not', async () => {
    idb.seed(PLAN_IMAGE_RECORDS.database, PLAN_IMAGE_RECORDS.objectStore, [{ ref: A, image: IMAGE }]);
    const backend = await createIndexedDbPlanImageBackend(idb.factory);
    mark(A, B, C);
    expect(await backend.get(A)).toBe(IMAGE);
    expect(Object.keys(marks())).toEqual([B, C]);
    expect(await backend.get(B)).toBeNull();
    expect(Object.keys(marks())).toEqual([C]);
  });

  it('a model read from the store starts its grace period again, found or not', async () => {
    idb.seed(MODEL_RECORDS.database, MODEL_RECORDS.objectStore, [{ ref: A, bytes: new ArrayBuffer(8) }]);
    const backend = await createIndexedDbModelBackend(idb.factory);
    mark(A, B, C);
    expect((await backend.get(A))?.byteLength).toBe(8);
    expect(Object.keys(marks())).toEqual([B, C]);
    expect(await backend.get(B)).toBeNull();
    expect(Object.keys(marks())).toEqual([C]);
  });

  it('a record read between the sweep’s reading and its deleting stays', async () => {
    idb.seed(PLAN_IMAGE_RECORDS.database, PLAN_IMAGE_RECORDS.objectStore, [{ ref: A, image: IMAGE }, { ref: B, image: IMAGE }]);
    const backend = await createIndexedDbPlanImageBackend(idb.factory);
    mark(A, B);
    const freed = await sweepBlobs({
      storage: localStorage,
      stores: [indexedDbSweepableStore(idb.factory, PLAN_IMAGE_RECORDS)],
      otherText: () => Promise.resolve(''),
      heldText: () => '',
      // The last thing awaited before the marks are written: the read lands after them.
      onlyTab: () => {
        setTimeout(() => void backend.get(A), 0);
        return Promise.resolve(true);
      },
      now: START,
    });
    expect(freed.count).toBe(1);
    expect(idb.keys(PLAN_IMAGE_RECORDS.database, PLAN_IMAGE_RECORDS.objectStore)).toEqual([A]);
  });
});
