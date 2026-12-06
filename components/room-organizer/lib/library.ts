import { t } from './i18n';
import { compactPlanImage, heldPlanImages } from './plan-image-ref';
import { safeGetItem, safeRemoveItem } from './safe-storage';
import { BUILD_VERSION } from './saved-by';
import { localStorageOrNull } from './saved-house';
import { MAX_NAME_LENGTH, capText, parseStoredLayout } from './schema';
import { classifyStorageError, type StorageErrorKind } from './storage-errors';
import { withoutPlanImages } from './storey-plans';
import {
  MAX_STORAGE_ENTRY_CHARS,
  VERSION_HISTORY_META_KEY,
  VERSION_HISTORY_STORAGE_KEY,
  listKeptVersions,
  readStoredSnapshots,
  setItemEvictingSnapshots,
} from './version-history';
import type { RoomLayout, SavedLayoutEntry } from './types';

/** Prefix of every library key: the index, one blob per saved house, and the room probe. */
export const LIBRARY_KEY_PREFIX = 'standalone-room-organizer-library:';
/** The library's index: one entry per listed house. */
export const LIBRARY_INDEX_KEY = `${LIBRARY_KEY_PREFIX}_index`;

interface LibraryIndex {
  entries: SavedLayoutEntry[];
  /**
   * Index values that aren't a valid entry, kept verbatim (#348): the panel
   * never sees them, and every rewrite carries them through so the raw index
   * stays recoverable. An index of the wrong shape is kept as one such value
   * (the raw string when it isn't even JSON).
   */
  unreadable: unknown[];
  /** Other top-level fields of the stored index, written back untouched. */
  rest: Record<string, unknown>;
  /**
   * The stored object behind each listed entry, by id: fields this version
   * doesn't know survive a rewrite instead of being rebuilt away.
   */
  raw: Map<string, Record<string, unknown>>;
}

function emptyIndex(): LibraryIndex {
  return { entries: [], unreadable: [], rest: {}, raw: new Map() };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** One index entry, or null when it can't be listed without throwing (#348). */
export function parseSavedLayoutEntry(value: unknown): SavedLayoutEntry | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== 'string' || v.id === '') return null;
  if (typeof v.name !== 'string') return null;
  if (!isFiniteNumber(v.savedAt) || !isFiniteNumber(v.itemCount) || !isFiniteNumber(v.floorCount)) {
    return null;
  }
  return {
    id: v.id,
    name: v.name,
    savedAt: v.savedAt,
    itemCount: v.itemCount,
    floorCount: v.floorCount,
    ...(typeof v.savedBy === 'string' ? { savedBy: v.savedBy } : {}),
  };
}

/** Pure half of `readIndex`, exported for tests. */
export function parseLibraryIndex(raw: string | null): LibraryIndex {
  if (!raw) return emptyIndex();
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ...emptyIndex(), unreadable: [raw] };
  }
  if (parsed === null) return emptyIndex();
  if (typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ...emptyIndex(), unreadable: [parsed] };
  }
  const { entries: stored, ...rest } = parsed as Record<string, unknown>;
  if (!Array.isArray(stored)) return { ...emptyIndex(), unreadable: [parsed] };
  const entries: SavedLayoutEntry[] = [];
  const unreadable: unknown[] = [];
  const rawById = new Map<string, Record<string, unknown>>();
  for (const candidate of stored as unknown[]) {
    const entry = parseSavedLayoutEntry(candidate);
    if (!entry || rawById.has(entry.id)) {
      unreadable.push(candidate);
      continue;
    }
    rawById.set(entry.id, candidate as Record<string, unknown>);
    entries.push(entry);
  }
  return { entries, unreadable, rest, raw: rawById };
}

// Storage & backup re-measures after a save or delete made in this tab
// (#711); other tabs reach it through the `storage` event. A module-level
// signal, like restore points' and custom sets', keeps lib/ free of React.
const listeners = new Set<() => void>();

