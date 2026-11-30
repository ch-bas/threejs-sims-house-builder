import { parseRecoveryRecord, type ReplaceRecoveryRecord } from './backup-replace';

/**
 * Where a Replace restore keeps its safety copy (#707): IndexedDB, not
 * localStorage. The copy holds everything the restore overwrites or deletes,
 * so in localStorage it would take the very room the restore's writes need.
 * A copy is written with strict durability and read back before the restore
 * may start; without a working store there is no Replace.
 *
 * Copies are ordered by when they were stored (an insertion sequence), never
 * by the clock: a clock set back must not make the newest copy look oldest.
 * A copy is offered only once it is marked committed, which happens after
 * its restore changed storage; one whose restore never ran is cleared away.
 */

export const REPLACE_RECOVERY_DB_NAME = 'standalone-room-organizer-replace-recovery';
/** 2: records keyed by an insertion sequence, with a committed mark. */
const DB_VERSION = 2;
const RECORDS = 'records';

/** Committed copies kept: the newest is the one Storage & backup offers to put back. */
export const MAX_REPLACE_RECOVERY_RECORDS = 3;

/** A record as stored: the copy, its place in insertion order, and whether its restore ran. */
export interface StoredRecord {
  seq: number;
  committed: boolean;
  record: ReplaceRecoveryRecord;
}

export interface RecoveryVault {
  /** Stores the record, not yet committed; resolves true only when it reads back the same. */
  put(record: ReplaceRecoveryRecord): Promise<boolean>;
  /** Marks the record's restore as having changed storage: from now on it is offered. */
  markCommitted(id: string): Promise<boolean>;
  /** The newest committed record, or null. */
  latest(): Promise<ReplaceRecoveryRecord | null>;
  remove(id: string): Promise<void>;
  /**
   * Removes every record not committed, except `protect` (one in progress),
   * and all but the newest `keep` committed ones. `protect` is never removed.
   */
  prune(keep: number, protect?: string): Promise<void>;
}

function sameRecord(a: ReplaceRecoveryRecord, b: ReplaceRecoveryRecord | null): boolean {
  return b !== null && JSON.stringify(a) === JSON.stringify(b);
}

/** Valid stored records, oldest first; anything else in the store is ignored. */
function ordered(values: readonly unknown[]): StoredRecord[] {
  const valid: StoredRecord[] = [];
  for (const value of values) {
    if (typeof value !== 'object' || value === null) continue;
    const v = value as Record<string, unknown>;
    if (typeof v.seq !== 'number' || !Number.isSafeInteger(v.seq) || typeof v.committed !== 'boolean') continue;
    const record = parseRecoveryRecord(v.record);
    if (record) valid.push({ seq: v.seq, committed: v.committed, record });
  }
  return valid.sort((a, b) => a.seq - b.seq);
}

/** Which stored records a prune removes. */
function toPrune(all: readonly StoredRecord[], keep: number, protect: string | undefined): StoredRecord[] {
  // The newest `keep` committed copies stay, oldest first out; `protect` always stays.
  const committed = all.filter((entry) => entry.committed);
  const excess = Math.max(0, committed.length - keep);
  const dropCommitted = committed.filter((entry) => entry.record.id !== protect).slice(0, excess);
  const stale = all.filter((entry) => !entry.committed && entry.record.id !== protect);
  return [...stale, ...dropCommitted];
}

