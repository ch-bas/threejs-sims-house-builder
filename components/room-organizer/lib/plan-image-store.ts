/**
 * The floor-plan image store (#936): the traced plan, a data URL of up to a
 * few megabytes, kept in IndexedDB under the SHA-256 of its text instead of
 * inside every localStorage save. Saves hold `floorPlanImageRef` in its
 * place; the house on screen always holds the image itself, so nothing that
 * draws, exports or compares it changes.
 *
 * The rules, all of them about never losing the image:
 * - A save names a ref only for an image this tab has confirmed stored: put,
 *   read back and matched (`storedPlanImageRef`). Until then it keeps the
 *   inline data URL, as before.
 * - Where IndexedDB can't be used (some private windows, storage blocked,
 *   a newer page holding the database, no `crypto.subtle`) nothing is
 *   stored and every save stays inline: today's behaviour.
 * - A ref is only ever turned back into the image whose hash it is; a record
 *   that doesn't hash to its key is treated as missing.
 * - Each storey has its own image; a house names up to one per storey.
 * - Only the orphan sweep deletes (`sweepOrphanPlanImages`), and only an
 *   image nothing stored names, holds inline or has open: see its rules.
 *
 * No React and no Three.js. Loaded with `import()` through
 * `lib/plan-image-ref.ts`, which holds what a save needs at once.
 */

import {
  PLAN_IMAGE_DB_NAME,
  PLAN_IMAGE_WAIT_MS,
  compactPlanImage,
  confirmedPlanImageRefs,
  forgetPlanImageRefs,
  forgetPlanImagesForTests,
  isPlanImageRef,
  knownPlanImage,
  mapPlanHolders,
  notePlanImageProblem,
  pinnedPlanImages,
  planHolders,
  planImagePending,
  rememberPlanImage,
  setPlanStoragePersisted,
  storedPlanImageRef,
  within,
  type PlanImageFields,
  type PlanImageHouse,
  type PlanImageProblem,
} from './plan-image-ref';

// The light half, for the tests and anything that has this module loaded anyway.
export { PLAN_IMAGE_WAIT_MS, compactPlanImage, isPlanImageRef, planImagePending, storedPlanImageRef };
export { hasPlanImage, planImageProblem, subscribePlanImageStored, type PlanImageFields } from './plan-image-ref';

/** Where images are kept; IndexedDB in the page, a map in the tests. */
export interface PlanImageBackend {
  put(ref: string, image: string): Promise<void>;
  get(ref: string): Promise<string | null>;
  /** Every record's ref and when it was (last) written; for the orphan sweep. */
  list?(): Promise<{ ref: string; storedAt: number }[]>;
  /** Delete `ref`'s record; the orphan sweep only. */
  remove?(ref: string): Promise<void>;
}

/** Stores in flight, by image. */
const storing = new Map<string, Promise<string | null>>();

/** `sha256-<hex>` of the image's text, or null where the browser can't hash. */
export async function hashPlanImage(image: string): Promise<string | null> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return null;
    const digest = new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(image)));
    let hex = '';
    for (const byte of digest) hex += byte.toString(16).padStart(2, '0');
    return `sha256-${hex}`;
  } catch {
    return null;
  }
}

function isImageDataUrl(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('data:image/');
}

// ── the backend ────────────────────────────────────────────────────────

export { PLAN_IMAGE_DB_NAME };
const DB_VERSION = 1;
const IMAGES = 'images';

interface ImageRecord {
  ref: string;
  image: string;
  storedAt: number;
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
  });
}

function openDatabase(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(PLAN_IMAGE_DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(IMAGES)) request.result.createObjectStore(IMAGES, { keyPath: 'ref' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new DOMException('Blocked', 'VersionError'));
  });
}

