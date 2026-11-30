import { REPLACE_SETTINGS_KEYS, type ParsedBackup } from './backup';
import { CUSTOM_SETS_STORAGE_KEY, countUnreadableCustomSets, listCustomSets, replacementSets } from './custom-sets';
import { LIBRARY_INDEX_KEY, LIBRARY_KEY_PREFIX, keepRoomShortfall, libraryHouseSlot, librarySlotId, parseLibraryIndex } from './library';
import { PASTEBOARD_STORAGE_KEY, countUnreadableReceivedLayouts, listReceivedLayouts, replacementBoard } from './pasteboard';
import { sameLayoutContent } from './persistence';
import { comparablePlanImage, compactPlanImage } from './plan-image-ref';
import { isUntouched } from './restore-point';
import { BUILD_VERSION } from './saved-by';
import { MAX_NAME_LENGTH, capText, parseStoredLayout } from './schema';
import { classifyStorageError, type StorageErrorKind } from './storage-errors';
import { MAX_STORAGE_ENTRY_CHARS } from './version-history';
import type { RoomLayout } from './types';

/**
 * A Replace restore (#707): this browser's saved layouts, received houses,
 * custom sets and settings made to match a backup exactly, as a plan and
 * then a commit.
 *
 * 1. `planReplace` builds every write and every delete up front, from the
 *    stored keys themselves: index entries the library can't list and house
 *    blobs no entry names are in it, and counted.
 * 2. The caller keeps a recovery copy of what the plan overwrites or deletes
 *    (`recoveryRecordFor`, lib/replace-recovery.ts) before anything changes.
 * 3. `commitPlan` checks storage still holds what was planned, applies the
 *    plan with plain writes (never `setItemEvictingSnapshots`: the restore
 *    evicts no restore point), stops at the first refused write and puts
 *    every key it touched back, byte for byte.
 *
 * Outside the plan, nothing is read for writing: the open house, restore
 * points, kept versions and recovery copies are never in it, nor the
 * career (#1025), the mode, the save's mode stamp and the parked mode
 * houses (#1036): the mode follows the house on screen.
 */

/** The storage a plan reads and a commit writes. */
export type ReplaceStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

/** One key's change: `null` is "absent". */
export interface ReplaceOp {
  key: string;
  before: string | null;
  after: string | null;
}

/** What a plan changes, counted for the question and the notice. */
export interface ReplaceChanges {
  libraryAdded: number;
  libraryReplaced: number;
  /** Listed saved layouts the plan deletes. */
  libraryDeleted: number;
  /** House blobs deleted that no listed entry names (an unreadable entry, or none). */
  libraryUnlisted: number;
  /** Received houses before and after, unreadable ones included; null when the board doesn't change. */
  received: { before: number; after: number } | null;
  /** Custom sets before and after, unreadable ones included; null when they don't change. */
  customSets: { before: number; after: number } | null;
  settings: number;
}

export interface ReplacePlan {
  /** In the order a commit applies them: deletes, then shrinking writes, then growing ones. */
  ops: ReplaceOp[];
  /** Every key in the plan's reach as it was planned: the commit refuses if any of it changed. */
  scope: ReadonlyMap<string, string>;
  changes: ReplaceChanges;
  /**
   * What the backup holds that a Replace leaves out: what the caps leave out,
   * and the career (#1025) and the other mode's house (#1036), which a
   * Replace never touches.
   */
  skipped: { received: string[]; customSets: number; career: boolean; modeHouses: number };
  /** Parts of the file that failed validation (a put-back has none). */
  invalid: number;
}

/** Whether `key` is one a Replace restore may write or delete. */
export function isReplaceScopeKey(key: string): boolean {
  return (
    key === LIBRARY_INDEX_KEY ||
    libraryHouseSlot(key) !== null ||
    key === PASTEBOARD_STORAGE_KEY ||
    key === CUSTOM_SETS_STORAGE_KEY ||
    REPLACE_SETTINGS_KEYS.includes(key)
  );
}

