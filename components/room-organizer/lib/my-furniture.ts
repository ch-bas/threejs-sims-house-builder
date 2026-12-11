/**
 * My furniture (#1110): the player's own pieces, kept as a personal catalogue
 * section under its own localStorage key. Validated on read with the same
 * discipline as lib/custom-sets.ts: a value the schema can't read is kept
 * verbatim through every write (#340), and writes go through
 * `setItemEvictingSnapshots` so a full store gives way before a save fails.
 * A tour writes nothing (`isTourSession`): the visitor's storage is untouched
 * until Keep a copy.
 */

import {
  MAX_PIECE_NAME_LENGTH,
  MAX_PIECE_PRICE,
  MAX_PIECE_SIDE,
  MIN_PIECE_SIDE,
  isCustomCategory,
  isCustomShape,
  type CustomPieceSpec,
} from './custom-furniture';
import { isModelRef } from './model-ref';
import { isTourSession } from './tour-session';
import { setItemEvictingSnapshots, type VersionHistoryStore } from './version-history';

export const MY_FURNITURE_STORAGE_KEY = 'standalone-room-organizer-my-furniture';

/** Pieces are tiny; the cap keeps the section usable. */
export const MAX_MY_PIECES = 100;

export interface MyPiece extends CustomPieceSpec {
  id: string;
  savedAt: number;
}

export interface MyFurnitureOptions {
  /** Storage override for tests; defaults to `window.localStorage`. */
  storage?: VersionHistoryStore;
  /** Clock override for tests; defaults to `Date.now`. */
  now?: () => number;
  /** Unique tag mixed into a new piece's id (caller supplies randomness). */
  idTag?: string;
}

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const MAX_ID_LENGTH = 80;

function defaultStorage(): VersionHistoryStore | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSide(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= MIN_PIECE_SIDE && value <= MAX_PIECE_SIDE;
}

/**
 * One stored piece, or null. Fields this version doesn't know (a newer
 * build's) are carried through every write, as long as the piece stays
 * small: a build that rebuilt pieces from its own fields alone is how the
 * v2.5 model ref (#1179) could be lost by an older build's save.
 */
export function parseMyPiece(value: unknown): MyPiece | null {
  if (!isPlainObject(value)) return null;
  const v = value;
  if (typeof v.id !== 'string' || v.id === '' || v.id.length > MAX_ID_LENGTH) return null;
  if (typeof v.name !== 'string' || v.name.trim() === '' || v.name.length > MAX_PIECE_NAME_LENGTH) return null;
  if (!isCustomShape(v.shape)) return null;
  if (!isSide(v.width) || !isSide(v.depth) || !isSide(v.height)) return null;
  if (typeof v.color !== 'string' || !HEX_COLOR.test(v.color)) return null;
  if (!isCustomCategory(v.category)) return null;
  if (typeof v.price !== 'number' || !Number.isFinite(v.price) || v.price < 0 || v.price > MAX_PIECE_PRICE) return null;
  if (typeof v.savedAt !== 'number' || !Number.isFinite(v.savedAt)) return null;
  const { modelRef: _model, ...rest } = v;
  const extras = isKeptPieceEntry(rest) ? rest : {};
  return {
    ...extras,
    id: v.id,
    name: v.name,
    shape: v.shape,
    width: v.width,
    depth: v.depth,
    height: v.height,
    color: v.color,
    category: v.category,
    price: v.price,
    savedAt: v.savedAt,
    // An imported model (#1179) on a box: a bad ref leaves the piece its box.
    ...(isModelRef(v.modelRef) && v.shape === 'box' ? { modelRef: v.modelRef } : {}),
  };
}

interface StoredPieces {
  pieces: MyPiece[];
  /** Stored values this version can't read, kept verbatim (#340). */
  unreadable: unknown[];
  /** Other top-level fields of the stored object, written back untouched. */
  rest: Record<string, unknown>;
}

function splitPieces(value: unknown): StoredPieces {
  if (value === null || value === undefined) return { pieces: [], unreadable: [], rest: {} };
  if (!isPlainObject(value) || !Array.isArray(value.pieces)) return { pieces: [], unreadable: [value], rest: {} };
  const { pieces: stored, ...rest } = value;
  const pieces: MyPiece[] = [];
  const unreadable: unknown[] = [];
  const seen = new Set<string>();
  for (const entry of stored as unknown[]) {
    const piece = parseMyPiece(entry);
    if (!piece || seen.has(piece.id)) {
      unreadable.push(entry);
      continue;
    }
    seen.add(piece.id);
    pieces.push(piece);
  }
  return { pieces, unreadable, rest };
}

function readPieces(storage: VersionHistoryStore): StoredPieces {
  let raw: string | null;
  try {
    raw = storage.getItem(MY_FURNITURE_STORAGE_KEY);
  } catch {
    return { pieces: [], unreadable: [], rest: {} };
  }
  if (!raw) return { pieces: [], unreadable: [], rest: {} };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { pieces: [], unreadable: [raw], rest: {} };
  }
  return splitPieces(parsed);
}

/** Throws when the store is full even after every restore point is gone. */
function writePieces(storage: VersionHistoryStore, stored: StoredPieces): void {
  const pieces: unknown[] = [...stored.pieces, ...stored.unreadable];
  setItemEvictingSnapshots(storage, MY_FURNITURE_STORAGE_KEY, JSON.stringify({ ...stored.rest, pieces }));
}

const listeners = new Set<() => void>();

