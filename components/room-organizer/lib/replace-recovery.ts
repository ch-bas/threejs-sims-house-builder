import { metaOf, parseRecoveryMeta, parseRecoveryRecord, type RecoveryMeta, type ReplaceRecoveryRecord } from './backup-replace';
import type { BlobDatabase } from './blob-sweep';

/**
 * Where a Replace restore keeps its safety copy (#707): IndexedDB, not
 * localStorage. The copy holds everything the restore overwrites or deletes,
 * so in localStorage it would take the very room the restore's writes need.
 * A copy is written with strict durability and read back before the restore
 * may start; without a working store there is no Replace.
 *
 * Two stores: `meta`, small (what the copy is, a digest per key before and
 * after), keyed by IndexedDB's own generator — the only order there is,
 * never the clock nor anything in the value; and `payloads`, the values,
 * read only for a put-back. Whether a copy's restore ran is decided on read
 * (`copyRan` in lib/backup-replace.ts); the committed mark only saves the
 * look.
 */

export const REPLACE_RECOVERY_DB_NAME = 'standalone-room-organizer-replace-recovery';
/** 3: a small meta store in generator order, the values apart. */
const DB_VERSION = 3;
const META = 'meta';
const PAYLOADS = 'payloads';
/** The copies' values: whole houses, which name images and models (`lib/blob-sweep.ts`). */
export const RECOVERY_PAYLOADS: BlobDatabase = { database: REPLACE_RECOVERY_DB_NAME, objectStore: PAYLOADS };

/** Copies kept whose restore ran: the newest is the one Storage & backup offers to put back. */
export const MAX_REPLACE_RECOVERY_RECORDS = 3;

export interface RecoveryVault {
  /** Stores the copy, not yet marked committed; resolves true only when it reads back the same. */
  put(record: ReplaceRecoveryRecord): Promise<boolean>;
  /** Marks the copy's restore as run (a small write); true when the mark reads back. */
  markCommitted(id: string): Promise<boolean>;
  /** Every readable copy's description, oldest first. */
  list(): Promise<RecoveryMeta[]>;
  /** The copy's values, checked against its description; null when it doesn't hold together. */
  load(id: string): Promise<ReplaceRecoveryRecord | null>;
  /** Removes these copies, and anything stored that doesn't read as a copy. */
  remove(ids: readonly string[]): Promise<void>;
}

/** A vault in memory: tests, and nothing else. */
export function createMemoryRecoveryVault(): RecoveryVault & {
  /** The stored metas and payloads, by generated key, for tests to inspect or damage. */
  readonly meta: Map<number, unknown>;
  readonly payloads: Map<string, unknown>;
} {
  const meta = new Map<number, unknown>();
  const payloads = new Map<string, unknown>();
  let next = 1;
  const metas = (): { key: number; meta: RecoveryMeta }[] =>
    [...meta.entries()]
      .sort(([a], [b]) => a - b)
      .flatMap(([key, value]) => {
        const parsed = parseRecoveryMeta(value);
        return parsed ? [{ key, meta: parsed }] : [];
      });
  const vault: RecoveryVault = {
    async put(record) {
      meta.set(next++, structuredClone(metaOf(record)));
      payloads.set(record.id, structuredClone(record.entries));
      const back = await vault.load(record.id);
      return back !== null && JSON.stringify(back.entries) === JSON.stringify(record.entries);
    },
    markCommitted(id) {
      const found = metas().find((entry) => entry.meta.id === id);
      if (!found) return Promise.resolve(false);
      meta.set(found.key, { ...found.meta, committed: true });
      return Promise.resolve(true);
    },
    list() {
      return Promise.resolve(metas().map((entry) => entry.meta));
    },
    load(id) {
      const found = metas().find((entry) => entry.meta.id === id);
      return Promise.resolve(found ? parseRecoveryRecord(found.meta, payloads.get(id)) : null);
    },
    remove(ids) {
      const drop = new Set(ids);
      for (const [key, value] of [...meta.entries()]) {
        const parsed = parseRecoveryMeta(value);
        if (!parsed || drop.has(parsed.id)) meta.delete(key);
      }
      const named = new Set(metas().map((entry) => entry.meta.id));
      for (const id of [...payloads.keys()]) if (!named.has(id)) payloads.delete(id);
      return Promise.resolve();
    },
  };
  return Object.assign(vault, { meta, payloads });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new DOMException('Aborted', 'AbortError'));
    transaction.onerror = () => reject(transaction.error ?? new DOMException('Error', 'UnknownError'));
  });
}

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(REPLACE_RECOVERY_DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      // Earlier versions were never released: their stores are dropped, never read.
      for (const name of Array.from(db.objectStoreNames)) db.deleteObjectStore(name);
      // Out-of-line keys from the generator: a value can't pick its own place.
      db.createObjectStore(META, { autoIncrement: true });
      db.createObjectStore(PAYLOADS);
    };
    let gaveUp = false;
    request.onsuccess = () => {
      // Opened after all, once whatever blocked it closed: nobody waits for it now.
      if (gaveUp) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      gaveUp = true;
      reject(new DOMException('Blocked', 'VersionError'));
    };
  });
}