/** The store in IndexedDB through `factory`; rejects when it won't open. */
export async function createIndexedDbPlanImageBackend(factory: IDBFactory): Promise<PlanImageBackend> {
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
  // A connection closed under us (another tab's upgrade) throws at
  // `transaction()`: open again, once.
  // Writes are 'strict': flushed to disk before they complete, so a ref is
  // never saved for an image a crash could still take back.
  const begin = async (mode: IDBTransactionMode): Promise<IDBTransaction> => {
    const options: IDBTransactionOptions = mode === 'readwrite' ? { durability: 'strict' } : {};
    try {
      return (await database()).transaction(IMAGES, mode, options);
    } catch {
      connection = null;
      return (await database()).transaction(IMAGES, mode, options);
    }
  };
  await database();
  return {
    async put(ref, image) {
      const transaction = await begin('readwrite');
      const record: ImageRecord = { ref, image, storedAt: Date.now() };
      transaction.objectStore(IMAGES).put(record);
      await transactionDone(transaction);
    },
    async get(ref) {
      const transaction = await begin('readonly');
      const record = (await requestResult(transaction.objectStore(IMAGES).get(ref))) as Partial<ImageRecord> | undefined;
      return record && record.ref === ref && typeof record.image === 'string' ? record.image : null;
    },
    async list() {
      const transaction = await begin('readonly');
      const records: { ref: string; storedAt: number }[] = [];
      await new Promise<void>((resolve, reject) => {
        const request = transaction.objectStore(IMAGES).openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) {
            resolve();
            return;
          }
          const record = cursor.value as Partial<ImageRecord> | undefined;
          // A record of an unknown shape counts as written now: never swept.
          const storedAt = typeof record?.storedAt === 'number' && Number.isFinite(record.storedAt) ? record.storedAt : Date.now();
          if (typeof cursor.key === 'string') records.push({ ref: cursor.key, storedAt });
          cursor.continue();
        };
        request.onerror = () => reject(request.error);
      });
      return records;
    },
    async remove(ref) {
      const transaction = await begin('readwrite');
      transaction.objectStore(IMAGES).delete(ref);
      await transactionDone(transaction);
    },
  };
}

function defaultFactory(): IDBFactory | null {
  try {
    return typeof indexedDB === 'undefined' ? null : indexedDB;
  } catch {
    return null;
  }
}

/** Opened once per session; null for the session when IndexedDB won't open. */
let backend: Promise<PlanImageBackend | null> | null = null;

function openBackend(): Promise<PlanImageBackend | null> {
  // A tab that uses the store listens for other tabs' sweeps.
  sweepChannel();
  backend ??= (async () => {
    const factory = defaultFactory();
    if (!factory) return null;
    try {
      return await createIndexedDbPlanImageBackend(factory);
    } catch {
      return null;
    }
  })();
  return backend;
}

// ── persistent storage ────────────────────────────────────────────────

/** Where the page's storage manager can be asked; injectable for tests. */
export interface PersistenceManager {
  persisted?(): Promise<boolean>;
  persist?(): Promise<boolean>;
}

let manager: PersistenceManager | null | undefined;

function storageManager(): PersistenceManager | null {
  if (manager !== undefined) return manager;
  try {
    return typeof navigator === 'undefined' ? null : (navigator.storage as PersistenceManager | undefined) ?? null;
  } catch {
    return null;
  }
}

/**
 * Read whether storage is persistent: only then may a save drop an image's
 * inline copy. Never asks: asking is the storage-care rule's, after a real
 * edit (`shouldAskToPersist`, hooks/use-storage-persist.ts).
 */
export async function checkPersistence(): Promise<void> {
  const storage = storageManager();
  try {
    setPlanStoragePersisted((await storage?.persisted?.()) === true);
  } catch {
    /* unknown: saves stay inline */
  }
}

// ── storing and loading ────────────────────────────────────────────────

/**
 * Keep `image` in the store; its ref once it is stored and read back
 * whole, or null when it can't be (the save then stays inline).
 */
export function storePlanImage(image: string): Promise<string | null> {
  if (!isImageDataUrl(image)) return Promise.resolve(null);
  const known = storedPlanImageRef(image);
  if (known) return Promise.resolve(known);
  const running = storing.get(image);
  if (running) return running;
  const run = (async (): Promise<string | null> => {
    const ref = await hashPlanImage(image);
    const store = ref && (await openBackend());
    if (!ref || !store) return null;
    try {
      // Stored already (every load of a house by ref, an image used twice):
      // no multi-megabyte rewrite, just the check that it is whole.
      if ((await store.get(ref)) !== image) {
        await store.put(ref, image);
        if ((await store.get(ref)) !== image) return null;
      }
    } catch {
      return null;
    }
    await checkPersistence();
    rememberPlanImage(image, ref, true);
    return ref;
  })().finally(() => storing.delete(image));
  storing.set(image, run);
  return run;
}

