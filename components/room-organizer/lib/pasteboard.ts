import { STORAGE_KEY } from './constants';
import { parseStoredLayout } from './schema';
import { isShareHash } from './share';
import { setItemEvictingSnapshots } from './version-history';
import type { RoomLayout } from './types';
import type { VersionHistoryStore } from './version-history';

/**
 * Share-URL paste-board (#190): a local gallery of houses received through
 * share links, kept beside the named-layout library. Share links used to be
 * consume-once — opening one replaced the working house and there was
 * nowhere to keep what a friend sent. The gallery closes that loop with no
 * backend: links are pasted, decoded through the hardened share pipeline and
 * stored here until loaded or removed.
 *
 * Pure module — storage and clock are injectable so every code path is
 * unit-testable without a browser (pattern: version-history.ts).
 */

/** One localStorage key holds the whole collection, like the restore ring. */
export const PASTEBOARD_STORAGE_KEY = `${STORAGE_KEY}-pasteboard`;

export interface PasteboardEntry {
  /** Stable key for `removeReceivedLayout`. */
  id: string;
  /** The house's name at the time it was received. */
  name: string;
  receivedAt: number;
  /**
   * The received house, schema-validated on every read. Never carries
   * `floorPlanImage`: share links strip the tracing image before encoding
   * (it would blow the URL), and the store strips it again defensively so a
   * gallery of houses can't spend megabytes of the ~5MB quota on base64.
   */
  layout: RoomLayout;
}

export interface PasteboardOptions {
  /** Storage override for tests; defaults to `window.localStorage`. */
  storage?: VersionHistoryStore;
  /** Clock override for tests; defaults to `Date.now`. */
  now?: () => number;
}

export interface AddReceivedResult {
  entry: PasteboardEntry;
  /** True when the very same house was already on the board — nothing was written. */
  duplicate: boolean;
  /** Names of the oldest received houses dropped to stay within `MAX_RECEIVED_LAYOUTS` (#355). */
  dropped: string[];
}

function defaultStorage(): VersionHistoryStore | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    // Accessing localStorage itself can throw (blocked third-party storage).
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/**
 * The `#layout=…` hash inside pasted text — a whole URL, a bare hash, or
 * either wrapped in whitespace — or null when the text carries no share
 * payload at all. Decoding is the caller's job (`decodeShareUrl` is async);
 * this only tells "not a share link" apart from "a share link that won't
 * decode", so each gets its own message.
 */
export function shareHashFromText(text: string): string | null {
  const trimmed = text.trim();
  const hashIndex = trimmed.indexOf('#');
  if (hashIndex < 0) return null;
  const hash = trimmed.slice(hashIndex);
  return isShareHash(hash) ? hash : null;
}

/** Deterministic 6-char base36 digest — ids stay unique within one millisecond. */
function shortHash(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(36).padStart(6, '0').slice(0, 6);
}

/**
 * The board keeps at most this many readable houses; adding past it drops
 * the oldest. Uncapped, every paste evicted a restore point until the main
 * save itself failed (#355). Lower than `MAX_CUSTOM_SETS` because a house
 * is far bigger than a set.
 */
export const MAX_RECEIVED_LAYOUTS = 30;

interface StoredBoard {
  entries: PasteboardEntry[];
  /**
   * Stored values the current schema rejects, kept verbatim (#340). Every
   * rewrite carries them through, so a schema tightening hides an old house
   * instead of deleting it, and a later loosening or migration shows it again
   * on the next read. A blob that isn't an array is kept as one such value
   * (the raw string when it isn't even JSON).
   */
  unreadable: unknown[];
}

/** The id a stored value still names, readable or not. */
function storedId(value: unknown): string | null {
  return isRecord(value) && typeof value.id === 'string' && value.id ? value.id : null;
}

function parseEntry(candidate: unknown): PasteboardEntry | null {
  if (!isRecord(candidate)) return null;
  const { id, receivedAt } = candidate;
  if (typeof id !== 'string' || !id) return null;
  if (typeof receivedAt !== 'number' || !Number.isFinite(receivedAt)) return null;
  const layout = parseStoredLayout(candidate.layout);
  if (!layout) return null;
  return {
    id,
    name: typeof candidate.name === 'string' && candidate.name ? candidate.name : layout.name,
    receivedAt,
    layout,
  };
}

/**
 * Read the stored collection, tolerating corrupt data: entries without an
 * id, a finite `receivedAt` or a layout that passes schema validation — and
 * second copies of an id — are set aside as unreadable instead of shown, so
 * a broken card never takes the whole gallery down.
 */
