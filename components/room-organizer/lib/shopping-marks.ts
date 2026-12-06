/**
 * The shopping list's ticks and notes (#1127), as stored: one key, per house
 * id, apart from the layout (no undo step, no autosave, never in a share
 * link), with the backup file's part. Apart from the list itself so the
 * backup doesn't load the grouping.
 */

import { setItemEvictingSnapshots, type VersionHistoryStore } from './version-history';
import type { RoomLayout } from './types';

export const SHOPPING_LIST_STORAGE_KEY = 'standalone-room-organizer-shopping-list';

/** A note is a line, not a document. */
export const MAX_NOTE_LENGTH = 200;
/** Houses kept; the least recently touched go first. */
export const MAX_SHOPPING_HOUSES = 30;
/** Marks per house: past any real house's item count. */
export const MAX_MARKS_PER_HOUSE = 1000;
/** The whole key, in characters: a small preference, never a tenant that fills the quota. */
export const MAX_SHOPPING_CHARS = 200_000;

/** How long a mark outlives its item (ms): an undone delete, or a cut and paste back, finds it again. */
export const MARK_GRACE_MS = 30 * 24 * 60 * 60 * 1000;

/** One item's tick and note; an item with neither has no entry. */
export interface ItemMark {
  bought?: true;
  note?: string;
  /** When the house was first seen without the item (ms since the epoch); gone when it is back. */
  gone?: number;
}

export type HouseMarks = Readonly<Record<string, ItemMark>>;

export interface StoredHouse {
  /** When this house's list last changed (ms since the epoch): the eviction order. */
  at: number;
  marks: Record<string, ItemMark>;
}

/** Every house's marks, by house id. */
export /** Every house's marks, by house id. */
type StoredLists = Record<string, StoredHouse>;

const EMPTY: HouseMarks = Object.freeze({});

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseMark(value: unknown): ItemMark | null {
  if (!isPlainObject(value)) return null;
  const bought = value.bought === true;
  const note = typeof value.note === 'string' ? value.note.slice(0, MAX_NOTE_LENGTH) : '';
  if (!bought && note === '') return null;
  const gone = typeof value.gone === 'number' && Number.isFinite(value.gone) ? value.gone : null;
  return {
    ...(bought ? { bought: true } : {}),
    ...(note !== '' ? { note } : {}),
    ...(gone !== null ? { gone } : {}),
  };
}

/** The stored lists as this version reads them: anything malformed is left out, entry by entry. */
export function parseShoppingLists(value: unknown): StoredLists {
  const lists: StoredLists = Object.create(null) as StoredLists;
  if (!isPlainObject(value) || !isPlainObject(value.houses)) return lists;
  for (const [houseId, house] of Object.entries(value.houses)) {
    if (houseId === '' || !isPlainObject(house) || !isPlainObject(house.marks)) continue;
    const at = typeof house.at === 'number' && Number.isFinite(house.at) ? house.at : 0;
    const marks: Record<string, ItemMark> = Object.create(null) as Record<string, ItemMark>;
    let count = 0;
    for (const [itemId, raw] of Object.entries(house.marks)) {
      if (count >= MAX_MARKS_PER_HOUSE) break;
      const mark = parseMark(raw);
      if (!mark || itemId === '') continue;
      marks[itemId] = mark;
      count += 1;
    }
    if (count > 0) lists[houseId] = { at, marks };
  }
  return lists;
}

function defaultStorage(): VersionHistoryStore | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readLists(storage: VersionHistoryStore | null): StoredLists {
  if (!storage) return parseShoppingLists(null);
  try {
    const raw = storage.getItem(SHOPPING_LIST_STORAGE_KEY);
    return parseShoppingLists(raw ? (JSON.parse(raw) as unknown) : null);
  } catch {
    return parseShoppingLists(null);
  }
}

/** One house's ticks and notes. */
export function readHouseMarks(houseId: string | undefined, storage: VersionHistoryStore | null = defaultStorage()): HouseMarks {
  if (!houseId) return EMPTY;
  return readLists(storage)[houseId]?.marks ?? EMPTY;
}

const listeners = new Set<() => void>();

/** Called on every write here, and on another tab's (the `storage` event). Returns the unsubscribe. */
export function subscribeShoppingList(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent): void => {
    if (event.key === SHOPPING_LIST_STORAGE_KEY || event.key === null) listener();
  };
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
  };
}

/**
 * Store one house's marks: the house moves to the front, the oldest houses
 * past the caps go. Through `setItemEvictingSnapshots`, so a full store
 * gives up restore points before a tick is lost. False when nothing could
 * be written.
 */