/** The image `ref` names, or why it can't be had (noted by ref for the notice). */
export async function readPlanImage(ref: string): Promise<{ image: string } | { problem: PlanImageProblem }> {
  const outcome = await readOnce(ref);
  notePlanImageProblem(ref, 'problem' in outcome ? outcome.problem : null);
  return outcome;
}

async function readOnce(ref: string): Promise<{ image: string } | { problem: PlanImageProblem }> {
  if (!isPlanImageRef(ref)) return { problem: 'gone' };
  const known = knownPlanImage(ref);
  if (known) return { image: known };
  const store = await openBackend();
  if (!store) return { problem: 'unavailable' };
  let image: string | null;
  try {
    image = await store.get(ref);
  } catch {
    return { problem: 'unavailable' };
  }
  if (!isImageDataUrl(image) || (await hashPlanImage(image)) !== ref) return { problem: 'gone' };
  await checkPersistence();
  // Read back whole: a save may name it by ref from now on.
  rememberPlanImage(image, ref);
  return { image };
}

/** The image `ref` names, or null when it isn't stored here (or no longer hashes to it). */
export async function loadPlanImage(ref: string): Promise<string | null> {
  const outcome = await readPlanImage(ref);
  return 'image' in outcome ? outcome.image : null;
}

/**
 * The house with every storey's image in hand: each ref is swapped for the
 * image it names. Unchanged (the same object) when there's nothing to
 * fetch; a storey whose image can't be had within `waitMs` keeps its ref, so
 * a save still names the image.
 */
export async function resolvePlanImage<T extends PlanImageHouse>(layout: T, waitMs: number = PLAN_IMAGE_WAIT_MS): Promise<T> {
  const pending = planHolders(layout).filter(planImagePending);
  if (pending.length === 0) return layout;
  const resolved = new Map<object, object>();
  await Promise.all(pending.map(async (fields) => resolved.set(fields, await resolveFields(fields, waitMs))));
  // Each storey's fields swapped for their resolved copy, of the same shape.
  return mapPlanHolders(layout, <F extends object>(fields: F): F => (resolved.get(fields) as F | undefined) ?? fields);
}

async function resolveFields<T extends PlanImageFields>(layout: T, waitMs: number): Promise<T> {
  const ref = layout.floorPlanImageRef;
  if (!planImagePending(layout) || !ref) return layout;
  const image = await within(loadPlanImage(ref), waitMs, () => {
    if (!knownPlanImage(ref)) notePlanImageProblem(ref, 'unavailable');
    return null;
  });
  if (!image) return layout;
  const resolved: T = { ...layout, floorPlanImage: image };
  delete resolved.floorPlanImageRef;
  return resolved;
}

/**
 * `value` (any JSON) with every ref it holds swapped for its image, for a
 * file that must stand alone: a backup, an export, a download of a stored
 * house. Copy on write; refs that can't be resolved stay.
 */
export async function inlinePlanImageRefs(value: unknown, waitMs: number = PLAN_IMAGE_WAIT_MS): Promise<unknown> {
  if (Array.isArray(value)) {
    const items = await Promise.all(value.map((item) => inlinePlanImageRefs(item, waitMs)));
    return items.every((item, index) => item === value[index]) ? value : items;
  }
  if (typeof value !== 'object' || value === null) return value;
  const record = value as Record<string, unknown>;
  let next: Record<string, unknown> | null = null;
  for (const [key, inner] of Object.entries(record)) {
    const resolved = await inlinePlanImageRefs(inner, waitMs);
    if (resolved !== inner) (next ??= { ...record })[key] = resolved;
  }
  const current = next ?? record;
  if (typeof current.floorPlanImage !== 'string' && isPlanImageRef(current.floorPlanImageRef)) {
    const resolved = await resolveFields(current as PlanImageFields, waitMs);
    if (resolved !== current) return resolved;
  }
  return current;
}

/** A stored house's raw JSON with its refs inlined; the raw text itself when it holds none or isn't JSON. */
export async function inlineRawPlanImages(raw: string, waitMs: number = PLAN_IMAGE_WAIT_MS): Promise<string> {
  if (!raw.includes('"floorPlanImageRef"')) return raw;
  try {
    const parsed: unknown = JSON.parse(raw);
    const inlined = await inlinePlanImageRefs(parsed, waitMs);
    return inlined === parsed ? raw : JSON.stringify(inlined);
  } catch {
    return raw;
  }
}