/** A vault in memory: tests, and nothing else. */
export function createMemoryRecoveryVault(store: StoredRecord[] = []): RecoveryVault & { readonly stored: StoredRecord[] } {
  let next = 1;
  const find = (id: string): StoredRecord | undefined => store.find((entry) => entry.record.id === id);
  return {
    stored: store,
    put(record) {
      const existing = find(record.id);
      if (existing) store.splice(store.indexOf(existing), 1);
      store.push({ seq: next++, committed: false, record: structuredClone(record) });
      return Promise.resolve(sameRecord(record, find(record.id)?.record ?? null));
    },
    markCommitted(id) {
      const entry = find(id);
      if (entry) entry.committed = true;
      return Promise.resolve(entry !== undefined);
    },
    latest() {
      return Promise.resolve(ordered(store).filter((entry) => entry.committed).at(-1)?.record ?? null);
    },
    remove(id) {
      const entry = find(id);
      if (entry) store.splice(store.indexOf(entry), 1);
      return Promise.resolve();
    },
    prune(keep, protect) {
      for (const entry of toPrune(ordered(store), keep, protect)) {
        const at = store.findIndex((candidate) => candidate.record.id === entry.record.id);
        if (at >= 0) store.splice(at, 1);
      }
      return Promise.resolve();
    },
  };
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
      // Version 1 keyed copies by a clock-based id: dropped, never read.
      if (db.objectStoreNames.contains(RECORDS)) db.deleteObjectStore(RECORDS);
      db.createObjectStore(RECORDS, { keyPath: 'seq', autoIncrement: true });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new DOMException('Blocked', 'VersionError'));
  });
}

/** The vault in IndexedDB through `factory`; one connection per call. */
export function createIndexedDbRecoveryVault(factory: IDBFactory): RecoveryVault {
  const run = async <T>(mode: IDBTransactionMode, body: (store: IDBObjectStore) => Promise<T>): Promise<T> => {
    const db = await openDatabase(factory);
    try {
      const transaction = db.transaction(RECORDS, mode, mode === 'readwrite' ? { durability: 'strict' } : {});
      const done = transactionDone(transaction);
      const result = await body(transaction.objectStore(RECORDS));
      await done;
      return result;
    } finally {
      db.close();
    }
  };
  const all = (store: IDBObjectStore): Promise<StoredRecord[]> => requestResult(store.getAll()).then((values) => ordered(values as unknown[]));
  const byId = async (id: string): Promise<StoredRecord | null> =>
    run('readonly', async (store) => (await all(store)).find((entry) => entry.record.id === id) ?? null);
  return {
    async put(record) {
      try {
        await run('readwrite', async (store) => {
          // `seq` is left to the key generator: insertion order.
          await requestResult(store.add({ committed: false, record }));
        });
        // Read back in a transaction of its own: what a later load would see.
        return sameRecord(record, (await byId(record.id))?.record ?? null);
      } catch {
        return false;
      }
    },
    async markCommitted(id) {
      try {
        await run('readwrite', async (store) => {
          const entry = (await all(store)).find((candidate) => candidate.record.id === id);
          if (entry) await requestResult(store.put({ ...entry, committed: true }));
        });
        return (await byId(id))?.committed === true;
      } catch {
        return false;
      }
    },
    async latest() {
      try {
        return (await run('readonly', all)).filter((entry) => entry.committed).at(-1)?.record ?? null;
      } catch {
        return null;
      }
    },
    async remove(id) {
      try {
        await run('readwrite', async (store) => {
          const entry = (await all(store)).find((candidate) => candidate.record.id === id);
          if (entry) await requestResult(store.delete(entry.seq));
        });
      } catch {
        // Left in place: an extra copy costs room in IndexedDB, nothing here.
      }
    },
    async prune(keep, protect) {
      try {
        await run('readwrite', async (store) => {
          const raw = (await requestResult(store.getAll())) as unknown[];
          const valid = ordered(raw);
          const kept = new Set(valid.map((entry) => entry.seq));
          // Values that don't read as a record (damaged or crafted) go too.
          const invalid = raw
            .map((value) => (typeof value === 'object' && value !== null ? (value as { seq?: unknown }).seq : undefined))
            .filter((seq): seq is number => typeof seq === 'number' && !kept.has(seq));
          const drop = [...toPrune(valid, keep, protect).map((entry) => entry.seq), ...invalid];
          await Promise.all(drop.map((seq) => requestResult(store.delete(seq))));
        });
      } catch {
        // As above.
      }
    },
  };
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
