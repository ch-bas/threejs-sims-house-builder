import { saveRoomShortfall, type LibrarySaveFailure } from './library';
import { compactPlanImage } from './plan-image-ref';
import { safeGetItem } from './safe-storage';
import { localStorageOrNull } from './saved-house';
import { parseStoredLayout } from './schema';
import { classifyStorageError } from './storage-errors';
import { isTourSession } from './tour-session';
import { setItemEvictingSnapshots } from './version-history';
import type { RoomLayout } from './types';

/**
 * Design options (#1113): a house forked into Option A, B and C, to try a
 * wall knocked through against the wall kept. Every option of a house is a
 * whole layout of the same house id family (`layout.id`), so restore points
 * keep their cadence across a switch.
 *
 * The open house is always its set's `active` option: the main autosave is
 * its live copy, and its slot here is refreshed on every fork, switch and
 * backup, so it may lag behind the screen in between. Switching stores the
 * open option first and then loads the other: a whole-house load.
 *
 * Stored like library houses: one key, written through
 * `setItemEvictingSnapshots` (restore points give way), refused when the
 * open house would be left no room to autosave, images as a library copy
 * keeps them (`compactPlanImage`). Never written during a tour.
 */

/** The one key every house's options live under. */
export const DESIGN_OPTIONS_KEY = 'standalone-room-organizer-design-options';

export const OPTION_LETTERS = ['A', 'B', 'C'] as const;
export type OptionLetter = (typeof OPTION_LETTERS)[number];
/** Options per house: A, B and C. */
export const MAX_OPTIONS = OPTION_LETTERS.length;

export interface DesignOption {
  letter: OptionLetter;
  savedAt: number;
  /** The house as stored: validated by `parseStoredLayout`, written back as it is. */
  layout: unknown;
}

export interface OptionSet {
  houseId: string;
  active: OptionLetter;
  options: DesignOption[];
}

export interface OptionSummary {
  letter: OptionLetter;
  savedAt: number;
  /** The open house is this option. */
  active: boolean;
}

/** Why an option change didn't happen. */
export type OptionRefusal = 'tour' | 'no-id' | 'full' | 'missing' | LibrarySaveFailure;

export type OptionOutcome<T> = ({ ok: true } & T) | { ok: false; reason: OptionRefusal };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLetter(value: unknown): value is OptionLetter {
  return typeof value === 'string' && (OPTION_LETTERS as readonly string[]).includes(value);
}

/** One set as stored, or null when it can't be used. Options that don't load are left out. */
export function parseOptionSet(value: unknown): OptionSet | null {
  if (!isRecord(value) || typeof value.houseId !== 'string' || value.houseId === '' || !isLetter(value.active)) return null;
  if (!Array.isArray(value.options)) return null;
  const options: DesignOption[] = [];
  for (const candidate of value.options as unknown[]) {
    if (!isRecord(candidate) || !isLetter(candidate.letter)) continue;
    const savedAt = typeof candidate.savedAt === 'number' && Number.isFinite(candidate.savedAt) ? candidate.savedAt : 0;
    if (options.some((option) => option.letter === candidate.letter)) continue;
    if (!parseStoredLayout(candidate.layout)) continue;
    options.push({ letter: candidate.letter, savedAt, layout: candidate.layout });
  }
  if (options.length === 0) return null;
  options.sort((a, b) => OPTION_LETTERS.indexOf(a.letter) - OPTION_LETTERS.indexOf(b.letter));
  // The open option must be one of them; a set that lost it opens on its first.
  const active = options.some((option) => option.letter === value.active) ? value.active : options[0]!.letter;
  return { houseId: value.houseId, active, options };
}

/** Every usable set the stored text holds; anything unreadable reads as none. */
export function parseOptionSets(raw: string | null): OptionSet[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.sets)) return [];
  const sets: OptionSet[] = [];
  for (const candidate of parsed.sets as unknown[]) {
    const set = parseOptionSet(candidate);
    if (set && !sets.some((held) => held.houseId === set.houseId)) sets.push(set);
  }
  return sets;
}

function serialise(sets: readonly OptionSet[]): string {
  return JSON.stringify({ version: 1, sets });
}

const listeners = new Set<() => void>();