export function writeHouseMarks(houseId: string | undefined, marks: HouseMarks, options: { storage?: VersionHistoryStore | null; now?: number } = {}): boolean {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  if (!houseId || !storage) return false;
  const lists = readLists(storage);
  const kept = Object.entries(marks).slice(0, MAX_MARKS_PER_HOUSE);
  if (kept.length > 0)
    lists[houseId] = {
      at: options.now ?? Date.now(),
      marks: Object.fromEntries(kept),
    };
  else delete lists[houseId];
  // Newest first; past the caps the oldest go, never the house being written.
  let order = Object.entries(lists).sort(([, a], [, b]) => b.at - a.at);
  order = order.slice(0, MAX_SHOPPING_HOUSES);
  let json = JSON.stringify({ houses: Object.fromEntries(order) });
  while (json.length > MAX_SHOPPING_CHARS && order.length > 1) {
    const last = order.findLastIndex(([id]) => id !== houseId);
    if (last < 0) break;
    order.splice(last, 1);
    json = JSON.stringify({ houses: Object.fromEntries(order) });
  }
  if (json.length > MAX_SHOPPING_CHARS) return false;
  try {
    if (order.length === 0) storage.removeItem?.(SHOPPING_LIST_STORAGE_KEY);
    else setItemEvictingSnapshots(storage, SHOPPING_LIST_STORAGE_KEY, json);
  } catch {
    return false;
  }
  for (const listener of [...listeners]) listener();
  return true;
}

// --- Backups -------------------------------------------------------------------

/** Every house's ticks and notes as stored, for a backup file; null when there are none. */
export function shoppingListsForBackup(storage: VersionHistoryStore | null = defaultStorage()): { houses: Record<string, StoredHouse> } | null {
  const lists = readLists(storage);
  return Object.keys(lists).length > 0 ? { houses: { ...lists } } : null;
}

/** A backup's lists, validated like the stored key; null when the part holds nothing readable. */
export function parseBackupShoppingLists(value: unknown): StoredLists | null {
  const lists = parseShoppingLists(value);
  return Object.keys(lists).length > 0 ? lists : null;
}

/**
 * A backup's ticks and notes put back, add-only: a mark this browser already
 * has for an item stays as it is, and a house is added only while the caps
 * leave room (houses and characters), so a restore never crowds out what is
 * here. Null when the browser refused the write.
 */
export function restoreShoppingLists(incoming: StoredLists, storage: VersionHistoryStore | null = defaultStorage()): { added: number; skipped: number } | null {
  if (!storage) return null;
  const lists = readLists(storage);
  let added = 0;
  let skipped = 0;
  const newestFirst = Object.entries(incoming).sort(([, a], [, b]) => b.at - a.at);
  for (const [houseId, house] of newestFirst) {
    const local = lists[houseId];
    const fresh = Object.entries(house.marks).filter(([itemId]) => !local || !Object.hasOwn(local.marks, itemId));
    if (fresh.length === 0) continue;
    if (!local && Object.keys(lists).length >= MAX_SHOPPING_HOUSES) {
      skipped += fresh.length;
      continue;
    }
    const room = MAX_MARKS_PER_HOUSE - Object.keys(local?.marks ?? {}).length;
    const taken = fresh.slice(0, Math.max(0, room));
    skipped += fresh.length - taken.length;
    if (taken.length === 0) continue;
    const merged: StoredHouse = {
      at: Math.max(local?.at ?? 0, house.at),
      marks: { ...local?.marks, ...Object.fromEntries(taken) },
    };
    const before = lists[houseId];
    lists[houseId] = merged;
    if (JSON.stringify({ houses: lists }).length > MAX_SHOPPING_CHARS) {
      if (before) lists[houseId] = before;
      else delete lists[houseId];
      skipped += taken.length;
      continue;
    }
    added += taken.length;
  }
  if (added === 0) return { added, skipped };
  try {
    setItemEvictingSnapshots(storage, SHOPPING_LIST_STORAGE_KEY, JSON.stringify({ houses: lists }));
  } catch {
    return null;
  }
  for (const listener of [...listeners]) listener();
  return { added, skipped };
}

/** The marks with one item's tick or note changed; the same object when nothing changes. */
export function withMark(marks: HouseMarks, itemId: string, patch: { bought?: boolean; note?: string }): HouseMarks {
  const current = Object.hasOwn(marks, itemId) ? marks[itemId] : undefined;
  const bought = patch.bought ?? current?.bought === true;
  const note = (patch.note ?? current?.note ?? '').slice(0, MAX_NOTE_LENGTH).trim();
  if (bought === (current?.bought === true) && note === (current?.note ?? '')) return marks;
  const next: Record<string, ItemMark> = { ...marks };
  if (!bought && note === '') delete next[itemId];
  else
    next[itemId] = {
      ...(bought ? { bought: true } : {}),
      ...(note !== '' ? { note } : {}),
    };
  return next;
}

/**
 * The marks as the house now stands, for a write: an item the house no
 * longer holds keeps its mark a while (`MARK_GRACE_MS`, stamped the first
 * time it is missed), so undoing a delete brings its tick back; one back in
 * the house loses the stamp. The same object when nothing changes.
 */
export function settleMarks(marks: HouseMarks, layout: Pick<RoomLayout, 'floors'>, now: number = Date.now()): HouseMarks {
  const ids = new Set(layout.floors.flatMap((floor) => floor.items.map((item) => item.id)));
  let next: Record<string, ItemMark> | null = null;
  for (const [id, mark] of Object.entries(marks)) {
    let settled: ItemMark | null = mark;
    if (ids.has(id)) {
      if (mark.gone !== undefined) {
        const { gone: _back, ...rest } = mark;
        settled = rest;
      }
    } else if (mark.gone === undefined) settled = { ...mark, gone: now };
    else if (now - mark.gone > MARK_GRACE_MS) settled = null;
    if (settled === mark) continue;
    next ??= { ...marks };
    if (settled) next[id] = settled;
    else delete next[id];
  }
  return next ?? marks;
}