/** Every stored meta value with its generated key, oldest first. */
async function readMetas(store: IDBObjectStore): Promise<{ raw: IDBValidKey | undefined; key: number | null; value: unknown }[]> {
  const [keys, values] = await Promise.all([requestResult(store.getAllKeys()), requestResult(store.getAll())]);
  return values.map((value: unknown, i) => {
    const raw = keys[i];
    // Only a key the generator could have made: a positive whole number.
    return { raw, key: typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0 ? raw : null, value };
  });
}

/** The vault in IndexedDB through `factory`; one connection per call. */
export function createIndexedDbRecoveryVault(factory: IDBFactory): RecoveryVault {
  const run = async <T>(stores: string[], mode: IDBTransactionMode, body: (t: IDBTransaction) => Promise<T>): Promise<T> => {
    const db = await openDatabase(factory);
    try {
      const transaction = db.transaction(stores, mode, mode === 'readwrite' ? { durability: 'strict' } : {});
      const done = transactionDone(transaction);
      const result = await body(transaction);
      await done;
      return result;
    } finally {
      db.close();
    }
  };
  const list = async (): Promise<{ key: number; meta: RecoveryMeta }[]> =>
    (await run([META], 'readonly', async (t) => readMetas(t.objectStore(META)))).flatMap(({ key, value }) => {
      const meta = key === null ? null : parseRecoveryMeta(value);
      return key !== null && meta ? [{ key, meta }] : [];
    });
  const vault: RecoveryVault = {
    async put(record) {
      try {
        await run([META, PAYLOADS], 'readwrite', async (t) => {
          await requestResult(t.objectStore(PAYLOADS).put(record.entries, record.id));
          await requestResult(t.objectStore(META).add(metaOf(record)));
        });
        // Read back in a transaction of its own: what a later load would see.
        const back = await vault.load(record.id);
        return back !== null && back.entries.length === record.entries.length;
      } catch {
        return false;
      }
    },
    async markCommitted(id) {
      try {
        const found = (await list()).find((entry) => entry.meta.id === id);
        if (!found) return false;
        await run([META], 'readwrite', async (t) => {
          await requestResult(t.objectStore(META).put({ ...found.meta, committed: true }, found.key));
        });
        return (await list()).find((entry) => entry.meta.id === id)?.meta.committed === true;
      } catch {
        return false;
      }
    },
    async list() {
      try {
        return (await list()).map((entry) => entry.meta);
      } catch {
        return [];
      }
    },
    async load(id) {
      try {
        const found = (await list()).find((entry) => entry.meta.id === id);
        if (!found) return null;
        // `parseRecoveryRecord` checks every value against the digest taken when the copy was made.
        const entries = await run([PAYLOADS], 'readonly', async (t) => requestResult(t.objectStore(PAYLOADS).get(id)) as Promise<unknown>);
        return parseRecoveryRecord(found.meta, entries);
      } catch {
        return null;
      }
    },
    async remove(ids) {
      try {
        const drop = new Set(ids);
        await run([META, PAYLOADS], 'readwrite', async (t) => {
          const metas = await readMetas(t.objectStore(META));
          const kept = new Set<string>();
          const deletes: Promise<unknown>[] = [];
          for (const { raw, key, value } of metas) {
            if (raw === undefined) continue;
            const meta = key === null ? null : parseRecoveryMeta(value);
            if (!meta || drop.has(meta.id)) deletes.push(requestResult(t.objectStore(META).delete(raw)));
            else kept.add(meta.id);
          }
          // Values whose copy is gone (or never read as one).
          for (const key of await requestResult(t.objectStore(PAYLOADS).getAllKeys())) {
            if (typeof key !== 'string' || !kept.has(key)) deletes.push(requestResult(t.objectStore(PAYLOADS).delete(key)));
          }
          await Promise.all(deletes);
        });
      } catch {
        // Left in place: an extra copy costs room in IndexedDB, nothing here.
      }
    },
  };
  return vault;
}

let override: RecoveryVault | null | undefined;

/** The vault this page uses, or null where IndexedDB isn't there. */
export function recoveryVault(): RecoveryVault | null {
  if (override !== undefined) return override;
  try {
    return typeof indexedDB === 'undefined' ? null : createIndexedDbRecoveryVault(indexedDB);
  } catch {
    return null;
  }
}

/** Tests: a vault to use instead (null: none), or undefined for the real one. */
export function setRecoveryVaultForTests(next: RecoveryVault | null | undefined): void {
  override = next;
}