/** Calls `listener` after every library save or delete in this tab. */
export function subscribeLibrary(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Non-zero inside `batchLibraryChanges`; `held` says a change waits for its end. */
let batching = 0;
let held = false;

function notifyLibraryChanged(): void {
  if (batching > 0) {
    held = true;
    return;
  }
  for (const listener of listeners) listener();
}

/**
 * Run `run` with the change signal held, then signal once if anything
 * changed: a backup restore saves many houses and the meter re-measures once.
 */
export function batchLibraryChanges<T>(run: () => T): T {
  batching += 1;
  try {
    return run();
  } finally {
    batching -= 1;
    if (batching === 0 && held) {
      held = false;
      notifyLibraryChanged();
    }
  }
}

function readIndex(): LibraryIndex {
  if (typeof window === 'undefined') return emptyIndex();
  return parseLibraryIndex(safeGetItem(LIBRARY_INDEX_KEY));
}

function writeIndex(index: LibraryIndex): void {
  if (typeof window === 'undefined') return;
  const entries: unknown[] = [
    ...index.entries.map((entry) => ({ ...index.raw.get(entry.id), ...entry })),
    ...index.unreadable,
  ];
  // Restore points give way to the library on a full quota (#295).
  setItemEvictingSnapshots(
    window.localStorage,
    LIBRARY_INDEX_KEY,
    JSON.stringify({ ...index.rest, entries })
  );
}

/** The id an unreadable index value still names, if any. */
function unreadableId(value: unknown): string | null {
  if (typeof value !== 'object' || value === null) return null;
  const id = (value as Record<string, unknown>).id;
  return typeof id === 'string' && id !== '' ? id : null;
}

function layoutKey(id: string): string {
  return `${LIBRARY_KEY_PREFIX}${id}`;
}

const SLUG_MAX_LENGTH = 40;

/**
 * Deterministic 6-char base36 digest, used to keep truncated slugs distinct.
 * Not cryptographic — just enough that two long names sharing a 40-char
 * prefix don't silently map to the same save slot.
 */
function shortHash(input: string): string {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(36).padStart(6, '0').slice(0, 6);
}

/**
 * The historical slot of a name: ASCII letters, digits and dashes, or '' when
 * the name has none. Not the download `slugify` (lib/plan-export/download.ts):
 * existing saves were written under it, so it must never change.
 */
function asciiSlug(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  // Short names keep their historical slug unchanged, so existing library
  // saves are unaffected. Only when truncation would discard part of the name
  // do we append a hash of the FULL name to disambiguate.
  if (base.length <= SLUG_MAX_LENGTH) return base;
  return `${base.slice(0, SLUG_MAX_LENGTH)}-${shortHash(base)}`;
}

/** A letter, digit or mark the ASCII slug would drop: é, 東, д, ب (#550). */
const NON_ASCII_WORD_CHAR = /(?![A-Za-z0-9])[\p{L}\p{M}\p{N}]/u;

/** Prefix of the slots of names the ASCII slug can't spell; ASCII slots never hold `_`. */
const UNICODE_SLOT_PREFIX = 'u_';

/** Never in a slug: separates a moved house's slot from its name's (#550). */
const MOVED_SLOT_SEPARATOR = '~';

/**
 * A Unicode-aware slot (#550): the name's letters, marks and digits, case
 * folded, so "Café" and "café" share one and "Café" and "Caf" don't. A name
 * with none at all ("!!!", "🏠") is keyed by a hash of the name itself.
 */
function unicodeSlot(name: string): string {
  const key = capText(name.trim(), MAX_NAME_LENGTH).normalize('NFC').toLowerCase();
  const base = key.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  if (!base) return `${UNICODE_SLOT_PREFIX}${shortHash(key)}`;
  const chars = Array.from(base);
  if (chars.length <= SLUG_MAX_LENGTH) return `${UNICODE_SLOT_PREFIX}${base}`;
  return `${UNICODE_SLOT_PREFIX}${chars.slice(0, SLUG_MAX_LENGTH).join('')}-${shortHash(base)}`;
}

/**
 * The library save slot a name maps to. A name the ASCII slug spells in full
 * keeps its historical slot, byte for byte: it is the storage key existing
 * saves live under. Any other name — one with a letter or digit outside ASCII,
 * or with none at all — gets a Unicode slot under `u_` (#550), so the same
 * name always maps to the same slot and "Café" no longer shares one with
 * "Caf". Older saves of such names still sit under the ASCII slug or a
 * `layout-<time>` fallback; `planSlot` finds them, and moves them out of the
 * way when the slot they hold is wanted.
 */
export function librarySlotId(name: string): string {
  const ascii = asciiSlug(name);
  return ascii && !NON_ASCII_WORD_CHAR.test(name) ? ascii : unicodeSlot(name);
}

/** The slot a name without an ASCII slug was saved under before #550. */
const LEGACY_FALLBACK_SLOT = /^layout-\d+$/;

/** Whether `entry` is an older save of a name whose slot is now `slot` (#550). */
function isLegacySaveOf(entry: SavedLayoutEntry, slot: string): boolean {
  if (entry.id === slot || !slot.startsWith(UNICODE_SLOT_PREFIX)) return false;
  if (librarySlotId(entry.name) !== slot) return false;
  return entry.id === asciiSlug(entry.name) || LEGACY_FALLBACK_SLOT.test(entry.id);
}

/**
 * Whether `entry` holds a house saved before #550 under the ASCII slug of a
 * name that now has a slot of its own: "Café" under `caf`, which "Caf" wants.
 */
function isMisplaced(entry: SavedLayoutEntry): boolean {
  return entry.id === asciiSlug(entry.name) && librarySlotId(entry.name) !== entry.id;
}

function slotTaken(index: LibraryIndex, id: string): boolean {
  return index.entries.some((entry) => entry.id === id) || index.unreadable.some((value) => unreadableId(value) === id);
}

interface SlotPlan {
  id: string;
  /** Position of the listed entry the save overwrites in place, or -1. */
  at: number;
  /** An older save of this very name under another slot, retired once the save lands. */
  legacy: SavedLayoutEntry | null;
  /** A house of another name holding this slot, moved to a slot of its own first. */
  move: { entry: SavedLayoutEntry; to: string } | null;
}

/** Where a save under `name` goes, and what it replaces or moves (#550). */
function planSlot(index: LibraryIndex, name: string): SlotPlan {
  const id = librarySlotId(name);
  const at = index.entries.findIndex((entry) => entry.id === id);
  const occupant = index.entries[at];
  if (occupant && isMisplaced(occupant)) {
    const own = librarySlotId(occupant.name);
    let to = own;
    for (let n = 2; slotTaken(index, to); n++) to = `${own}${MOVED_SLOT_SEPARATOR}${n}`;
    return { id, at: -1, legacy: null, move: { entry: occupant, to } };
  }
  if (at >= 0) return { id, at, legacy: null, move: null };
  // The newest, when an older version saved one name more than once.
  const legacy = index.entries
    .filter((entry) => isLegacySaveOf(entry, id))
    .sort((a, b) => b.savedAt - a.savedAt)[0];
  return { id, at, legacy: legacy ?? null, move: null };
}

/**
 * Whether saving under `name` would overwrite a stored house — including one
 * whose index entry is unreadable, so a hidden house is never replaced
 * without the overwrite prompt, and an older save of the same name kept
 * under its pre-#550 slot.
 */
export function layoutSlugExists(name: string): boolean {
  const index = readIndex();
  const plan = planSlot(index, name);
  if (plan.at >= 0 || plan.legacy !== null) return true;
  return plan.move === null && index.unreadable.some((value) => unreadableId(value) === plan.id);
}

/** Saved layouts, newest first; malformed index entries are left out (#348). Never throws. */
export function listSavedLayouts(): SavedLayoutEntry[] {
  return readIndex().entries.sort((a, b) => b.savedAt - a.savedAt);
}

/** How many index values the library can't list (#348); they stay in storage. */
export function countUnreadableSavedLayouts(): number {
  return readIndex().unreadable.length;
}

export interface SaveResult {
  entry: SavedLayoutEntry;
  overwrote: boolean;
}

/**
 * Why a library save didn't happen: the storage error, or `'autosave-room'`
 * when the copy fits but would leave the open house no room to autosave
 * (#565).
 */
export type LibrarySaveFailure = StorageErrorKind | 'autosave-room';

export type LibrarySaveOutcome = ({ ok: true } & SaveResult) | { ok: false; reason: LibrarySaveFailure };

/**
 * What to tell the user about a library save that didn't happen. Each way
 * to free room is offered only when it applies: unpinning a kept version
 * (#935) when some are kept, deleting saved layouts when there are some,
 * removing the floor-plan image when `layout` has one.
 */
export function librarySaveFailureMessage(reason: LibrarySaveFailure, layout?: RoomLayout): string {
  const remedy = (): string =>
    t('storage.libraryRemedy', {
      kept: listKeptVersions().length > 0 ? 1 : 0,
      layouts: readIndex().entries.length > 0 ? 1 : 0,
      image: layout && heldPlanImages(layout).length > 0 ? 1 : 0,
    });
  switch (reason) {
    case 'autosave-room':
      return t('storage.librarySaveAutosaveRoom', { remedy: remedy() });
    case 'quota':
      return t('storage.librarySaveQuota', { remedy: remedy() });
    case 'blocked':
      return t('storage.librarySaveBlocked');
    case 'unknown':
      return t('storage.librarySaveUnknown');
  }
}

function totalItemCount(layout: RoomLayout): number {
  return layout.floors.reduce((sum, floor) => sum + floor.items.length, 0);
}

/**
 * The least room, in characters, a library save leaves for the open house's
 * autosave to grow into (#565).
 */
export const AUTOSAVE_HEADROOM_MIN_CHARS = 64 * 1024;

/** Written and removed at once to measure the room left; never read. */
const PROBE_KEY = `${LIBRARY_KEY_PREFIX}_probe`;

/**
 * The slot whose house a storage key holds, or null for any other key —
 * the index and the room probe included (#615).
 */
export function libraryHouseSlot(key: string): string | null {
  if (!key.startsWith(LIBRARY_KEY_PREFIX) || key === LIBRARY_INDEX_KEY || key === PROBE_KEY) return null;
  return key.slice(LIBRARY_KEY_PREFIX.length);
}

/** Slack for the index growing by one entry, beyond the entry's own JSON. */
const INDEX_SLACK_CHARS = 64;

/**
 * Room the autosave needs to grow into: the house without its floor-plan
 * image, so its furniture and walls can double, and never less than the
 * minimum. The image is rewritten at the same size, so it needs no room.
 */
function autosaveHeadroom(layout: RoomLayout): number {
  // Every storey's (#936).
  return Math.max(AUTOSAVE_HEADROOM_MIN_CHARS, JSON.stringify(withoutPlanImages(layout)).length);
}

/** Characters the restore points hold: room any save may take back from them (#295). */
function reclaimableChars(storage: Storage): number {
  const { ring, meta } = readStoredSnapshots(storage);
  return (
    (ring === null ? 0 : VERSION_HISTORY_STORAGE_KEY.length + ring.length) +
    (meta === null ? 0 : VERSION_HISTORY_META_KEY.length + meta.length)
  );
}

/**
 * Whether `chars` more characters fit, found by writing a probe that size and
 * removing it: localStorage has no way to ask. A plain write: the probe never
 * evicts a restore point.
 */
function probeRoom(storage: Storage, chars: number): StorageErrorKind | null {
  if (chars <= 0) return null;
  if (chars > MAX_STORAGE_ENTRY_CHARS) return 'quota';
  try {
    storage.setItem(PROBE_KEY, 'x'.repeat(Math.max(0, chars - PROBE_KEY.length)));
    return null;
  } catch (error) {
    return classifyStorageError(error);
  } finally {
    safeRemoveItem(PROBE_KEY, storage);
  }
}

/**
 * Why a save that adds `growth` characters can't go ahead, or null: it must
 * fit and leave the autosave its `headroom`. Restore points count as free
 * room, since they give way to the save and to the autosave alike, and the
 * check evicts none of them.
 */
function roomShortfall(storage: Storage, growth: number, headroom: number): LibrarySaveFailure | null {
  if (growth <= 0) return null;
  const reclaimable = reclaimableChars(storage);
  const shortfall = probeRoom(storage, growth + headroom - reclaimable);
  if (shortfall === null) return null;
  if (shortfall !== 'quota') return shortfall;
  return probeRoom(storage, growth - reclaimable) === null ? 'autosave-room' : 'quota';
}

/**
 * The library's autosave rule for keeping a restore point (#935): a kept
 * version stops being room the autosave can take back, so the keep is
 * refused when, without it, the open house `layout` would have less than
 * its headroom to grow into. `pinnedChars` is what the kept copy holds.
 * The check evicts nothing; storage it can't measure doesn't refuse.
 */
export function keepRoomShortfall(layout: RoomLayout, pinnedChars: number, storage?: Storage): 'autosave-room' | null {
  const target = storage ?? localStorageOrNull();
  if (!target) return null;
  // The keep moves the point out of the ring: free room stays about the
  // same, and what the autosave could take back shrinks by the kept copy.
  const reclaimable = reclaimableChars(target) - pinnedChars;
  return probeRoom(target, autosaveHeadroom(layout) - reclaimable) === 'quota' ? 'autosave-room' : null;
}

/**
 * The library's room rule for another store of whole houses, such as design
 * options (#1113): a write that adds `growth` characters must fit and leave
 * the open house `layout` its autosave headroom. Evicts nothing; storage it
 * can't reach doesn't refuse.
 */
export function saveRoomShortfall(layout: RoomLayout, growth: number, storage?: Storage): LibrarySaveFailure | null {
  const target = storage ?? localStorageOrNull();
  if (!target) return null;
  return roomShortfall(target, growth, autosaveHeadroom(layout));
}

/**
 * Save a named copy of `layout`. Library entries embed the base64 floor-plan
 * image, so running out of the quota is realistic. The open house outranks
 * the library (#565): a copy that would leave its autosave less room to grow
 * than `autosaveHeadroom` is refused up front with `'autosave-room'`. The
 * check evicts nothing; the save itself evicts the restore points it needs,
 * oldest first (#295). A save that adds nothing, such as an identical
 * re-save, is never refused for room. If the index write fails, the blobs
 * are rolled back, and no listed entry is ever left naming another house.
 */
export function saveNamedLayout(
  layout: RoomLayout,
  name: string,
  /** `savedAt`: when the copy was first saved — a restored backup keeps its dates and order (#620). */
  opts: { savedAt?: number } = {}
): LibrarySaveOutcome {
  const outcome = writeNamedLayout(layout, name, opts);
  // A failed save can still have moved a house to its own slot or evicted
  // restore points, so the meter re-measures either way.
  notifyLibraryChanged();
  return outcome;
}

function writeNamedLayout(layout: RoomLayout, name: string, opts: { savedAt?: number }): LibrarySaveOutcome {
  let storage: Storage;
  try {
    storage = window.localStorage;
  } catch (error) {
    return { ok: false, reason: classifyStorageError(error) };
  }
  const trimmed = name.trim() || layout.name || 'Untitled';
  // The slot comes from the full name, as it always has; the stored name is
  // capped like the schema caps it, so the saved house parses unchanged.
  const shown = capText(trimmed, MAX_NAME_LENGTH);
  let index = readIndex();
  const plan = planSlot(index, trimmed);
  const { id, move, legacy } = plan;

  const entry: SavedLayoutEntry = {
    id,
    name: shown,
    savedAt: opts.savedAt ?? Date.now(),
    itemCount: totalItemCount(layout),
    floorCount: layout.floors.length,
    // Which version wrote it: an older one warns when it loads it (#933).
    ...(BUILD_VERSION ? { savedBy: BUILD_VERSION } : {}),
  };

  // The house keeps its own id: the slug names the library slot, and two
  // houses saved under one name in turn are still different houses (#342).
  // A plan image already in the image store is saved as its ref (#936)
  // where storage is persistent: copies then share the one stored image.
  // Elsewhere it stays inline unless only the ref leaves room (below).
  const layoutCopy: RoomLayout = compactPlanImage({ ...layout, name: shown });
  let json = JSON.stringify(layoutCopy);
  const previousBlob = safeGetItem(layoutKey(id));
  const movedBlob = move ? previousBlob : null;
  const legacyBlob = legacy ? safeGetItem(layoutKey(legacy.id)) : null;

  // What storage holds once the save is done, against now: net, so a re-save
  // that adds nothing is never refused.
  const growthOf = (text: string): number =>
    text.length -
    (previousBlob === null ? -layoutKey(id).length : previousBlob.length) +
    (move && movedBlob !== null ? layoutKey(move.to).length + movedBlob.length : 0) -
    (legacy && legacyBlob !== null ? layoutKey(legacy.id).length + legacyBlob.length : 0) +
    (plan.at >= 0 || legacy ? 0 : JSON.stringify(entry).length + INDEX_SLACK_CHARS);
  let refusal = roomShortfall(storage, growthOf(json), autosaveHeadroom(layout));
  if (refusal !== null) {
    // No room inline: by ref, if the image is stored (#936).
    const byRef = JSON.stringify(compactPlanImage({ ...layout, name: shown }, true));
    if (byRef.length >= json.length) return { ok: false, reason: refusal };
    refusal = roomShortfall(storage, growthOf(byRef), autosaveHeadroom(layout));
    if (refusal !== null) return { ok: false, reason: refusal };
    json = byRef;
  }

  // A house of another name in this slot moves out first, as a step of its
  // own: once it is listed under its new slot, nothing that fails later can
  // leave an entry naming a blob that holds another house.
  let beforeMove: LibraryIndex | null = null;
  if (move && movedBlob !== null) {
    const outcome = moveEntry(storage, index, move, movedBlob);
    if (!outcome.ok) return outcome;
    beforeMove = index;
    index = outcome.index;
  }
  // Lists the moved house in its old slot again, for a save that gave up
  // while that slot still holds it.
  const undoMove = (): void => {
    if (!beforeMove || !move) return;
    try {
      writeIndex(beforeMove);
    } catch {
      return; // still listed under its new slot, which holds it
    }
    safeRemoveItem(layoutKey(move.to));
  };

  try {
    setItemEvictingSnapshots(storage, layoutKey(id), json);
  } catch (error) {
    undoMove();
    return { ok: false, reason: classifyStorageError(error) };
  }

  const listed = legacy ? index.entries.filter((candidate) => candidate.id !== legacy.id) : [...index.entries];
  const at = listed.findIndex((candidate) => candidate.id === id);
  if (at >= 0) listed[at] = entry;
  else listed.push(entry);
  // An unreadable entry naming this slot described the blob just replaced.
  const unreadable = index.unreadable.filter((value) => unreadableId(value) !== id);
  try {
    writeIndex({ ...index, entries: listed, unreadable });
  } catch (error) {
    // Best-effort rollback: restoring the blob can ITSELF hit the quota that
    // just failed the index write — never let that escape the save call (#122).
    let restored = true;
    try {
      if (previousBlob === null) storage.removeItem(layoutKey(id));
      else storage.setItem(layoutKey(id), previousBlob);
    } catch {
      // The slot keeps the new blob, unlisted; a moved house stays listed
      // under its new slot, which holds it.
      restored = false;
    }
    if (restored) undoMove();
    return { ok: false, reason: classifyStorageError(error) };
  }
  // The older save of this name is now listed under its new slot.
  if (legacy) safeRemoveItem(layoutKey(legacy.id));

  return { ok: true, entry, overwrote: plan.at >= 0 || legacy !== null };
}

/**
 * Copy a misplaced house to its own slot and list it there (#550). Its old
 * blob stays, unlisted, until the caller overwrites it. On failure the copy
 * is removed and nothing else has changed.
 */
function moveEntry(
  storage: Storage,
  index: LibraryIndex,
  move: { entry: SavedLayoutEntry; to: string },
  blob: string
): { ok: true; index: LibraryIndex } | { ok: false; reason: LibrarySaveFailure } {
  try {
    setItemEvictingSnapshots(storage, layoutKey(move.to), blob);
  } catch (error) {
    return { ok: false, reason: classifyStorageError(error) };
  }
  const from = move.entry.id;
  const entries = index.entries.map((candidate) => (candidate === move.entry ? { ...move.entry, id: move.to } : candidate));
  const raw = new Map(index.raw);
  const stored = raw.get(from);
  if (stored) raw.set(move.to, stored);
  raw.delete(from);
  const next: LibraryIndex = { ...index, entries, raw };
  try {
    writeIndex(next);
  } catch (error) {
    safeRemoveItem(layoutKey(move.to));
    return { ok: false, reason: classifyStorageError(error) };
  }
  return { ok: true, index: next };
}

export function loadNamedLayout(id: string): RoomLayout | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(layoutKey(id));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return parseStoredLayout(parsed);
  } catch {
    return null;
  }
}