/** Every key in reach, with its value. */
function readScope(storage: ReplaceStore): Map<string, string> {
  const scope = new Map<string, string>();
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key !== null && isReplaceScopeKey(key)) keys.push(key);
  }
  for (const key of keys.sort()) {
    const value = storage.getItem(key);
    if (value !== null) scope.set(key, value);
  }
  return scope;
}

/** A store that holds one value, for reading a stored text with its own module's reader. */
function oneKey(key: string, text: string | null): { getItem(k: string): string | null; setItem(): void } {
  return {
    getItem: (k) => (k === key ? text : null),
    setItem: () => {
      throw new Error('read only');
    },
  };
}

function parseJson(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function sameHouse(a: RoomLayout, b: RoomLayout): boolean {
  // An image inline on one side and named by ref on the other is one (#936).
  return sameLayoutContent(comparablePlanImage(a), comparablePlanImage(b));
}

function totalItems(layout: RoomLayout): number {
  return layout.floors.reduce((sum, floor) => sum + floor.items.length, 0);
}

function boardCount(text: string | null): number {
  const store = oneKey(PASTEBOARD_STORAGE_KEY, text);
  return listReceivedLayouts({ storage: store }).length + countUnreadableReceivedLayouts({ storage: store });
}

/** The board's houses as content, or null when anything on it can't be read. */
function boardSignature(text: string | null): string | null {
  const store = oneKey(PASTEBOARD_STORAGE_KEY, text);
  if (countUnreadableReceivedLayouts({ storage: store }) > 0) return null;
  return JSON.stringify(
    listReceivedLayouts({ storage: store })
      .map(({ name, receivedAt, layout }) => JSON.stringify([name, receivedAt, layout]))
      .sort()
  );
}

function setsCount(text: string | null): number {
  const store = oneKey(CUSTOM_SETS_STORAGE_KEY, text);
  return listCustomSets({ storage: store }).length + countUnreadableCustomSets({ storage: store });
}

function setsSignature(text: string | null): string | null {
  const store = oneKey(CUSTOM_SETS_STORAGE_KEY, text);
  if (countUnreadableCustomSets({ storage: store }) > 0) return null;
  return JSON.stringify(
    listCustomSets({ storage: store })
      .map((set) => JSON.stringify(set))
      .sort()
  );
}

interface TargetHouse {
  slot: string;
  entry: Record<string, unknown>;
  layout: RoomLayout;
}

/**
 * The library the backup holds, as keys: one blob per house and one index.
 * A house whose stored blob already holds it keeps that blob, and an index
 * that lists the same entries keeps its text, so replacing a browser with
 * its own backup changes nothing.
 */
function libraryTarget(
  backup: ParsedBackup,
  current: RoomLayout,
  scope: ReadonlyMap<string, string>,
  compact: (layout: RoomLayout) => RoomLayout,
  now: number
): Map<string, string | null> {
  const target = new Map<string, string | null>();
  const houses: TargetHouse[] = [];
  const used = new Set<string>();
  const beforeIndex = parseLibraryIndex(scope.get(LIBRARY_INDEX_KEY) ?? null);

  const add = (stored: RoomLayout, layout: RoomLayout, wanted: string, savedAt: number, rename: boolean): void => {
    const base = wanted.trim() || layout.name || 'Untitled';
    // Like `freeLibraryName`: the backup's open house is saved as "name (backup)".
    const candidate = (n: number): string => (rename || n > 0 ? `${base} (backup${n <= 1 ? '' : ` ${n}`})` : base);
    let n = rename ? 1 : 0;
    let name = candidate(n);
    while (used.has(librarySlotId(name))) {
      n += 1;
      name = candidate(n);
    }
    const slot = librarySlotId(name);
    used.add(slot);
    const shown = capText(name, MAX_NAME_LENGTH);
    const key = houseKey(slot);
    const existing = scope.get(key) ?? null;
    const existingHouse = parseStoredLayout(parseJson(existing));
    const named: RoomLayout = { ...layout, name: shown };
    const blob =
      existing !== null && existingHouse !== null && sameHouse(existingHouse, named)
        ? existing
        : JSON.stringify(compact({ ...stored, name: shown }));
    target.set(key, blob);
    const listed = beforeIndex.raw.get(slot);
    const entry: Record<string, unknown> = {
      id: slot,
      name: shown,
      savedAt,
      itemCount: totalItems(layout),
      floorCount: layout.floors.length,
      ...(BUILD_VERSION ? { savedBy: BUILD_VERSION } : {}),
    };
    // The stored entry, when it already says the same: its `savedBy` and any
    // field this version doesn't know stay.
    const same =
      listed !== undefined &&
      blob === existing &&
      listed.name === entry.name &&
      listed.savedAt === entry.savedAt &&
      listed.itemCount === entry.itemCount &&
      listed.floorCount === entry.floorCount;
    houses.push({ slot, entry: same ? listed : entry, layout: named });
  };

  for (const entry of backup.library) add(entry.stored, entry.layout, entry.name, entry.savedAt, false);
  const house = backup.house;
  const unnamed = (layout: RoomLayout): RoomLayout => ({ ...layout, name: '' });
  if (
    house &&
    !isUntouched(house) &&
    // Both through the schema, as a stored house is.
    !sameHouse(house, parseStoredLayout(JSON.parse(JSON.stringify(current))) ?? current) &&
    !houses.some((held) => sameHouse(unnamed(held.layout), unnamed(house)))
  ) {
    add(house, house, house.name || 'Untitled', now, true);
  }

  if (houses.length === 0) return target;
  // The stored index, when it lists exactly these entries and nothing it can't list.
  const signature = (entries: readonly unknown[]): string => entries.map((entry) => JSON.stringify(entry)).sort().join('\n');
  const wanted = houses.map((held) => held.entry);
  const before = scope.get(LIBRARY_INDEX_KEY);
  const keepIndex =
    before !== undefined &&
    beforeIndex.unreadable.length === 0 &&
    signature(beforeIndex.entries.map((entry) => ({ ...beforeIndex.raw.get(entry.id), ...entry }))) === signature(wanted);
  target.set(
    LIBRARY_INDEX_KEY,
    keepIndex ? before : JSON.stringify({ ...beforeIndex.rest, entries: [...wanted].sort((a, b) => Number(b.savedAt) - Number(a.savedAt)) })
  );
  return target;
}

function houseKey(slot: string): string {
  return `${LIBRARY_KEY_PREFIX}${slot}`;
}

/**
 * The ops that take `scope` to `target`. A key in reach that `target` doesn't
 * name is deleted, unless `keep` says it stays as it is.
 */
function opsToward(
  scope: ReadonlyMap<string, string>,
  target: ReadonlyMap<string, string | null>,
  keep: (key: string) => boolean = () => false
): ReplaceOp[] {
  const ops: ReplaceOp[] = [];
  const keys = new Set<string>([...scope.keys(), ...target.keys()]);
  for (const key of [...keys].sort()) {
    const before = scope.get(key) ?? null;
    const after = target.has(key) ? (target.get(key) ?? null) : keep(key) ? before : null;
    if (before !== after) ops.push({ key, before, after });
  }
  // Deletes free room first; then writes that shrink, then those that grow.
  const rank = (op: ReplaceOp): number =>
    op.after === null ? 0 : op.before !== null && op.after.length <= op.before.length ? 1 : 2;
  return ops.sort((a, b) => rank(a) - rank(b));
}

function countChanges(ops: readonly ReplaceOp[], scope: ReadonlyMap<string, string>): ReplaceChanges {
  const changes: ReplaceChanges = {
    libraryAdded: 0,
    libraryReplaced: 0,
    libraryDeleted: 0,
    libraryUnlisted: 0,
    received: null,
    customSets: null,
    settings: 0,
  };
  const indexOp = ops.find((op) => op.key === LIBRARY_INDEX_KEY);
  const beforeIndex = parseLibraryIndex(scope.get(LIBRARY_INDEX_KEY) ?? null);
  const afterIndex = indexOp ? parseLibraryIndex(indexOp.after) : beforeIndex;
  const listedBefore = new Set(beforeIndex.entries.map((entry) => entry.id));
  const entryText = (index: typeof beforeIndex, id: string): string | null => {
    const entry = index.entries.find((candidate) => candidate.id === id);
    return entry ? JSON.stringify({ ...index.raw.get(id), ...entry }) : null;
  };
  const blobOps = new Map<string, ReplaceOp>();
  for (const op of ops) {
    const slot = libraryHouseSlot(op.key);
    if (slot !== null) blobOps.set(slot, op);
  }
  // A house changes when its blob does, or when its listed entry does.
  const slots = new Set<string>([...blobOps.keys(), ...listedBefore, ...afterIndex.entries.map((entry) => entry.id)]);
  for (const slot of slots) {
    const op = blobOps.get(slot);
    if (!op && entryText(beforeIndex, slot) === entryText(afterIndex, slot)) continue;
    const key = houseKey(slot);
    const before = op ? op.before : (scope.get(key) ?? null);
    const after = op ? op.after : before;
    if (before === null && after === null) continue; // an entry with no house: nothing held
    if (before === null) changes.libraryAdded += 1;
    else if (after === null) {
      if (listedBefore.has(slot)) changes.libraryDeleted += 1;
      else changes.libraryUnlisted += 1;
    } else changes.libraryReplaced += 1;
  }
  for (const op of ops) {
    if (op.key === PASTEBOARD_STORAGE_KEY) changes.received = { before: boardCount(op.before), after: boardCount(op.after) };
    else if (op.key === CUSTOM_SETS_STORAGE_KEY) changes.customSets = { before: setsCount(op.before), after: setsCount(op.after) };
    else if (REPLACE_SETTINGS_KEYS.includes(op.key)) changes.settings += 1;
  }
  return changes;
}

export interface PlanReplaceOptions {
  /** How a library blob stores its floor-plan image; `compactPlanImage` by default, like a library save. */
  compact?: (layout: RoomLayout) => RoomLayout;
  now?: number;
}

/**
 * The plan that makes this browser's saved layouts, received houses, custom
 * sets and settings match `backup`. The backup's open house joins the library
 * as "name (backup)", like a Merge restore, unless it is `current` (the open
 * house) or already among them. Pure: it only reads `storage`.
 */
export function planReplace(backup: ParsedBackup, current: RoomLayout, storage: ReplaceStore, opts: PlanReplaceOptions = {}): ReplacePlan {
  const scope = readScope(storage);
  const target = libraryTarget(backup, current, scope, opts.compact ?? compactPlanImage, opts.now ?? Date.now());

  const board = replacementBoard(backup.received);
  const boardBefore = scope.get(PASTEBOARD_STORAGE_KEY) ?? null;
  const sameBoard = boardBefore !== null && board.text !== null && boardSignature(boardBefore) === boardSignature(board.text);
  target.set(PASTEBOARD_STORAGE_KEY, sameBoard ? boardBefore : board.text);

  const sets = replacementSets(backup.customSets);
  const setsBefore = scope.get(CUSTOM_SETS_STORAGE_KEY) ?? null;
  const sameSets = setsBefore !== null && sets.text !== null && setsSignature(setsBefore) === setsSignature(sets.text);
  target.set(CUSTOM_SETS_STORAGE_KEY, sameSets ? setsBefore : sets.text);

  for (const key of REPLACE_SETTINGS_KEYS) target.set(key, backup.settings[key] ?? null);

  const ops = opsToward(scope, target);
  return {
    ops,
    scope,
    changes: countChanges(ops, scope),
    skipped: { received: board.skipped, customSets: sets.skipped, career: backup.career !== undefined, modeHouses: backup.modeHouses.length },
    invalid: backup.invalid,
  };
}

/**
 * A short fingerprint of a stored value (#707): its length and two FNV-1a
 * hashes; null (absent) has its own. Not cryptographic: it tells whether a
 * key still holds what a plan found there, or what it wrote.
 */
export function valueDigest(value: string | null): string {
  if (value === null) return 'absent';
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ value.length;
  for (let i = 0; i < value.length; i += 1) {
    const c = value.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995);
  }
  return `${value.length}:${(a >>> 0).toString(36)}:${(b >>> 0).toString(36)}`;
}

