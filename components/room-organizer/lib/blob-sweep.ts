/**
 * The clean-up of the image and model stores (#1269): a mark and sweep over
 * the IndexedDB records of `lib/plan-image-store.ts` (floor plans, photos
 * and finishes) and `lib/model-store.ts`, which delete nothing themselves.
 *
 * The rules, all of them about never deleting a record something names:
 * - A record is in use when its ref stands anywhere in this browser's
 *   localStorage (every save, library copy, design option, restore point,
 *   kept version, recovered copy, pasteboard and piece, whatever the key),
 *   in a Replace restore's safety copy, or in this tab's memory: the house
 *   on screen, its undo and redo steps, the clipboard.
 * - One nothing names is only marked, with the time. It goes once it has
 *   stayed marked for `SWEEP_GRACE_MS`: an undo or an older build may still
 *   name it again. Looking a record up takes its mark off (`spareBlob`).
 * - Nothing is deleted while another tab is open: its house, its undo and
 *   what it knows to be stored can't be read from here.
 * - The mark, localStorage and this tab's memory are read again inside the
 *   transaction that deletes, so a record that comes into use meanwhile
 *   stays. Where the tab can't say what it holds, nothing is deleted.
 * - When anything can't be read, the sweep stops there.
 * - A run that was held back (another tab, or a tab that can't say what it
 *   holds) leaves its marks but is not counted as the day's run (#1325).
 *
 * No React and no Three.js.
 */

import { safeGetItem, safeSetItem } from './safe-storage';

/** The marks and what was freed. */
export const BLOB_SWEEP_KEY = 'standalone-room-organizer-blob-sweep';
/** How long a record stays after nothing names it any more. */
export const SWEEP_GRACE_MS = 30 * 24 * 60 * 60 * 1000;
/**
 * A sweep that was allowed to delete counts for a day. One that was held
 * back does not: the next page load tries again.
 */
export const SWEEP_EVERY_MS = 24 * 60 * 60 * 1000;
/** Held, shared, by every open tab. */
const TAB_LOCK = 'standalone-room-organizer-tab';

const REF_IN_TEXT = /sha256-[0-9a-f]{64}/g;

export interface FreedBlobs {
  count: number;
  bytes: number;
}

interface SweepRecord {
  /** When the last sweep ran. */
  sweptAt: number;
  /** Since when nothing has named each ref. */
  unnamed: Record<string, number>;
  /** Everything deleted in this browser so far. */
  freed: FreedBlobs;
}

/** One store's records, as the sweep needs them. */
export interface SweepableStore {
  refs(): Promise<string[]>;
  /** Deletes each of `refs` that `mayDelete` still allows, asked inside the transaction. */
  remove(refs: readonly string[], mayDelete: (ref: string) => boolean): Promise<FreedBlobs>;
}

export type SweepStorage = Pick<Storage, 'length' | 'key' | 'getItem' | 'setItem'>;

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

function parseRecord(raw: string | null): SweepRecord {
  let value: Partial<Record<keyof SweepRecord, unknown>> = {};
  try {
    value = (JSON.parse(raw ?? '{}') ?? {}) as typeof value;
  } catch {
    /* damaged: every grace period starts again */
  }
  const unnamed: Record<string, number> = {};
  for (const [ref, since] of Object.entries(value.unnamed ?? {})) if (count(since)) unnamed[ref] = since as number;
  const freed = (value.freed ?? {}) as Partial<FreedBlobs>;
  return { sweptAt: count(value.sweptAt), unnamed, freed: { count: count(freed.count), bytes: count(freed.bytes) } };
}

/** What the clean-up has freed in this browser so far, for the storage meter. */
export function readFreedBlobs(storage?: Storage): FreedBlobs {
  return parseRecord(safeGetItem(BLOB_SWEEP_KEY, storage)).freed;
}

/** `ref` is being looked up: its grace period starts again. */
export function spareBlob(ref: string): void {
  const raw = safeGetItem(BLOB_SWEEP_KEY);
  if (!raw?.includes(ref)) return;
  const record = parseRecord(raw);
  delete record.unnamed[ref];
  safeSetItem(BLOB_SWEEP_KEY, JSON.stringify(record));
}

/** Every ref in this browser's localStorage. Throws where it can't be read. */
function refsInStorage(storage: SweepStorage): Set<string> {
  const refs = new Set<string>();
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key === null || key === BLOB_SWEEP_KEY) continue;
    for (const ref of storage.getItem(key)?.match(REF_IN_TEXT) ?? []) refs.add(ref);
  }
  return refs;
}

export interface SweepInput {
  storage: SweepStorage;
  stores: readonly SweepableStore[];
  /** Text kept outside localStorage that may name records: the safety copies, the house on screen. */
  otherText(): Promise<string>;
  /**
   * What this tab's memory names, as text: the house on screen, its undo and
   * redo steps, the clipboard. Read with nothing awaited after it, and again
   * for each record inside the deleting transaction. Null when the tab can't
   * say what it holds: nothing is deleted then.
   */
  heldText(): string | null;
  /** Whether no other tab is open. */
  onlyTab(): Promise<boolean>;
  now: number;
}

