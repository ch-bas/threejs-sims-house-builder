import { parseRecoveryRecord, type ReplaceRecoveryRecord } from './backup-replace';

/**
 * Where a Replace restore keeps its recovery copy (#707): IndexedDB, not
 * localStorage. The copy holds everything the restore overwrites or deletes,
 * so in localStorage it would take the very room the restore's writes need.
 * A copy is written with strict durability and read back before the restore
 * may start; without a working store there is no Replace.
 */

export const REPLACE_RECOVERY_DB_NAME = 'standalone-room-organizer-replace-recovery';
const DB_VERSION = 1;
const RECORDS = 'records';

/** Copies kept: the newest is the one Storage & backup offers to put back. */
export const MAX_REPLACE_RECOVERY_RECORDS = 3;

export interface RecoveryVault {
  /** Resolves true only when the record was stored and reads back the same. */
  put(record: ReplaceRecoveryRecord): Promise<boolean>;
  /** The newest record, or null. */
  latest(): Promise<ReplaceRecoveryRecord | null>;
  remove(id: string): Promise<void>;
  /** Removes all but the newest `keep` records. */
  prune(keep: number): Promise<void>;
}

function sameRecord(a: ReplaceRecoveryRecord, b: ReplaceRecoveryRecord | null): boolean {
  return b !== null && JSON.stringify(a) === JSON.stringify(b);
}

/** A vault in memory: tests, and nothing else. */
export function createMemoryRecoveryVault(records: Map<string, ReplaceRecoveryRecord> = new Map()): RecoveryVault {
  const sorted = (): ReplaceRecoveryRecord[] => [...records.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    put(record) {
      records.set(record.id, structuredClone(record));
      return Promise.resolve(sameRecord(record, records.get(record.id) ?? null));
    },
    latest() {
      return Promise.resolve(sorted().at(-1) ?? null);
    },
    remove(id) {
      records.delete(id);
      return Promise.resolve();
    },
    prune(keep) {
      for (const record of sorted().slice(0, Math.max(0, records.size - keep))) records.delete(record.id);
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
      if (!request.result.objectStoreNames.contains(RECORDS)) request.result.createObjectStore(RECORDS, { keyPath: 'id' });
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
  const keys = (store: IDBObjectStore): Promise<string[]> =>
    requestResult(store.getAllKeys()).then((all) => all.filter((key): key is string => typeof key === 'string').sort());
  const read = async (id: string): Promise<ReplaceRecoveryRecord | null> =>
    run('readonly', async (store) => parseRecoveryRecord(await requestResult(store.get(id))));
  return {
    async put(record) {
      try {
        await run('readwrite', async (store) => {
          await requestResult(store.put(record));
        });
        // Read back in a transaction of its own: what a later load would see.
        return sameRecord(record, await read(record.id));
      } catch {
        return false;
      }
    },
    async latest() {
      try {
        const all = await run('readonly', keys);
        const id = all.at(-1);
        return id === undefined ? null : await read(id);
      } catch {
        return null;
      }
    },
    async remove(id) {
      try {
        await run('readwrite', async (store) => {
          await requestResult(store.delete(id));
        });
      } catch {
        // Left in place: an extra copy costs room in IndexedDB, nothing here.
      }
    },
    async prune(keep) {
      try {
        await run('readwrite', async (store) => {
          const all = await keys(store);
          await Promise.all(all.slice(0, Math.max(0, all.length - keep)).map((id) => requestResult(store.delete(id))));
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