/** What a safety copy says about itself, without its values: small, read on every look. */
export interface RecoveryMeta {
  id: string;
  takenAt: number;
  /** What it puts back: a Replace restore, or a put-back of one. */
  kind: 'replace' | 'put-back';
  /** Set once its restore is known to have changed storage. */
  committed: boolean;
  /** Each key the plan changes: `[key, digest before, digest after]`. */
  changes: [string, string, string][];
  /** Keys in reach the plan left as they were. */
  untouched: string[];
}

/** A safety copy (#707): what it says about itself, and every changed key's value before. */
export interface ReplaceRecoveryRecord extends Omit<RecoveryMeta, 'committed'> {
  /** `[key, value before]`; null when the plan created the key. */
  entries: [string, string | null][];
}

export function recoveryRecordFor(plan: ReplacePlan, kind: ReplaceRecoveryRecord['kind'], now: number = Date.now()): ReplaceRecoveryRecord {
  const changed = new Set(plan.ops.map((op) => op.key));
  return {
    id: `${String(Math.max(0, Math.floor(now))).padStart(15, '0')}-${Math.random().toString(36).slice(2, 8) || '0'}`,
    takenAt: now,
    kind,
    changes: plan.ops.map((op) => [op.key, valueDigest(op.before), valueDigest(op.after)]),
    entries: plan.ops.map((op) => [op.key, op.before]),
    untouched: [...plan.scope.keys()].filter((key) => !changed.has(key)),
  };
}