function readBoard(storage: VersionHistoryStore): StoredBoard {
  let raw: string | null;
  try {
    raw = storage.getItem(PASTEBOARD_STORAGE_KEY);
  } catch {
    return { entries: [], unreadable: [] };
  }
  if (!raw) return { entries: [], unreadable: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { entries: [], unreadable: [raw] };
  }
  if (parsed === null) return { entries: [], unreadable: [] };
  if (!Array.isArray(parsed)) return { entries: [], unreadable: [parsed] };
  const entries: PasteboardEntry[] = [];
  const unreadable: unknown[] = [];
  const seen = new Set<string>();
  for (const candidate of parsed as unknown[]) {
    const entry = parseEntry(candidate);
    if (!entry || seen.has(entry.id)) {
      unreadable.push(candidate);
      continue;
    }
    seen.add(entry.id);
    entries.push(entry);
  }
  return { entries, unreadable };
}

/**
 * The cards oldest-first, then the unreadable values — readable first, so a
 * hidden same-id copy never moves ahead of the card it shadows. The write is
 * quota-safe (restore points give way, #295); the key goes once nothing at
 * all is left.
 */
function writeBoard(storage: VersionHistoryStore, board: StoredBoard): void {
  if (board.entries.length === 0 && board.unreadable.length === 0 && storage.removeItem) {
    storage.removeItem(PASTEBOARD_STORAGE_KEY);
    return;
  }
  setItemEvictingSnapshots(
    storage,
    PASTEBOARD_STORAGE_KEY,
    JSON.stringify([...board.entries, ...board.unreadable])
  );
}

/** Received houses, newest first. Never throws. */
export function listReceivedLayouts(opts: PasteboardOptions = {}): PasteboardEntry[] {
  const storage = opts.storage ?? defaultStorage();
  if (!storage) return [];
  return readBoard(storage).entries.sort((a, b) => b.receivedAt - a.receivedAt);
}

// The panel asks on every render; re-validating every house each time is
// wasted work while the stored blob hasn't changed.
let unreadableCountCache: { raw: string; count: number } | null = null;

/**
 * How many stored values the board can't show (#340). They stay in storage
 * through every add and remove. Never throws.
 */
export function countUnreadableReceivedLayouts(opts: PasteboardOptions = {}): number {
  const storage = opts.storage ?? defaultStorage();
  if (!storage) return 0;
  let raw: string | null;
  try {
    raw = storage.getItem(PASTEBOARD_STORAGE_KEY);
  } catch {
    return 0;
  }
  if (!raw) return 0;
  if (unreadableCountCache?.raw !== raw) {
    unreadableCountCache = { raw, count: readBoard(storage).unreadable.length };
  }
  return unreadableCountCache.count;
}

/**
 * Put a received house on the board. Returns null when localStorage refuses
 * the write even after the restore-point ring has been evicted, or when
 * storage is unavailable. The tracing image is stripped (see
 * `PasteboardEntry.layout`). Pasting the same link twice yields the existing
 * card (`duplicate: true`) instead of a second copy. Past
 * `MAX_RECEIVED_LAYOUTS` the oldest card is dropped (#355).
 */
export function addReceivedLayout(
  layout: RoomLayout,
  opts: PasteboardOptions = {}
): AddReceivedResult | null {
  const storage = opts.storage ?? defaultStorage();
  if (!storage) return null;
  const stored: RoomLayout = { ...layout };
  delete stored.floorPlanImage;
  delete stored.floorPlanImageRef; // #936: nor its ref
  const json = JSON.stringify(stored);

  const board = readBoard(storage);
  const existing = board.entries.find((entry) => JSON.stringify(entry.layout) === json);
  if (existing) return { entry: existing, duplicate: true, dropped: [] };

  const receivedAt = (opts.now ?? Date.now)();
  const entry: PasteboardEntry = {
    id: `${receivedAt.toString(36)}-${shortHash(json)}`,
    name: stored.name.trim() || 'Untitled',
    receivedAt,
    layout: stored,
  };
  const oldestFirst = [...board.entries.sort((a, b) => a.receivedAt - b.receivedAt), entry];
  // At most one card per add: a board already past the cap (written before
  // it existed) shrinks one house at a time, never all at once (#355).
  const limit = Math.max(MAX_RECEIVED_LAYOUTS, board.entries.length);
  const excess = Math.max(0, oldestFirst.length - limit);
  const dropped = oldestFirst.slice(0, excess);
  const entries = oldestFirst.slice(excess);
  try {
    writeBoard(storage, { entries, unreadable: board.unreadable });
  } catch {
    return null;
  }
  return { entry, duplicate: false, dropped: dropped.map((card) => card.name) };
}