/** Calls `listener` after every change to the options in this tab. */
export function subscribeOptions(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyOptions(): void {
  for (const listener of [...listeners]) listener();
}

function storageOf(storage?: Storage): Storage | null {
  return storage ?? localStorageOrNull();
}

export function readOptionSets(storage?: Storage): OptionSet[] {
  const target = storageOf(storage);
  return target ? parseOptionSets(safeGetItem(DESIGN_OPTIONS_KEY, target)) : [];
}

/** The open house's set, or null when it has no options. */
export function optionSetOf(houseId: string | undefined, storage?: Storage): OptionSet | null {
  if (!houseId) return null;
  return readOptionSets(storage).find((set) => set.houseId === houseId) ?? null;
}

/** The open house's options, A to C; empty when it has none. */
export function listOptions(houseId: string | undefined, storage?: Storage): OptionSummary[] {
  const set = optionSetOf(houseId, storage);
  if (!set) return [];
  return set.options.map(({ letter, savedAt }) => ({ letter, savedAt, active: letter === set.active }));
}

/** The house as an option slot stores it: images as a library copy keeps them. */
function storedForm(layout: RoomLayout): RoomLayout {
  return compactPlanImage(layout);
}

/**
 * Write `sets` in place of what is stored, refused when the growth would
 * leave the open house `current` no room to autosave. Restore points give way.
 */
function writeSets(sets: readonly OptionSet[], current: RoomLayout, storage: Storage): LibrarySaveFailure | null {
  const before = safeGetItem(DESIGN_OPTIONS_KEY, storage);
  const text = serialise(sets.filter((set) => set.options.length > 0));
  const growth = text.length - (before === null ? -DESIGN_OPTIONS_KEY.length : before.length);
  const refusal = saveRoomShortfall(current, growth, storage);
  if (refusal !== null) return refusal;
  try {
    setItemEvictingSnapshots(storage, DESIGN_OPTIONS_KEY, text);
  } catch (error) {
    return classifyStorageError(error);
  }
  notifyOptions();
  return null;
}

/** The sets with `set` in place of the one of its house (or added). */
function withSet(sets: readonly OptionSet[], set: OptionSet): OptionSet[] {
  const others = sets.filter((held) => held.houseId !== set.houseId);
  return set.options.length > 0 ? [...others, set] : others;
}

/** `set` with the open option's slot holding `current`. */
function withLiveActive(set: OptionSet, current: RoomLayout, now: number): OptionSet {
  const live: DesignOption = { letter: set.active, savedAt: now, layout: storedForm(current) };
  const options = set.options.some((option) => option.letter === set.active)
    ? set.options.map((option) => (option.letter === set.active ? live : option))
    : [...set.options, live];
  return { ...set, options };
}

function guard(current: RoomLayout): OptionRefusal | null {
  if (isTourSession()) return 'tour';
  if (!current.id) return 'no-id';
  return null;
}

/**
 * "Make an option": the open house is stored as its option (A for a house
 * with none yet) and forked into the next free letter, which becomes the
 * open one. The house on screen doesn't change: the fork is the same house
 * until it is edited.
 */
export function makeOption(
  current: RoomLayout,
  opts: { storage?: Storage; now?: number } = {}
): OptionOutcome<{ letter: OptionLetter; created: OptionLetter[] }> {
  const refusal = guard(current);
  if (refusal !== null) return { ok: false, reason: refusal };
  const storage = storageOf(opts.storage);
  if (!storage) return { ok: false, reason: 'blocked' };
  const now = opts.now ?? Date.now();
  const sets = readOptionSets(storage);
  const held = sets.find((set) => set.houseId === current.id) ?? { houseId: current.id!, active: 'A' as const, options: [] };
  const created: OptionLetter[] = held.options.length === 0 ? [held.active] : [];
  const stored = withLiveActive(held, current, now);
  const letter = OPTION_LETTERS.find((candidate) => !stored.options.some((option) => option.letter === candidate));
  if (!letter) return { ok: false, reason: 'full' };
  const fork: OptionSet = {
    ...stored,
    active: letter,
    options: [...stored.options, { letter, savedAt: now, layout: storedForm(current) }].sort(
      (a, b) => OPTION_LETTERS.indexOf(a.letter) - OPTION_LETTERS.indexOf(b.letter)
    ),
  };
  const failure = writeSets(withSet(sets, fork), current, storage);
  if (failure !== null) return { ok: false, reason: failure };
  return { ok: true, letter, created: [...created, letter] };
}

/**
 * Switch the open house to option `letter`: the open option is stored
 * first, then `letter` becomes the open one. Returns the house to load,
 * which the caller loads as any whole house (restore point, history commit,
 * `applyLayout`, `markLayoutLoaded`). Nothing changes on a refusal.
 */
export function switchOption(
  current: RoomLayout,
  letter: OptionLetter,
  opts: { storage?: Storage; now?: number } = {}
): OptionOutcome<{ layout: RoomLayout }> {
  const refusal = guard(current);
  if (refusal !== null) return { ok: false, reason: refusal };
  const storage = storageOf(opts.storage);
  if (!storage) return { ok: false, reason: 'blocked' };
  const sets = readOptionSets(storage);
  const set = sets.find((held) => held.houseId === current.id);
  const target = set?.options.find((option) => option.letter === letter);
  const parsed = target ? parseStoredLayout(target.layout) : null;
  if (!set || !parsed || letter === set.active) return { ok: false, reason: 'missing' };
  const next: OptionSet = { ...withLiveActive(set, current, opts.now ?? Date.now()), active: letter };
  const failure = writeSets(withSet(sets, next), current, storage);
  if (failure !== null) return { ok: false, reason: failure };
  // The family's id, whatever the slot holds.
  return { ok: true, layout: { ...parsed, id: set.houseId } };
}

/**
 * Remove option `letter` of the open house. The open option can't be
 * removed (it is the house on screen); when only it is left, the house has
 * no options any more.
 */
export function deleteOption(current: RoomLayout, letter: OptionLetter, opts: { storage?: Storage } = {}): OptionOutcome<object> {
  const refusal = guard(current);
  if (refusal !== null) return { ok: false, reason: refusal };
  const storage = storageOf(opts.storage);
  if (!storage) return { ok: false, reason: 'blocked' };
  const sets = readOptionSets(storage);
  const set = sets.find((held) => held.houseId === current.id);
  if (!set || letter === set.active || !set.options.some((option) => option.letter === letter)) return { ok: false, reason: 'missing' };
  const options = set.options.filter((option) => option.letter !== letter);
  const next: OptionSet = { ...set, options: options.length === 1 && options[0]!.letter === set.active ? [] : options };
  const failure = writeSets(withSet(sets, next), current, storage);
  if (failure !== null) return { ok: false, reason: failure };
  return { ok: true };
}

/**
 * Option `letter` of the open house as it opens: the live house for the
 * open option, the stored one otherwise. Images by ref are not resolved.
 */
export function optionLayout(current: RoomLayout, letter: OptionLetter, storage?: Storage): RoomLayout | null {
  const set = optionSetOf(current.id, storage);
  if (!set) return null;
  if (letter === set.active) return current;
  const option = set.options.find((held) => held.letter === letter);
  const parsed = option ? parseStoredLayout(option.layout) : null;
  return parsed ? { ...parsed, id: set.houseId } : null;
}

// --- Backups (#620) ---

/**
 * Every set, as a backup carries it: the open house's set holds the house
 * on screen in its open option's slot, since the stored one may lag behind.
 */
export function readOptionSetsForBackup(current: RoomLayout | null, storage?: Storage, now: number = Date.now()): OptionSet[] {
  return readOptionSets(storage).map((set) => (current && current.id === set.houseId ? withLiveActive(set, current, now) : set));
}

/** A backup's sets, validated: what a restore may add, and how many entries were left out. */
export function parseBackupOptionSets(values: readonly unknown[]): { sets: OptionSet[]; invalid: number } {
  const sets: OptionSet[] = [];
  let invalid = 0;
  for (const value of values) {
    const set = parseOptionSet(value);
    if (!set || sets.some((held) => held.houseId === set.houseId)) invalid += 1;
    else sets.push(set);
  }
  return { sets, invalid };
}

/**
 * Add a backup's options (add-only): a house with no options here gains its
 * set whole, a house with some gains only the letters it lacks, and the open
 * option here stays the open one. `current` is the open house, whose
 * autosave room the write must leave. Returns how many options were added,
 * and how many were skipped for lack of room.
 */
export function importOptionSets(
  incoming: readonly OptionSet[],
  current: RoomLayout,
  opts: { storage?: Storage } = {}
): { added: number; skipped: number } {
  const storage = storageOf(opts.storage);
  if (!storage || isTourSession()) return { added: 0, skipped: incoming.reduce((sum, set) => sum + set.options.length, 0) };
  let sets = readOptionSets(storage);
  let added = 0;
  let skipped = 0;
  const now = Date.now();
  for (const file of incoming) {
    const held = sets.find((candidate) => candidate.houseId === file.houseId);
    // The open house of this family, with no options here, is none of the
    // file's: it joins as an option of its own and stays the open one, so a
    // switch never stores it over one the file brought.
    let set = file;
    if (!held && current.id === file.houseId) {
      const free = OPTION_LETTERS.find((letter) => !file.options.some((option) => option.letter === letter));
      if (!free) {
        skipped += file.options.length;
        continue;
      }
      set = withLiveActive({ ...file, active: free }, current, now);
    }
    const missing = held ? set.options.filter((option) => !held.options.some((have) => have.letter === option.letter)) : set.options;
    if (missing.length === 0) continue;
    const merged: OptionSet = held
      ? {
          ...held,
          options: [...held.options, ...missing].sort((a, b) => OPTION_LETTERS.indexOf(a.letter) - OPTION_LETTERS.indexOf(b.letter)),
        }
      : set;
    sets = withSet(sets, merged);
    added += missing.length - (set === file ? 0 : 1);
  }
  if (added === 0) return { added: 0, skipped };
  const failure = writeSets(sets, current, storage);
  // One write for them all: refused whole when there is no room.
  return failure === null ? { added, skipped } : { added: 0, skipped: skipped + added };
}