export function metaOf(record: ReplaceRecoveryRecord, committed = false): RecoveryMeta {
  return { id: record.id, takenAt: record.takenAt, kind: record.kind, committed, changes: record.changes, untouched: record.untouched };
}

/** All of a record's values together: more than any browser's localStorage holds. */
export const MAX_RECOVERY_RECORD_CHARS = 2 * MAX_STORAGE_ENTRY_CHARS;

/** The id form `recoveryRecordFor` writes. */
const RECORD_ID = /^\d{1,16}-[a-z0-9]{1,8}$/;

/** A copy's own description, read back from storage; null when it isn't one. Values aren't read. */
export function parseRecoveryMeta(value: unknown): RecoveryMeta | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== 'string' || !RECORD_ID.test(v.id)) return null;
  if (typeof v.takenAt !== 'number' || !Number.isFinite(v.takenAt) || v.takenAt < 0) return null;
  if (v.kind !== 'replace' && v.kind !== 'put-back') return null;
  if (typeof v.committed !== 'boolean' || !Array.isArray(v.changes) || !Array.isArray(v.untouched)) return null;
  const changes: [string, string, string][] = [];
  const seen = new Set<string>();
  for (const change of v.changes as unknown[]) {
    if (!Array.isArray(change) || change.length !== 3) return null;
    const [key, before, after] = change as unknown[];
    if (typeof key !== 'string' || !isReplaceScopeKey(key) || seen.has(key)) return null;
    if (typeof before !== 'string' || typeof after !== 'string' || before.length > 64 || after.length > 64) return null;
    seen.add(key);
    changes.push([key, before, after]);
  }
  const untouched: string[] = [];
  for (const key of v.untouched as unknown[]) {
    if (typeof key !== 'string' || !isReplaceScopeKey(key) || seen.has(key)) return null;
    untouched.push(key);
  }
  return { id: v.id, takenAt: v.takenAt, kind: v.kind, committed: v.committed, changes, untouched };
}