/** Calls `listener` after the stored pieces changed (a save, a delete, a restore). */
export function subscribeMyFurniture(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify(): void {
  for (const listener of listeners) listener();
}

/** Tells the panel the pieces changed behind its back. */
export function signalMyFurnitureChanged(): void {
  notify();
}

/** Saved pieces, newest first. Nothing in a tour: a tour reads none of the visitor's storage. */
export function listMyFurniture(opts: MyFurnitureOptions = {}): MyPiece[] {
  if (isTourSession()) return [];
  const storage = opts.storage ?? defaultStorage();
  if (!storage) return [];
  return readPieces(storage).pieces.sort((a, b) => b.savedAt - a.savedAt);
}

/** An entry this version can't read is still kept, by a backup or a restore, when it is a small object with an id. */
const MAX_KEPT_ENTRY_CHARS = 4096;

/** Whether `value` is an entry a newer version may read: carried verbatim rather than dropped (#340). */
export function isKeptPieceEntry(value: unknown): boolean {
  if (!isPlainObject(value) || typeof value.id !== 'string' || value.id === '') return false;
  try {
    return JSON.stringify(value).length <= MAX_KEPT_ENTRY_CHARS;
  } catch {
    return false;
  }
}

/**
 * What a backup carries (#620): every readable piece, then the stored
 * entries this version can't read, verbatim, so a newer version's pieces
 * survive a backup made here.
 */
export function myFurnitureForBackup(opts: MyFurnitureOptions = {}): unknown[] {
  if (isTourSession()) return [];
  const storage = opts.storage ?? defaultStorage();
  if (!storage) return [];
  const stored = readPieces(storage);
  return [...stored.pieces.sort((a, b) => b.savedAt - a.savedAt), ...stored.unreadable.filter(isKeptPieceEntry)];
}

/**
 * Save `spec` as a new piece. Null in a tour, when the list is full, or when
 * the store is full past every restore point.
 */
export function saveMyPiece(spec: CustomPieceSpec, opts: MyFurnitureOptions = {}): MyPiece | null {
  if (isTourSession()) return null;
  const storage = opts.storage ?? defaultStorage();
  if (!storage) return null;
  const savedAt = (opts.now ?? Date.now)();
  const piece = parseMyPiece({ ...spec, id: `piece-${savedAt}-${opts.idTag ?? ''}`, savedAt });
  if (!piece) return null;
  const stored = readPieces(storage);
  if (stored.pieces.length >= MAX_MY_PIECES) return null;
  try {
    writePieces(storage, { ...stored, pieces: [piece, ...stored.pieces.filter((entry) => entry.id !== piece.id)] });
  } catch {
    return null;
  }
  notify();
  return piece;
}

/** Whether another piece fits under the cap. */
export function hasRoomForPiece(opts: MyFurnitureOptions = {}): boolean {
  return listMyFurniture(opts).length < MAX_MY_PIECES;
}

export function deleteMyPiece(id: string, opts: MyFurnitureOptions = {}): boolean {
  if (isTourSession()) return false;
  const storage = opts.storage ?? defaultStorage();
  if (!storage) return false;
  const stored = readPieces(storage);
  const pieces = stored.pieces.filter((piece) => piece.id !== id);
  if (pieces.length === stored.pieces.length) return false;
  try {
    writePieces(storage, { ...stored, pieces });
  } catch {
    return false;
  }
  notify();
  return true;
}

/** What `importMyFurniture` did. */
export interface ImportedPieces {
  added: number;
  /** Left out: past `MAX_MY_PIECES`, or neither a piece nor an entry worth keeping. */
  skipped: number;
  /** Entries this version can't read, stored verbatim beside the pieces for a newer version (#340). */
  kept: number;
}

/**
 * Add pieces from a backup (#620). Add-only: every piece stored now stays,
 * one whose id is already stored is already there, and the backup's newest
 * fill only the room the cap leaves. Null when the store refused the write
 * (or in a tour).
 */
export function importMyFurniture(candidates: readonly unknown[], opts: MyFurnitureOptions = {}): ImportedPieces | null {
  if (isTourSession()) return null;
  const storage = opts.storage ?? defaultStorage();
  if (!storage) return null;
  const stored = readPieces(storage);
  const ids = new Set(stored.pieces.map((piece) => piece.id));
  const incoming: MyPiece[] = [];
  const keptTexts = new Set(stored.unreadable.map((value) => JSON.stringify(value)));
  const kept: unknown[] = [];
  let skipped = 0;
  for (const candidate of candidates) {
    const piece = parseMyPiece(candidate);
    if (!piece) {
      // One a newer version wrote: kept as it is, once, within the cap.
      const text = isKeptPieceEntry(candidate) ? JSON.stringify(candidate) : null;
      if (text === null || stored.unreadable.length + kept.length >= MAX_MY_PIECES) skipped += 1;
      else if (!keptTexts.has(text)) {
        keptTexts.add(text);
        kept.push(candidate);
      }
    } else if (!ids.has(piece.id)) {
      ids.add(piece.id);
      incoming.push(piece);
    }
  }
  incoming.sort((a, b) => b.savedAt - a.savedAt);
  const added = incoming.slice(0, Math.max(0, MAX_MY_PIECES - stored.pieces.length));
  skipped += incoming.length - added.length;
  if (added.length === 0 && kept.length === 0) return { added: 0, skipped, kept: 0 };
  try {
    writePieces(storage, {
      ...stored,
      pieces: [...stored.pieces, ...added].sort((a, b) => b.savedAt - a.savedAt),
      unreadable: [...stored.unreadable, ...kept],
    });
  } catch {
    return null;
  }
  notify();
  return { added: added.length, skipped, kept: kept.length };
}