export function deleteNamedLayout(id: string): boolean {
  const deleted = removeNamedLayout(id);
  // Like a save, success or not: the meter re-measures what is there.
  notifyLibraryChanged();
  return deleted;
}

function removeNamedLayout(id: string): boolean {
  if (typeof window === 'undefined') return false;
  const index = readIndex();
  const filtered = index.entries.filter((entry) => entry.id !== id);
  if (filtered.length === index.entries.length) return false;
  // Index first, blob second: the old order removed the blob and then let a
  // quota throw out of writeIndex, leaving a ghost index entry whose layout
  // was already gone (#122). removeItem itself cannot hit quota.
  // A second index entry for this id named the blob being removed: dropped
  // with it, or it would list a house that can no longer load.
  const unreadable = index.unreadable.filter((value) => unreadableId(value) !== id);
  try {
    writeIndex({ ...index, entries: filtered, unreadable });
  } catch {
    return false;
  }
  safeRemoveItem(layoutKey(id));
  return true;
}

/**
 * Remove the stored house in `slot` when no listed entry names it (#707): a
 * blob left behind, or one only an unreadable index entry names. Storage &
 * backup offers it; `deleteNamedLayout` refuses such a slot. Resolves to
 * the value removed, for an undo, or null when the slot is listed or empty.
 */
export function deleteUnlistedLayout(slot: string): string | null {
  if (typeof window === 'undefined' || slot === '' || libraryHouseSlot(layoutKey(slot)) !== slot) return null;
  if (readIndex().entries.some((entry) => entry.id === slot)) return null;
  const value = safeGetItem(layoutKey(slot));
  if (value === null || !safeRemoveItem(layoutKey(slot))) return null;
  notifyLibraryChanged();
  return value;
}

/** Put back what `deleteUnlistedLayout` removed, unless the slot holds something since. Plain write: nothing is evicted. */
export function putBackUnlistedLayout(slot: string, value: string): boolean {
  if (typeof window === 'undefined' || safeGetItem(layoutKey(slot)) !== null) return false;
  try {
    window.localStorage.setItem(layoutKey(slot), value);
  } catch {
    return false;
  }
  notifyLibraryChanged();
  return true;
}