/**
 * A copy's values, read back for a put-back, checked against its own
 * description: the same keys in the same order, each value within the caps
 * and matching the digest taken when the copy was made. Any string is a
 * value it may hold: it was in this browser's storage. Null when it doesn't
 * hold together.
 */
export function parseRecoveryRecord(meta: RecoveryMeta, entriesValue: unknown): ReplaceRecoveryRecord | null {
  if (!Array.isArray(entriesValue) || entriesValue.length !== meta.changes.length) return null;
  const entries: [string, string | null][] = [];
  let total = 0;
  for (let i = 0; i < entriesValue.length; i += 1) {
    const entry = entriesValue[i] as unknown;
    const change = meta.changes[i];
    if (!change || !Array.isArray(entry) || entry.length !== 2) return null;
    const [key, before] = entry as unknown[];
    if (key !== change[0]) return null;
    if (before !== null && (typeof before !== 'string' || before.length > MAX_STORAGE_ENTRY_CHARS)) return null;
    total += key.length + (before?.length ?? 0);
    if (total > MAX_RECOVERY_RECORD_CHARS) return null;
    if (valueDigest(before) !== change[1]) return null;
    entries.push([key, before]);
  }
  return { id: meta.id, takenAt: meta.takenAt, kind: meta.kind, changes: meta.changes, untouched: meta.untouched, entries };
}