/** One sweep; what it freed. Rejects, with nothing deleted from then on, when anything can't be read. */
export async function sweepBlobs({ storage, stores, otherText, heldText, onlyTab, now }: SweepInput): Promise<FreedBlobs> {
  const freed: FreedBlobs = { count: 0, bytes: 0 };
  const { sweptAt } = parseRecord(storage.getItem(BLOB_SWEEP_KEY));
  if (now >= sweptAt && now - sweptAt < SWEEP_EVERY_MS) return freed;

  const stored = await Promise.all(stores.map((store) => store.refs()));
  const elsewhere = new Set((await otherText()).match(REF_IN_TEXT) ?? []);
  const alone = await onlyTab();

  // From here to the write nothing waits: a mark taken off meanwhile stays off.
  const named = refsInStorage(storage);
  const held = heldText();
  for (const ref of held?.match(REF_IN_TEXT) ?? []) elsewhere.add(ref);
  const before = parseRecord(storage.getItem(BLOB_SWEEP_KEY));
  const unnamed: Record<string, number> = {};
  for (const ref of stored.flat()) {
    // A mark from the future (the clock was wrong) starts again.
    if (!named.has(ref) && !elsewhere.has(ref)) unnamed[ref] = Math.min(before.unnamed[ref] ?? now, now);
  }
  // A held-back run still leaves the marks, but does not use up the day's run.
  const allowed = alone && held !== null;
  storage.setItem(BLOB_SWEEP_KEY, JSON.stringify({ ...before, sweptAt: allowed ? now : before.sweptAt, unnamed } satisfies SweepRecord));
  if (!allowed) return freed;

  const mayDelete = (ref: string): boolean => {
    const since = parseRecord(storage.getItem(BLOB_SWEEP_KEY)).unnamed[ref];
    if (since === undefined || now - since < SWEEP_GRACE_MS || refsInStorage(storage).has(ref)) return false;
    const heldNow = heldText();
    return heldNow !== null && !heldNow.includes(ref);
  };
  for (const [index, store] of stores.entries()) {
    const due = stored[index]!.filter((ref) => ref in unnamed && now - unnamed[ref]! >= SWEEP_GRACE_MS);
    if (due.length === 0) continue;
    const removed = await store.remove(due, mayDelete);
    freed.count += removed.count;
    freed.bytes += removed.bytes;
    const after = parseRecord(storage.getItem(BLOB_SWEEP_KEY));
    after.freed = { count: after.freed.count + removed.count, bytes: after.freed.bytes + removed.bytes };
    storage.setItem(BLOB_SWEEP_KEY, JSON.stringify(after));
  }
  return freed;
}

// ── the page's stores ──────────────────────────────────────────────────

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** The database as it is, or null when there is none: it is never created or upgraded here. */
function openExisting(factory: IDBFactory, name: string): Promise<IDBDatabase | null> {
  return new Promise((resolve, reject) => {
    const request = factory.open(name);
    let missing = false;
    request.onupgradeneeded = () => {
      missing = true;
      request.transaction?.abort();
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => (missing ? resolve(null) : reject(request.error));
  });
}

/** `body` over one object store in the database `name`; `none` when there is no such database. */
async function withStore<T>(
  factory: IDBFactory,
  { database, objectStore }: BlobDatabase,
  mode: IDBTransactionMode,
  none: T,
  body: (store: IDBObjectStore) => Promise<T>
): Promise<T> {
  const db = await openExisting(factory, database);
  if (!db) return none;
  try {
    const transaction = db.transaction(objectStore, mode);
    const done = new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new DOMException('Aborted', 'AbortError'));
    });
    const [result] = await Promise.all([body(transaction.objectStore(objectStore)), done]);
    return result;
  } finally {
    db.close();
  }
}

/** Where a kind of record is kept. */
export interface BlobDatabase {
  database: string;
  objectStore: string;
}

/** The image or model records (`{ ref, image }`, `{ ref, bytes }`) at `where`. */
export function indexedDbSweepableStore(factory: IDBFactory, where: BlobDatabase): SweepableStore {
  return {
    refs: () => withStore<string[]>(factory, where, 'readonly', [], async (store) => (await requestResult(store.getAllKeys())).map(String)),
    remove: (refs, mayDelete) =>
      withStore(factory, where, 'readwrite', { count: 0, bytes: 0 }, async (store) => {
        const freed: FreedBlobs = { count: 0, bytes: 0 };
        for (const ref of refs) {
          const record = (await requestResult(store.get(ref))) as { image?: unknown; bytes?: unknown } | undefined;
          if (!record || !mayDelete(ref)) continue;
          await requestResult(store.delete(ref));
          freed.count += 1;
          if (typeof record.image === 'string') freed.bytes += record.image.length;
          else if (record.bytes instanceof ArrayBuffer) freed.bytes += record.bytes.byteLength;
        }
        return freed;
      }),
  };
}

/** Every value at `where` as one text, to look for refs in. */
export function indexedDbText(factory: IDBFactory, where: BlobDatabase): Promise<string> {
  return withStore(factory, where, 'readonly', '', async (store) => JSON.stringify(await requestResult(store.getAll())));
}

/** Whether this page holds its tab lock: a second one would read as a second tab. */
let tabLockHeld = false;

/** Say that this tab is open, for as long as it is. Once per page, however often it is called. */
export function holdTabLock(locks: LockManager | undefined): void {
  if (!locks || tabLockHeld) return;
  tabLockHeld = true;
  // Held until the page goes; a request that fails may be made again.
  const lost = (): void => {
    tabLockHeld = false;
  };
  void locks.request(TAB_LOCK, { mode: 'shared' }, () => new Promise<never>(() => undefined)).then(lost, lost);
}

/** Tests: a new page. */
export function resetTabLockForTests(): void {
  tabLockHeld = false;
}

/** Whether this tab's is the only tab lock held; false where the browser can't say. */
export async function isOnlyTab(locks: LockManager | undefined): Promise<boolean> {
  const held = (await locks?.query())?.held ?? [];
  return held.filter((lock) => lock.name === TAB_LOCK).length === 1;
}
