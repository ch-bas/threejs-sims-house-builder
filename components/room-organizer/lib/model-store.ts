/**
 * Where the player's imported 3D models are kept (#1179): the GLB's bytes in
 * IndexedDB under the SHA-256 of the bytes (`sha256-<hex>`, the ref a piece
 * and a placed item name), plus a copy for this session. Like the image
 * store (`lib/plan-image-store.ts`): writes are strict and read back before
 * the model counts as stored; a record that doesn't hash to its key is
 * treated as missing; nothing is deleted here (library copies, restore
 * points and other tabs may still name a model): `lib/blob-sweep.ts` removes
 * what nothing has named for a while. Where IndexedDB can't be used the
 * model lives for this session only and the import says so.
 *
 * A tour reads and writes nothing here: it touches none of the visitor's
 * storage until Keep a copy, so a shared house's models show as boxes.
 *
 * No React and no Three.js.
 */

import { spareBlob, type BlobDatabase } from './blob-sweep';
import { isModelRef } from './model-ref';
import { within } from './plan-image-ref';
import { isTourSession } from './tour-session';

export const MODEL_DB_NAME = 'standalone-room-organizer-models';
const DB_VERSION = 1;
const MODELS = 'models';
export const MODEL_RECORDS: BlobDatabase = { database: MODEL_DB_NAME, objectStore: MODELS };
/** How long a read or a store waits for IndexedDB. */
export const MODEL_WAIT_MS = 5000;
/** Bytes this session keeps in memory, oldest out first. */
const SESSION_MAX_BYTES = 96 * 1024 * 1024;

/** Where models are kept; IndexedDB in the page, a map in the tests. */
export interface ModelBackend {
  put(ref: string, bytes: ArrayBuffer): Promise<void>;
  get(ref: string): Promise<ArrayBuffer | null>;
}

interface ModelRecord {
  ref: string;
  bytes: ArrayBuffer;
  storedAt: number;
}

/** This session's models, by ref. */
const session = new Map<string, ArrayBuffer>();

function remember(ref: string, bytes: ArrayBuffer): void {
  session.delete(ref);
  session.set(ref, bytes);
  let total = 0;
  for (const kept of session.values()) total += kept.byteLength;
  for (const [key, kept] of session) {
    if (total <= SESSION_MAX_BYTES || key === ref) break;
    session.delete(key);
    total -= kept.byteLength;
  }
}

/** `sha256-<hex>` of `bytes`, or null where the browser can't hash. */
export async function hashModel(bytes: ArrayBuffer): Promise<string | null> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return null;
    const digest = new Uint8Array(await subtle.digest('SHA-256', bytes));
    let hex = '';
    for (const byte of digest) hex += byte.toString(16).padStart(2, '0');
    return `sha256-${hex}`;
  } catch {
    return null;
  }
}

function sameBytes(a: ArrayBuffer | null, b: ArrayBuffer): boolean {
  if (!a || a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  for (let i = 0; i < x.length; i += 1) if (x[i] !== y[i]) return false;
  return true;
}

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(MODEL_DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(MODELS)) request.result.createObjectStore(MODELS, { keyPath: 'ref' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new DOMException('Blocked', 'VersionError'));
  });
}

function done(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new DOMException('Aborted', 'AbortError'));
  });
}

/** The store in IndexedDB through `factory`; rejects when it won't open. */
export async function createIndexedDbModelBackend(factory: IDBFactory): Promise<ModelBackend> {
  let connection: Promise<IDBDatabase> | null = null;
  const database = (): Promise<IDBDatabase> => {
    connection ??= openDatabase(factory).then(
      (db) => {
        db.onversionchange = () => {
          db.close();
          connection = null;
        };
        db.onclose = () => {
          connection = null;
        };
        return db;
      },
      (error: unknown) => {
        connection = null;
        throw error;
      }
    );
    return connection;
  };
  const begin = async (mode: IDBTransactionMode): Promise<IDBTransaction> => {
    const options: IDBTransactionOptions = mode === 'readwrite' ? { durability: 'strict' } : {};
    try {
      return (await database()).transaction(MODELS, mode, options);
    } catch {
      connection = null;
      return (await database()).transaction(MODELS, mode, options);
    }
  };
  await database();
  return {
    async put(ref, bytes) {
      const transaction = await begin('readwrite');
      const record: ModelRecord = { ref, bytes, storedAt: Date.now() };
      transaction.objectStore(MODELS).put(record);
      await done(transaction);
    },
    async get(ref) {
      spareBlob(ref);
      const transaction = await begin('readonly');
      const request = transaction.objectStore(MODELS).get(ref);
      const record = await new Promise<Partial<ModelRecord> | undefined>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result as Partial<ModelRecord> | undefined);
        request.onerror = () => reject(request.error);
      });
      return record && record.ref === ref && record.bytes instanceof ArrayBuffer ? record.bytes : null;
    },
  };
}