// ── the orphan sweep ───────────────────────────────────────────────────

/**
 * How long an image stays in the store after it was written before a sweep
 * may take it, named or not. An image nothing names any more was replaced
 * or removed; the wait covers tabs (an older build among them) that still
 * hold it in memory and could name it in their next save.
 */
export const PLAN_IMAGE_SWEEP_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

/** The storage a sweep reads to learn what is still named; injectable for tests. */
export interface PlanImageNameSource {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
}

const REF_IN_TEXT = /sha256-[0-9a-f]{64}/g;
/** An inline base64 image, in a save or escaped inside a recovered copy's raw text. */
const INLINE_IMAGE_IN_TEXT = /data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi;

function defaultNameSources(): PlanImageNameSource[] | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const sources: PlanImageNameSource[] = [localStorage];
    if (typeof sessionStorage !== 'undefined') sources.push(sessionStorage);
    return sources;
  } catch {
    return null;
  }
}

/**
 * Every ref `sources` name, in any key (saves, the library, restore points,
 * kept versions, recovered copies, received houses, anything else on the
 * origin), and the ref of every image they hold inline: a tab that confirmed
 * one could swap it for its ref on its next save. Null when any key can't be
 * read: then nothing may be swept.
 */
export async function namedPlanImageRefs(sources: readonly PlanImageNameSource[]): Promise<Set<string> | null> {
  const named = new Set<string>();
  const inline = new Set<string>();
  try {
    for (const source of sources) {
      for (let index = 0; index < source.length; index++) {
        const key = source.key(index);
        if (key === null) return null;
        const value = source.getItem(key);
        if (value === null) continue;
        for (const match of value.matchAll(REF_IN_TEXT)) named.add(match[0]);
        for (const match of value.matchAll(INLINE_IMAGE_IN_TEXT)) inline.add(match[0]);
      }
    }
  } catch {
    return null;
  }
  for (const image of inline) {
    const ref = await hashPlanImage(image);
    if (!ref) return null;
    named.add(ref);
  }
  return named;
}

/** What this tab holds open: confirmed, on screen or being stored. Never swept. */
async function openHere(): Promise<Set<string> | null> {
  const open = new Set(confirmedPlanImageRefs());
  for (const image of [...pinnedPlanImages(), ...storing.keys()]) {
    const ref = await hashPlanImage(image);
    if (!ref) return null;
    open.add(ref);
  }
  return open;
}

const SWEEP_CHANNEL = 'standalone-room-organizer-plan-images';
let channel: BroadcastChannel | null | undefined;

interface ForgottenMessage {
  type: 'forgotten';
  refs: string[];
}

function isForgottenMessage(value: unknown): value is ForgottenMessage {
  if (typeof value !== 'object' || value === null) return false;
  const message = value as Record<string, unknown>;
  return message.type === 'forgotten' && Array.isArray(message.refs) && message.refs.every(isPlanImageRef);
}

/**
 * Another tab swept `refs`: forget them, so no save here names them, and
 * store again any this tab has on screen (its save may already name it).
 */
export function receiveForgottenPlanImages(refs: readonly string[]): void {
  const images = forgetPlanImageRefs(refs);
  const shown = new Set(pinnedPlanImages());
  for (const image of images) if (shown.has(image)) void storePlanImage(image);
}

/** The tabs' channel, opened once the store is used; null where there is none. */
function sweepChannel(): BroadcastChannel | null {
  if (channel !== undefined) return channel;
  channel = null;
  try {
    if (typeof BroadcastChannel === 'undefined') return null;
    channel = new BroadcastChannel(SWEEP_CHANNEL);
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (isForgottenMessage(event.data)) receiveForgottenPlanImages(event.data.refs);
    };
  } catch {
    channel = null;
  }
  return channel;
}

export interface SweepOptions {
  /** What a sweep reads to learn what is named; localStorage and sessionStorage by default. */
  sources?: readonly PlanImageNameSource[];
  now?: number;
  graceMs?: number;
}