/** Take a house off the board. False when it wasn't there or the write failed. */
export function removeReceivedLayout(id: string, opts: PasteboardOptions = {}): boolean {
  const storage = opts.storage ?? defaultStorage();
  if (!storage) return false;
  const board = readBoard(storage);
  const kept = board.entries.filter((entry) => entry.id !== id);
  if (kept.length === board.entries.length) return false;
  // A same-id copy is the house the user just removed, not a different one.
  const unreadable = board.unreadable.filter((value) => storedId(value) !== id);
  try {
    writeBoard(storage, { entries: kept, unreadable });
  } catch {
    return false;
  }
  return true;
}

/** What `importReceivedLayouts` did. */
export interface ImportedReceived {
  added: number;
  /** Names of the houses left out for lack of room under `MAX_RECEIVED_LAYOUTS`. */
  skipped: string[];
}

/**
 * Add received houses from a backup file (#620), in one write. Every card on
 * the board stays: the backup's houses (newest first; one already on the
 * board counts as there) go only into free room under `MAX_RECEIVED_LAYOUTS`,
 * so a backup never pushes a local card out. Null when the write was
 * refused: the board is then as it was.
 */
export function importReceivedLayouts(
  houses: readonly { name: string; layout: RoomLayout; receivedAt: number }[],
  opts: PasteboardOptions = {}
): ImportedReceived | null {
  const storage = opts.storage ?? defaultStorage();
  if (!storage) return null;
  const board = readBoard(storage);
  const seen = new Set(board.entries.map((entry) => JSON.stringify(entry.layout)));
  const entries = [...board.entries];
  const skipped: string[] = [];
  let added = 0;
  for (const { name, layout, receivedAt } of [...houses].sort((a, b) => b.receivedAt - a.receivedAt)) {
    const stored: RoomLayout = { ...layout };
    delete stored.floorPlanImage;
    delete stored.floorPlanImageRef; // #936: nor its ref
    const json = JSON.stringify(stored);
    if (seen.has(json)) continue;
    if (entries.length >= MAX_RECEIVED_LAYOUTS) {
      skipped.push(name.trim() || 'Untitled');
      continue;
    }
    seen.add(json);
    entries.push({
      id: `${receivedAt.toString(36)}-${shortHash(json)}`,
      name: name.trim() || stored.name.trim() || 'Untitled',
      receivedAt,
      layout: stored,
    });
    added += 1;
  }
  if (added === 0) return { added, skipped };
  try {
    writeBoard(storage, { entries: entries.sort((a, b) => a.receivedAt - b.receivedAt), unreadable: board.unreadable });
  } catch {
    return null;
  }
  return { added, skipped };
}

/** What a Replace restore (#707) writes as the board, and what it leaves out. */
export interface ReplacementBoard {
  /** The stored text, or null when the board is left empty (the key goes). */
  text: string | null;
  /** Names of the houses past `MAX_RECEIVED_LAYOUTS`, oldest dropped. */
  skipped: string[];
}

/**
 * The board holding exactly `houses` (#707), in the form `importReceivedLayouts`
 * writes: the newest `MAX_RECEIVED_LAYOUTS`, one card per house, no image.
 * Pure: it writes nothing.
 */
export function replacementBoard(houses: readonly { name: string; layout: RoomLayout; receivedAt: number }[]): ReplacementBoard {
  const seen = new Set<string>();
  const entries: PasteboardEntry[] = [];
  const skipped: string[] = [];
  for (const { name, layout, receivedAt } of [...houses].sort((a, b) => b.receivedAt - a.receivedAt)) {
    const stored: RoomLayout = { ...layout };
    delete stored.floorPlanImage;
    delete stored.floorPlanImageRef;
    const json = JSON.stringify(stored);
    if (seen.has(json)) continue;
    if (entries.length >= MAX_RECEIVED_LAYOUTS) {
      skipped.push(name.trim() || 'Untitled');
      continue;
    }
    seen.add(json);
    entries.push({
      id: `${receivedAt.toString(36)}-${shortHash(json)}`,
      name: name.trim() || stored.name.trim() || 'Untitled',
      receivedAt,
      layout: stored,
    });
  }
  if (entries.length === 0) return { text: null, skipped };
  return { text: JSON.stringify(entries.sort((a, b) => a.receivedAt - b.receivedAt)), skipped };
}