let backend: Promise<ModelBackend | null> | null = null;

/** Opens IndexedDB; injectable for tests. */
let openIndexedDb = (factory: IDBFactory): Promise<ModelBackend> => createIndexedDbModelBackend(factory);

/**
 * The store, opened once; an open that fails (a cold or busy IndexedDB, a
 * newer tab holding it) is tried again on the next read or write rather than
 * cached as "no store" for the session.
 */
function openBackend(): Promise<ModelBackend | null> {
  if (backend) return backend;
  let failed = false;
  const opening: Promise<ModelBackend | null> = (async () => {
    const factory = typeof indexedDB === 'undefined' ? null : indexedDB;
    if (!factory) return null;
    try {
      return await openIndexedDb(factory);
    } catch {
      failed = true;
      return null;
    }
  })();
  backend = opening;
  // Forgotten once it failed, so the next read or write opens again (unless a test put a store in meanwhile).
  void opening.then(() => {
    if (failed && backend === opening) backend = null;
  });
  return opening;
}

/** Tests: open IndexedDB through `open` from now on, with no store opened yet. */
export function setModelOpenerForTests(open: (factory: IDBFactory) => Promise<ModelBackend>): void {
  session.clear();
  backend = null;
  openIndexedDb = open;
}

/**
 * Keep `bytes`: its ref, and whether it reached IndexedDB (put, read back and
 * matched) or lives for this session only; null in a tour or where the
 * browser can't hash.
 */
export async function keepModel(bytes: ArrayBuffer): Promise<{ ref: string; stored: boolean } | null> {
  if (isTourSession()) return null;
  const ref = await hashModel(bytes);
  if (!ref) return null;
  remember(ref, bytes);
  const write = (async (): Promise<boolean> => {
    const store = await openBackend();
    if (!store) return false;
    try {
      if (sameBytes(await store.get(ref), bytes)) return true;
      await store.put(ref, bytes);
      return sameBytes(await store.get(ref), bytes);
    } catch {
      return false;
    }
  })();
  const stored = await within(write, MODEL_WAIT_MS, () => false);
  return { ref, stored };
}

/** The bytes `ref` names, from this session or the store; null in a tour, when missing, or when they don't hash to it. */
export async function readModel(ref: string): Promise<ArrayBuffer | null> {
  if (!isModelRef(ref) || isTourSession()) return null;
  const known = session.get(ref);
  if (known) return known;
  const bytes = await within(
    (async () => {
      const store = await openBackend();
      try {
        return store ? await store.get(ref) : null;
      } catch {
        return null;
      }
    })(),
    MODEL_WAIT_MS,
    () => null
  );
  if (!bytes || (await hashModel(bytes)) !== ref) return null;
  remember(ref, bytes);
  return bytes;
}

/** Tests: use `next` as the store (null: none), with a fresh session. */
export function setModelBackendForTests(next: ModelBackend | null): void {
  session.clear();
  backend = Promise.resolve(next);
}

/** A store in a map, for tests. */
export function createMemoryModelBackend(records: Map<string, ArrayBuffer> = new Map()): ModelBackend {
  return {
    put(ref, bytes) {
      records.set(ref, bytes);
      return Promise.resolve();
    },
    get(ref) {
      return Promise.resolve(records.get(ref) ?? null);
    },
  };
}