/**
 * Whether a copy's restore ran, read from storage itself (#707): its
 * committed mark landed, or some key it changes holds the value the restore
 * wrote (its digest after, unlike before). A tab that died before the mark
 * keeps its Undo that way. Any other difference is an ordinary edit since,
 * which says nothing: a copy whose restore never ran stays never-ran however
 * the house is edited after.
 */
export function copyRan(meta: RecoveryMeta, storage: Pick<Storage, 'getItem'>): boolean {
  if (meta.committed) return true;
  return meta.changes.some(([key, before, after]) => {
    if (after === before) return false;
    try {
      return valueDigest(storage.getItem(key)) === after;
    } catch {
      return false;
    }
  });
}

/** The first day a copy can have been taken: this feature didn't exist before. */
export const FIRST_COPY_AT = Date.UTC(2026, 10, 1);
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whether a copy may be offered: it changes something, and was taken while
 * this feature existed and not more than a day ahead of this clock.
 */
export function plausibleCopy(meta: RecoveryMeta, now: number = Date.now()): boolean {
  return meta.changes.length > 0 && meta.takenAt >= FIRST_COPY_AT && meta.takenAt <= now + DAY_MS;
}

/** The copy Storage & backup offers to put back: the newest plausible one whose restore ran. */
export function offeredCopy(metas: readonly RecoveryMeta[], storage: Pick<Storage, 'getItem'>, now: number = Date.now()): RecoveryMeta | null {
  for (let i = metas.length - 1; i >= 0; i -= 1) {
    const meta = metas[i];
    if (meta && plausibleCopy(meta, now) && copyRan(meta, storage)) return meta;
  }
  return null;
}

/** How long a copy whose restore hasn't run may be a restore in progress, in another tab. */
export const COPY_IN_PROGRESS_MS = 60_000;

/**
 * The copies a prune removes (`metas` oldest first): those whose restore
 * never ran (once no longer possibly in progress), and every copy that ran
 * but the newest `keep`. `protect` is never removed.
 */
export function copiesToPrune(
  metas: readonly RecoveryMeta[],
  storage: Pick<Storage, 'getItem'>,
  keep: number,
  protect: string | null,
  now: number = Date.now()
): string[] {
  // A copy that changes nothing is never one to keep.
  const empty = metas.filter((meta) => meta.id !== protect && meta.changes.length === 0);
  const ran = metas.filter((meta) => meta.changes.length > 0 && copyRan(meta, storage));
  const excess = Math.max(0, ran.length - keep);
  const old = ran.filter((meta) => meta.id !== protect).slice(0, excess);
  const neverRan = metas.filter(
    (meta) => meta.id !== protect && meta.changes.length > 0 && !copyRan(meta, storage) && Math.abs(now - meta.takenAt) > COPY_IN_PROGRESS_MS
  );
  return [...empty, ...neverRan, ...old].map((meta) => meta.id);
}

/**
 * The plan that puts back what `record` holds: every key it names goes back
 * to its value then, keys it left alone stay as they are now, and any other
 * key in reach (made since) is deleted. It gets its own recovery copy first,
 * so nothing made since is lost either.
 */