/**
 * Delete the images nothing names (#936). An image goes only when ALL hold:
 * - it was written longer ago than the grace (`PLAN_IMAGE_SWEEP_GRACE_MS`);
 * - no key in localStorage or sessionStorage names its ref: not the save,
 *   the library, a restore point, a kept version, a recovered copy or a
 *   received house; nor holds it inline;
 * - this tab doesn't hold it (confirmed, on screen, being stored);
 * - all of that still holds when storage is read again, just before it goes.
 * Every key must be readable, or nothing goes. Tabs are told afterwards: each
 * forgets the refs and stores again what it has on screen. One sweep at a
 * time across tabs where Web Locks exist. Returns the refs deleted.
 */
export async function sweepOrphanPlanImages(options: SweepOptions = {}): Promise<string[]> {
  const run = (): Promise<string[]> => sweepOnce(options);
  try {
    const locks = typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { locks?: LockManager }).locks;
    if (locks && !options.sources) {
      return (await locks.request(`${SWEEP_CHANNEL}-sweep`, { ifAvailable: true }, (lock) => (lock ? run() : []))) ?? [];
    }
  } catch {
    return [];
  }
  return run();
}

async function sweepOnce(options: SweepOptions): Promise<string[]> {
  const sources = options.sources ?? defaultNameSources();
  if (!sources) return [];
  const store = await openBackend();
  if (!store?.list || !store.remove) return [];
  let records: { ref: string; storedAt: number }[];
  try {
    records = await store.list();
  } catch {
    return [];
  }
  const now = options.now ?? Date.now();
  const grace = options.graceMs ?? PLAN_IMAGE_SWEEP_GRACE_MS;
  // A record written in the future (a clock change) is never old enough.
  const old = records.filter((record) => now - record.storedAt >= grace).map((record) => record.ref);
  if (old.length === 0) return [];
  const stillNamed = async (): Promise<Set<string> | null> => {
    const named = await namedPlanImageRefs(sources);
    const open = named && (await openHere());
    if (!named || !open) return null;
    for (const ref of open) named.add(ref);
    return named;
  };
  const first = await stillNamed();
  if (!first) return [];
  const candidates = old.filter((ref) => !first.has(ref));
  if (candidates.length === 0) return [];
  // Read again: a save while the first read was hashed may name one now.
  const second = await stillNamed();
  if (!second) return [];
  const removed: string[] = [];
  for (const ref of candidates) {
    if (second.has(ref)) continue;
    try {
      await store.remove(ref);
    } catch {
      break;
    }
    removed.push(ref);
  }
  if (removed.length > 0) {
    forgetPlanImageRefs(removed);
    try {
      sweepChannel()?.postMessage({ type: 'forgotten', refs: removed } satisfies ForgottenMessage);
    } catch {
      /* no other tab to tell */
    }
  }
  return removed;
}

/** Tests: use `next` as the store (null: none), with a fresh session. */
export function setPlanImageBackendForTests(next: PlanImageBackend | null): void {
  resetPlanImageStoreForTests();
  backend = Promise.resolve(next);
}

/** Tests: forget the session. */
export function resetPlanImageStoreForTests(): void {
  forgetPlanImagesForTests();
  storing.clear();
  channel?.close();
  channel = undefined;
  backend = null;
  manager = undefined;
}

/** Tests: answer `persisted()`/`persist()` from `next` (null: no storage manager). */
export function setPersistenceManagerForTests(next: PersistenceManager | null): void {
  manager = next;
}

/** A store in a map, for tests. */
export function createMemoryPlanImageBackend(records: Map<string, string> = new Map()): PlanImageBackend {
  return {
    put(ref, image) {
      records.set(ref, image);
      return Promise.resolve();
    },
    get(ref) {
      return Promise.resolve(records.get(ref) ?? null);
    },
  };
}

/** A store in a map that remembers when each record was written, for the sweep's tests. */
export function createSweepableMemoryBackend(
  records: Map<string, { image: string; storedAt: number }> = new Map(),
  now: () => number = Date.now
): PlanImageBackend {
  return {
    put(ref, image) {
      records.set(ref, { image, storedAt: now() });
      return Promise.resolve();
    },
    get(ref) {
      return Promise.resolve(records.get(ref)?.image ?? null);
    },
    list() {
      return Promise.resolve([...records].map(([ref, record]) => ({ ref, storedAt: record.storedAt })));
    },
    remove(ref) {
      records.delete(ref);
      return Promise.resolve();
    },
  };
}