export function planPutBack(record: ReplaceRecoveryRecord, storage: ReplaceStore): ReplacePlan {
  const scope = readScope(storage);
  const untouched = new Set(record.untouched);
  const ops = opsToward(scope, new Map(record.entries), (key) => untouched.has(key));
  return {
    ops,
    scope,
    changes: countChanges(ops, scope),
    skipped: { received: [], customSets: 0, career: false, modeHouses: 0 },
    invalid: 0,
  };
}

/**
 * Whether two plans are the same plan: every key in reach held the same
 * value when each was made, and each writes and deletes the same. The
 * question and the commit must agree on more than counts: a version another
 * tab wrote during the question is a different version to delete.
 */
export function samePlan(a: ReplacePlan, b: ReplacePlan): boolean {
  if (a.scope.size !== b.scope.size || a.ops.length !== b.ops.length) return false;
  for (const [key, value] of a.scope) if (b.scope.get(key) !== value) return false;
  return a.ops.every((op, i) => {
    const other = b.ops[i];
    return other !== undefined && other.key === op.key && other.before === op.before && other.after === op.after;
  });
}

export type CommitFailure = 'changed' | 'autosave-room' | StorageErrorKind;

export type CommitOutcome =
  | { ok: true }
  /** `restored`: every key the commit touched holds its old value again, byte for byte. */
  | { ok: false; reason: CommitFailure; restored: boolean };

export interface CommitOptions {
  /**
   * The open house: a plan that grows storage must leave its autosave the
   * room a library save would (#565). Without it, no room check.
   */
  current?: RoomLayout;
  /** The room check; `keepRoomShortfall` by default. */
  roomShortfall?: (layout: RoomLayout, storage: ReplaceStore) => 'autosave-room' | null;
}

function holdsPlanned(plan: ReplacePlan, storage: ReplaceStore): boolean {
  const now = readScope(storage);
  if (now.size !== plan.scope.size) return false;
  for (const [key, value] of plan.scope) if (now.get(key) !== value) return false;
  return true;
}

function write(storage: ReplaceStore, key: string, value: string | null): void {
  if (value === null) storage.removeItem(key);
  else storage.setItem(key, value);
}

/** Puts back the first `count` ops, newest first; true when every key holds its old value. */
function rollBack(plan: ReplacePlan, count: number, storage: ReplaceStore): boolean {
  for (let i = count - 1; i >= 0; i -= 1) {
    const op = plan.ops[i];
    if (!op) continue;
    try {
      write(storage, op.key, op.before);
    } catch {
      // Keep going: every other key still goes back.
    }
  }
  return plan.ops.every((op) => {
    try {
      return storage.getItem(op.key) === op.before;
    } catch {
      return false;
    }
  });
}

/**
 * Apply `plan` in one synchronous run. It refuses when storage no longer
 * holds what was planned (another tab, or an edit during the question);
 * stops at the first write the browser refuses; and, when the plan grows
 * storage, refuses when the open house would be left no room to autosave.
 * Every refusal after a write puts back each key it touched. Plain writes:
 * no restore point is evicted.
 */
export function commitPlan(plan: ReplacePlan, storage: ReplaceStore, opts: CommitOptions = {}): CommitOutcome {
  if (!holdsPlanned(plan, storage)) return { ok: false, reason: 'changed', restored: true };
  let applied = 0;
  try {
    for (const op of plan.ops) {
      write(storage, op.key, op.after);
      applied += 1;
    }
  } catch (error) {
    return { ok: false, reason: classifyStorageError(error), restored: rollBack(plan, applied, storage) };
  }
  const growth = plan.ops.reduce(
    (sum, op) => sum + (op.after === null ? -op.key.length : op.after.length) - (op.before === null ? -op.key.length : op.before.length),
    0
  );
  if (opts.current && growth > 0) {
    const check = opts.roomShortfall ?? ((layout: RoomLayout, target: ReplaceStore) => keepRoomShortfall(layout, 0, target as Storage));
    let shortfall: 'autosave-room' | null;
    try {
      shortfall = check(opts.current, storage);
    } catch {
      shortfall = 'autosave-room';
    }
    if (shortfall !== null) return { ok: false, reason: 'autosave-room', restored: rollBack(plan, applied, storage) };
  }
  return { ok: true };
}
