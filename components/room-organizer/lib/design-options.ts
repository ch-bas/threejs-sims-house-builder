import { notify } from './editor-notices';
import { t } from './i18n';
import { saveRoomShortfall, type LibrarySaveFailure } from './library';
import { onMainSaved, saveLayout } from './persistence';
import { compactPlanImage, comparablePlanImage } from './plan-image-ref';
import { subscribeHouseReplacedBy } from './restore-point';
import { safeGetItem } from './safe-storage';
import { localStorageOrNull } from './saved-house';
import { parseStoredLayout } from './schema';
import { classifyStorageError } from './storage-errors';
import { isTourSession, subscribeTourPhase, tourPhase } from './tour-session';
import { setItemEvictingSnapshots } from './version-history';
import type { RoomLayout } from './types';
import type { VersionHistoryStore } from './version-history';

/**
 * Design options (#1113): a house forked into Option A, B and C, to try a
 * wall knocked through against the wall kept. Every option of a house is a
 * whole layout of the same house id family (`layout.id`), so restore points
 * keep their cadence across a switch.
 *
 * Attached: a set's `active` letter says the house on screen IS that option
 * (the main autosave is its live copy; its slot here is refreshed on every
 * fork, switch and backup). Only an option switch or a fork attaches. Any
 * other whole-house load (a restore point, a library copy, an import, a
 * kept tour copy, another mode's house) stores the attached option one last
 * time and lets go of it: every set is then unattached (`active: null`), and
 * the house on screen is written into no slot until it is kept as an option
 * of its own. So a same-id copy can never be stored over an option.
 *
 * A switch is committed with the main save (`commitOptionSwitch`): the
 * options are let go first, then the incoming house becomes the main save,
 * then its letter is attached. A crash at any point leaves no set attached to
 * the wrong house.
 *
 * Per tab (cross-tab, #1113 review): attaching stamps the set with this
 * tab's `token`. A tab treats a set as attached only while the stored token
 * is its own; another tab's switch or fork re-stamps it, and the stale tab
 * then is unattached (it stores its house nowhere and says so). A page
 * load claims a set only when the main save is that tab's attached copy:
 * every main save written while a set is attached here stamps the token
 * beside it (`DESIGN_OPTIONS_SAVED_KEY`), and any other main save clears
 * the stamp. A switch or a fork refuses while the main save isn't this
 * tab's (another tab saved over it), and asks before taking an option
 * another tab has open. A store written by a newer build is read-only.
 *
 * Stored like library houses: one key, written through
 * `setItemEvictingSnapshots` (restore points give way), refused when the
 * open house would be left no room to autosave, images as a library copy
 * keeps them (`compactPlanImage`). Unreadable entries are kept verbatim
 * (#348). Never written from a tour.
 */

/** The one key every house's options live under. */
export const DESIGN_OPTIONS_KEY = 'standalone-room-organizer-design-options';
/** Beside the main save: which set's attached copy it is, `{ houseId, token }`. */
export const DESIGN_OPTIONS_SAVED_KEY = 'standalone-room-organizer-design-options-saved';
/** The store's version this build writes; a higher one is read-only here. */
const STORE_VERSION = 1;

export const OPTION_LETTERS = ['A', 'B', 'C'] as const;
export type OptionLetter = (typeof OPTION_LETTERS)[number];
/** Options per house: A, B and C. */
export const MAX_OPTIONS = OPTION_LETTERS.length;

export interface DesignOption {
  letter: OptionLetter;
  /** When it was stored; null when the entry doesn't say. */
  savedAt: number | null;
  /** The house as stored: validated by `parseStoredLayout`, written back as it is. */
  layout: unknown;
  /** Fields this build doesn't know, written back as they were. */
  extra?: Record<string, unknown>;
}

export interface OptionSet {
  houseId: string;
  /** The option the house on screen is, or null when it is none of them. */
  active: OptionLetter | null;
  /** The tab that attached it (`active`): only that tab stores into its slot. */
  token?: string;
  options: DesignOption[];
  /** Option entries that don't load, kept verbatim (#348). */
  unreadable?: unknown[];
  /** Fields this build doesn't know, written back as they were. */
  extra?: Record<string, unknown>;
}

interface OptionsStore {
  sets: OptionSet[];
  /** Set entries that can't be read, kept verbatim (#348). */
  unreadable: unknown[];
  /** Top-level fields this build doesn't know. */
  extra: Record<string, unknown>;
  /** Written by a newer build: read here, never written. */
  newer: boolean;
}

export interface OptionSummary {
  letter: OptionLetter;
  savedAt: number | null;
  /** The open house is this option. */
  active: boolean;
}

/** Why an option change didn't happen. */
/** 'otherTab': another tab has the option open, or took it since; 'otherSave': another tab saved over the main save. */
export type OptionRefusal = 'tour' | 'no-id' | 'full' | 'missing' | 'opening' | 'unsaved' | 'newer' | 'otherTab' | 'otherSave' | LibrarySaveFailure;

export type OptionOutcome<T> = ({ ok: true } & T) | { ok: false; reason: OptionRefusal };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLetter(value: unknown): value is OptionLetter {
  return typeof value === 'string' && (OPTION_LETTERS as readonly string[]).includes(value);
}

const byLetter = (a: DesignOption, b: DesignOption): number => OPTION_LETTERS.indexOf(a.letter) - OPTION_LETTERS.indexOf(b.letter);

/** `record`'s fields but `known`, or nothing when there are none. */
function extraOf(record: Record<string, unknown>, known: readonly string[]): { extra?: Record<string, unknown> } {
  const extra = Object.fromEntries(Object.entries(record).filter(([key]) => !known.includes(key)));
  return Object.keys(extra).length > 0 ? { extra } : {};
}

/** One set as stored, or null when it can't be used. Options that don't load are kept aside, verbatim. */
export function parseOptionSet(value: unknown): OptionSet | null {
  if (!isRecord(value) || typeof value.houseId !== 'string' || value.houseId === '' || !Array.isArray(value.options)) return null;
  const options: DesignOption[] = [];
  const unreadable: unknown[] = [];
  for (const candidate of value.options as unknown[]) {
    if (
      !isRecord(candidate) ||
      !isLetter(candidate.letter) ||
      options.some((option) => option.letter === candidate.letter) ||
      !parseStoredLayout(candidate.layout)
    ) {
      unreadable.push(candidate);
      continue;
    }
    const savedAt = typeof candidate.savedAt === 'number' && Number.isFinite(candidate.savedAt) ? candidate.savedAt : null;
    options.push({ letter: candidate.letter, savedAt, layout: candidate.layout, ...extraOf(candidate, ['letter', 'savedAt', 'layout']) });
  }
  if (options.length === 0) return null;
  options.sort(byLetter);
  // Attached only to an option it holds.
  const active = isLetter(value.active) && options.some((option) => option.letter === value.active) ? value.active : null;
  const token = active !== null && typeof value.token === 'string' && value.token !== '' ? value.token : null;
  return {
    houseId: value.houseId,
    active,
    ...(token !== null ? { token } : {}),
    options,
    ...(unreadable.length > 0 ? { unreadable } : {}),
    ...extraOf(value, ['houseId', 'active', 'token', 'options']),
  };
}

function parseStore(raw: string | null): OptionsStore {
  const empty: OptionsStore = { sets: [], unreadable: [], extra: {}, newer: false };
  if (raw === null) return empty;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ...empty, unreadable: [raw] };
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.sets)) return { ...empty, unreadable: [parsed] };
  const store: OptionsStore = {
    sets: [],
    unreadable: Array.isArray(parsed.unreadable) ? [...(parsed.unreadable as unknown[])] : [],
    extra: extraOf(parsed, ['version', 'sets', 'unreadable']).extra ?? {},
    newer: typeof parsed.version === 'number' && parsed.version > STORE_VERSION,
  };
  for (const candidate of parsed.sets as unknown[]) {
    const set = parseOptionSet(candidate);
    if (set && !store.sets.some((held) => held.houseId === set.houseId)) store.sets.push(set);
    else store.unreadable.push(candidate);
  }
  return store;
}

/** Every usable set the stored text holds; anything unreadable reads as none. */
export function parseOptionSets(raw: string | null): OptionSet[] {
  return parseStore(raw).sets;
}

/** One option entry as stored: unknown fields kept. */
function storedOption({ extra, letter, savedAt, layout }: DesignOption): Record<string, unknown> {
  return { ...extra, letter, savedAt, layout };
}

/** One set as stored: unreadable entries and unknown fields kept verbatim. */
export function storedSet({ extra, houseId, active, token, options, unreadable }: OptionSet): Record<string, unknown> {
  return {
    ...extra,
    houseId,
    active,
    ...(token !== undefined ? { token } : {}),
    options: [...options.map(storedOption), ...(unreadable ?? [])],
  };
}

function serialise(store: OptionsStore): string {
  const sets = store.sets.filter((set) => set.options.length > 0 || (set.unreadable?.length ?? 0) > 0).map(storedSet);
  return JSON.stringify({
    ...store.extra,
    version: STORE_VERSION,
    sets,
    ...(store.unreadable.length > 0 ? { unreadable: store.unreadable } : {}),
  });
}

/** Letters an option set uses, an unreadable entry naming one included: none is reused. */
function lettersTaken(set: OptionSet): Set<OptionLetter> {
  const taken = new Set<OptionLetter>(set.options.map((option) => option.letter));
  for (const entry of set.unreadable ?? []) if (isRecord(entry) && isLetter(entry.letter)) taken.add(entry.letter);
  return taken;
}

function freeLetter(set: OptionSet, also: readonly OptionLetter[] = []): OptionLetter | null {
  const taken = lettersTaken(set);
  return OPTION_LETTERS.find((letter) => !taken.has(letter) && !also.includes(letter)) ?? null;
}

// --- This tab's attachments ---
const randomId = (): string => Math.random().toString(36).slice(2, 10);
let tabId = randomId();
let tokenCount = 0;
/** The token this tab stamped on each house's set when it attached. */
let tokens = new Map<string, string>();

function newToken(houseId: string): string {
  tokenCount += 1;
  const token = `${tabId}:${tokenCount}`;
  tokens.set(houseId, token);
  return token;
}

/** Whether this tab attached `set` and no other tab has since. */
function attachedHere(set: OptionSet): boolean {
  return set.active !== null && set.token !== undefined && set.token === tokens.get(set.houseId);
}

/** `set` attached by this tab to `letter`. */
function attach(set: OptionSet, letter: OptionLetter): OptionSet {
  return { ...set, active: letter, token: newToken(set.houseId) };
}

/** `set` let go: attached to nothing. */
function loosen(set: OptionSet): OptionSet {
  const { token: _gone, ...rest } = set;
  return { ...rest, active: null };
}

// --- The main save's attachment stamp ---
interface SavedStamp {
  houseId: string;
  token: string;
}

function readStamp(storage: VersionHistoryStore): SavedStamp | null {
  try {
    const value: unknown = JSON.parse(storage.getItem(DESIGN_OPTIONS_SAVED_KEY) ?? 'null');
    return isRecord(value) && typeof value.houseId === 'string' && typeof value.token === 'string'
      ? { houseId: value.houseId, token: value.token }
      : null;
  } catch {
    return null;
  }
}

/** Say which set's attached copy the main save is (null: none). Small, beside the main save. */
function writeStamp(storage: VersionHistoryStore, stamp: SavedStamp | null): void {
  const text = stamp ? JSON.stringify(stamp) : null;
  try {
    if (storage.getItem(DESIGN_OPTIONS_SAVED_KEY) === text) return;
    if (text === null) storage.removeItem?.(DESIGN_OPTIONS_SAVED_KEY);
    else storage.setItem(DESIGN_OPTIONS_SAVED_KEY, text);
  } catch {
    // No stamp: no page load claims the set, which is the safe side.
    try {
      storage.removeItem?.(DESIGN_OPTIONS_SAVED_KEY);
    } catch {
      /* nothing more to do */
    }
  }
}

/** Whether the main save is `set`'s attached copy, saved by this tab. */
function mainSaveIsOurs(set: OptionSet, storage: VersionHistoryStore): boolean {
  const stamp = readStamp(storage);
  return attachedHere(set) && stamp !== null && stamp.houseId === set.houseId && stamp.token === set.token;
}

// Every main save says whether it is an attached option's copy, this tab's.
onMainSaved((layout, storage) => {
  let set: OptionSet | undefined;
  try {
    set = parseStore(storage.getItem(DESIGN_OPTIONS_KEY)).sets.find((held) => held.houseId === layout.id);
  } catch {
    set = undefined;
  }
  writeStamp(storage, set && attachedHere(set) ? { houseId: set.houseId, token: set.token! } : null);
});

/** Another tab saved its house over the main save, and this tab hasn't taken it in yet. */
let otherTabSaved = false;

/** Told by the house loading (`remoteLayout`): while another tab's save waits, nothing attaches here. */
export function noteOtherTabSave(waiting: boolean): void {
  if (otherTabSaved === waiting) return;
  otherTabSaved = waiting;
  notifyOptions();
}

/** The letter another tab has open of this house, or null. Taking it over asks first. */
export function optionOpenElsewhere(houseId: string | undefined, storage?: Storage): OptionLetter | null {
  const set = optionSetOf(houseId, storage);
  return set && set.active !== null && !attachedHere(set) ? set.active : null;
}

const tabStores = new Map<string, { tabId: string; tokens: Map<string, string> }>();

/** Tests only: act as tab `name`, each with its own tokens. */
export function actAsTabForTests(name: string): void {
  const next = tabStores.get(name) ?? { tabId: randomId(), tokens: new Map<string, string>() };
  tabStores.set(name, next);
  tabId = next.tabId;
  tokens = next.tokens;
  otherTabSaved = false;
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

function readStore(storage: Storage): OptionsStore {
  return parseStore(safeGetItem(DESIGN_OPTIONS_KEY, storage));
}

export function readOptionSets(storage?: Storage): OptionSet[] {
  const target = storageOf(storage);
  return target ? readStore(target).sets : [];
}

/** The open house's set, or null when it has no options. */
export function optionSetOf(houseId: string | undefined, storage?: Storage): OptionSet | null {
  if (!houseId) return null;
  return readOptionSets(storage).find((set) => set.houseId === houseId) ?? null;
}

/** A house's options, A to C; empty when it has none. */
export function listOptions(houseId: string | undefined, storage?: Storage): OptionSummary[] {
  const set = optionSetOf(houseId, storage);
  if (!set) return [];
  const here = attachedHere(set);
  return set.options.map(({ letter, savedAt }) => ({ letter, savedAt, active: here && letter === set.active }));
}

/** Whether the house on screen is one of its options (false with none). */
export function isAttached(houseId: string | undefined, storage?: Storage): boolean {
  const set = optionSetOf(houseId, storage);
  return set !== null && attachedHere(set);
}

/** The letter "Make an option" would give, or null when the house has three. */
export function nextOptionLetter(houseId: string | undefined, storage?: Storage): OptionLetter | null {
  const set = optionSetOf(houseId, storage);
  if (!set) return 'B';
  return freeLetter(set);
}

/** The house as an option slot stores it: images as a library copy keeps them. */
function storedForm(layout: RoomLayout): RoomLayout {
  return compactPlanImage(layout);
}

/**
 * Write `store` in place of what is stored, refused when the growth would
 * leave the open house `current` no room to autosave (`null`: a write that
 * only lets go never grows enough to check). Restore points give way.
 */
function writeStore(store: OptionsStore, current: RoomLayout | null, storage: Storage): OptionRefusal | null {
  // A newer build's store: its fields and rules are unknown here.
  if (store.newer) return 'newer';
  const before = safeGetItem(DESIGN_OPTIONS_KEY, storage);
  const text = serialise(store);
  if (text === before) return null;
  const growth = text.length - (before === null ? -DESIGN_OPTIONS_KEY.length : before.length);
  const refusal = current ? saveRoomShortfall(current, growth, storage) : null;
  if (refusal !== null) return refusal;
  try {
    setItemEvictingSnapshots(storage, DESIGN_OPTIONS_KEY, text);
  } catch (error) {
    return classifyStorageError(error);
  }
  notifyOptions();
  return null;
}

/** The store with `set` in place of the one of its house (or added). */
function withSet(store: OptionsStore, set: OptionSet): OptionsStore {
  const others = store.sets.filter((held) => held.houseId !== set.houseId);
  // A set with only unreadable entries left keeps them (#348).
  const kept = set.options.length > 0 || (set.unreadable?.length ?? 0) > 0;
  return { ...store, sets: kept ? [...others, set] : others };
}

/** `set` with `letter`'s slot holding `layout`. */
function withSlot(set: OptionSet, letter: OptionLetter, layout: RoomLayout, now: number): OptionSet {
  const entry: DesignOption = { letter, savedAt: now, layout: storedForm(layout) };
  const options = set.options.some((option) => option.letter === letter)
    ? set.options.map((option) => (option.letter === letter ? entry : option))
    : [...set.options, entry].sort(byLetter);
  return { ...set, options };
}

/**
 * `set` with its attached option's slot holding `current`; unchanged unless
 * this tab attached it: a stale tab never stores over another tab's option.
 */
function withLiveActive(set: OptionSet, current: RoomLayout, now: number): OptionSet {
  return set.active === null || !attachedHere(set) ? set : withSlot(set, set.active, current, now);
}

function guard(current: RoomLayout): OptionRefusal | null {
  if (isTourSession()) return 'tour';
  if (!current.id) return 'no-id';
  return null;
}

/**
 * "Make an option". Attached: the open option is stored and forked into the
 * next free letter, which becomes the open one. Unattached (or a house with
 * no options): the house on screen is kept as the next free letter (A for a
 * house with none, then forked into B). The house on screen doesn't change.
 */
export function makeOption(
  current: RoomLayout,
  /** `takeOver`: asked, the player takes the option another tab has open (`optionOpenElsewhere`). */
  opts: { storage?: Storage; now?: number; takeOver?: boolean } = {}
): OptionOutcome<{ letter: OptionLetter; previous: OptionLetter | null }> {
  const refusal = guard(current);
  if (refusal !== null) return { ok: false, reason: refusal };
  const storage = storageOf(opts.storage);
  if (!storage) return { ok: false, reason: 'blocked' };
  // The main save holds another tab's house: this one isn't saved anywhere to fork.
  if (otherTabSaved) return { ok: false, reason: 'otherSave' };
  const now = opts.now ?? Date.now();
  const store = readStore(storage);
  const held = store.sets.find((set) => set.houseId === current.id);
  let next: OptionSet;
  let previous: OptionLetter | null;
  if (!held) {
    // A first option: the house as A, the fork as B.
    previous = 'A';
    next = attach(withSlot(withSlot({ houseId: current.id!, active: null, options: [] }, 'A', current, now), 'B', current, now), 'B');
  } else if (!attachedHere(held)) {
    // Another tab has one open: never taken unasked.
    if (held.active !== null && opts.takeOver !== true) return { ok: false, reason: 'otherTab' };
    // The house on screen joins as an option of its own.
    const letter = freeLetter(held);
    if (!letter) return { ok: false, reason: 'full' };
    previous = null;
    next = attach(withSlot(held, letter, current, now), letter);
  } else {
    // Another tab saved over this option's copy since: its work, not ours, is the main save.
    if (!mainSaveIsOurs(held, storage)) return { ok: false, reason: 'otherSave' };
    const letter = freeLetter(held);
    if (!letter) return { ok: false, reason: 'full' };
    previous = held.active;
    next = attach(withSlot(withLiveActive(held, current, now), letter, current, now), letter);
  }
  const failure = writeStore(withSet(store, next), current, storage);
  if (failure !== null) return { ok: false, reason: failure };
  // The main save is this house: now the attached option's copy.
  writeStamp(storage, { houseId: next.houseId, token: next.token! });
  return { ok: true, letter: next.active!, previous };
}

/** Is a switch storing right now? Its own restore point must not let go of the options. */
let switching = 0;

function saveRefusal(reason: string): OptionRefusal {
  if (reason === 'quota' || reason === 'blocked') return reason;
  if (reason === 'newer') return 'newer';
  return 'unsaved';
}

/**
 * Switch the open house to option `letter`, committed with the main save.
 * `incoming` is the option's house as it opens (its image in hand). In order:
 * the attached option is stored and every set let go; the incoming house
 * becomes the main save; then `letter` is attached. A refusal puts the
 * options back as they were. The caller has flushed the pending save, and
 * then loads `layout` as any whole house inside `duringSwitch`.
 */
export function commitOptionSwitch(
  current: RoomLayout,
  letter: OptionLetter,
  incoming: RoomLayout,
  /**
   * `expectAttached`: the tab showed the house as an option when asked; another tab changed that since → refused.
   * `takeOver`: asked, the player takes the option another tab has open (`optionOpenElsewhere`).
   */
  opts: { storage?: Storage; now?: number; expectAttached?: boolean; takeOver?: boolean } = {}
): OptionOutcome<{ layout: RoomLayout; attached: boolean }> {
  const refusal = guard(current);
  if (refusal !== null) return { ok: false, reason: refusal };
  const storage = storageOf(opts.storage);
  if (!storage) return { ok: false, reason: 'blocked' };
  const now = opts.now ?? Date.now();
  const before = safeGetItem(DESIGN_OPTIONS_KEY, storage);
  const store = readStore(storage);
  const set = store.sets.find((held) => held.houseId === current.id);
  if (!set || !set.options.some((option) => option.letter === letter)) return { ok: false, reason: 'missing' };
  const here = attachedHere(set);
  if (here && letter === set.active) return { ok: false, reason: 'missing' };
  // Read again right before the write: another tab attached since this one asked.
  if (opts.expectAttached === true && !here) return { ok: false, reason: 'otherTab' };
  // Another tab has one open: never taken unasked.
  if (!here && set.active !== null && opts.takeOver !== true) return { ok: false, reason: 'otherTab' };
  // Another tab saved over the main save: storing this tab's copy would put stale work over it.
  if (otherTabSaved || (here && !mainSaveIsOurs(set, storage))) return { ok: false, reason: 'otherSave' };
  const layout: RoomLayout = { ...incoming, id: set.houseId };

  // 1. The attached option stored, every set let go.
  // Only this tab's attachments: another tab's stay as they are.
  const loose: OptionsStore = {
    ...store,
    sets: store.sets.map((held) => (held === set ? loosen(withLiveActive(held, current, now)) : attachedHere(held) ? loosen(held) : held)),
  };
  // Room for the house that autosaves next: the incoming one, or the outgoing if larger.
  const roomFor = JSON.stringify(layout).length >= JSON.stringify(current).length ? layout : current;
  const stored = writeStore(loose, roomFor, storage);
  if (stored !== null) return { ok: false, reason: stored };
  // 2. The incoming house, as the main save.
  const saved = saveLayout(layout, storage);
  if (!saved.ok) {
    let restored = false;
    try {
      if (before === null) storage.removeItem(DESIGN_OPTIONS_KEY);
      else storage.setItem(DESIGN_OPTIONS_KEY, before);
      restored = true;
    } catch {
      // Below: attached again with a small write.
    }
    if (!restored && here) {
      // The live copy is stored in its slot by now: attach it again as it was, its token too.
      writeStore(
        { ...loose, sets: loose.sets.map((held) => (held.houseId === set.houseId ? { ...held, active: set.active, token: set.token! } : held)) },
        null,
        storage
      );
    }
    // The main save still holds the outgoing house: stamped as it was.
    if (here) writeStamp(storage, { houseId: set.houseId, token: set.token! });
    notifyOptions();
    return { ok: false, reason: saveRefusal(saved.reason) };
  }
  // 3. Attached to the option now on screen. Failing that, unattached is safe.
  const attachedSet = attach(loose.sets.find((held) => held.houseId === set.houseId)!, letter);
  const attached = writeStore({ ...loose, sets: loose.sets.map((held) => (held.houseId === set.houseId ? attachedSet : held)) }, null, storage) === null;
  if (attached) writeStamp(storage, { houseId: set.houseId, token: attachedSet.token! });
  return { ok: true, layout, attached };
}

/** Run the switch's own whole-house load (its restore point) without letting go of the options. */
export function duringSwitch<T>(run: () => T): T {
  switching += 1;
  try {
    return run();
  } finally {
    switching -= 1;
  }
}

/**
 * Any other whole-house load: the attached option (`outgoing`, the house
 * replaced) is stored one last time, where it fits, and every set lets go.
 */
export function letGoOfOptions(outgoing: RoomLayout | null, opts: { storage?: Storage; now?: number } = {}): void {
  const storage = storageOf(opts.storage);
  if (!storage) return;
  const store = readStore(storage);
  // This tab's attachments, and the replaced house's set whoever attached it:
  // the main save is about to hold another house (a kept tour copy, #722; a
  // house still opening, #936), so no tab may go on storing into it.
  const replaced = (set: OptionSet): boolean => outgoing !== null && set.houseId === outgoing.id && set.active !== null;
  if (!store.sets.some((set) => attachedHere(set) || replaced(set))) return;
  const now = opts.now ?? Date.now();
  const storing = outgoing !== null && store.sets.some((set) => set.houseId === outgoing.id && attachedHere(set));
  const loose = (stored: boolean): OptionsStore => ({
    ...store,
    sets: store.sets.map((set) =>
      !attachedHere(set) && !replaced(set) ? set : loosen(stored && outgoing && set.houseId === outgoing.id ? withLiveActive(set, outgoing, now) : set)
    ),
  });
  // Stored where it fits; let go in any case.
  if (storing && outgoing) {
    const failure = writeStore(loose(true), outgoing, storage);
    if (failure === null) return;
    const letter = store.sets.find((set) => set.houseId === outgoing.id)!.active!;
    // The load's own restore point (taken right after) holds the work.
    notify(t('options.letGoNotStored', { letter }), 'error');
  }
  writeStore(loose(false), null, storage);
}

/**
 * A page load claims the sets attached to the house it opens on (the main
 * save, `openedHouseId`): this tab now shows the saved option, and a tab
 * that loaded earlier is stale from here on. Never during a tour.
 */
export function claimOnLoad(openedHouseId: string | null, opts: { storage?: Storage } = {}): void {
  if (openedHouseId === null || tourPhase() === 'touring') return;
  const storage = storageOf(opts.storage);
  if (!storage) return;
  const store = readStore(storage);
  const set = store.sets.find((held) => held.houseId === openedHouseId);
  if (!set || set.active === null || attachedHere(set)) return;
  // Only the attached option's own copy: a main save some other load wrote
  // (a kept tour copy, another tab's house) is none of the options.
  const stamp = readStamp(storage);
  if (!stamp || stamp.houseId !== set.houseId || stamp.token !== set.token) return;
  const claimed = attach(set, set.active);
  if (writeStore(withSet(store, claimed), null, storage) === null) writeStamp(storage, { houseId: set.houseId, token: claimed.token! });
}

// Every whole-house load but a switch's own lets go (`snapshotBeforeReplace`).
// A toured house kept (#722) is such a load too: its restore point runs while
// the tour still shows, so the tour phase doesn't hold it back.
subscribeHouseReplacedBy((outgoing) => {
  if (switching > 0) return;
  letGoOfOptions(outgoing);
});
// Belt and braces: a tour copy kept is never one of the options.
subscribeTourPhase(() => {
  if (tourPhase() === 'kept') letGoOfOptions(null);
});

/**
 * Remove option `letter` of the open house. The attached option can't be
 * removed (it is the house on screen).
 */
export function deleteOption(current: RoomLayout, letter: OptionLetter, opts: { storage?: Storage } = {}): OptionOutcome<object> {
  const refusal = guard(current);
  if (refusal !== null) return { ok: false, reason: refusal };
  const storage = storageOf(opts.storage);
  if (!storage) return { ok: false, reason: 'blocked' };
  const store = readStore(storage);
  const set = store.sets.find((held) => held.houseId === current.id);
  if (!set || letter === set.active || !set.options.some((option) => option.letter === letter)) return { ok: false, reason: 'missing' };
  const options = set.options.filter((option) => option.letter !== letter);
  // An attached option alone is no choice any more: the house has none.
  const next: OptionSet = { ...set, options: options.length === 1 && options[0]!.letter === set.active && !set.unreadable ? [] : options };
  const failure = writeStore(withSet(store, next), null, storage);
  if (failure !== null) return { ok: false, reason: failure };
  return { ok: true };
}

/**
 * Option `letter` of the open house as it opens: the live house for the
 * attached option, the stored one otherwise. Images by ref are not resolved.
 */
export function optionLayout(current: RoomLayout, letter: OptionLetter, storage?: Storage): RoomLayout | null {
  const set = optionSetOf(current.id, storage);
  if (!set) return null;
  if (letter === set.active && attachedHere(set)) return current;
  const option = set.options.find((held) => held.letter === letter);
  const parsed = option ? parseStoredLayout(option.layout) : null;
  return parsed ? { ...parsed, id: set.houseId } : null;
}

// --- Backups (#620) ---

/**
 * Every set, as a backup carries it (stored form: unreadable entries and
 * unknown fields verbatim): the slot of the option attached here holds the
 * house on screen, since the stored one may lag behind.
 */
export function readOptionSetsForBackup(current: RoomLayout | null, storage?: Storage, now: number = Date.now()): Record<string, unknown>[] {
  return readOptionSets(storage).map((set) => storedSet(current && current.id === set.houseId ? withLiveActive(set, current, now) : set));
}

/** A backup's sets, validated: what a restore may add, and how many entries were left out. */
export function parseBackupOptionSets(values: readonly unknown[]): { sets: OptionSet[]; invalid: number } {
  const sets: OptionSet[] = [];
  let invalid = 0;
  for (const value of values) {
    const set = parseOptionSet(value);
    if (!set || sets.some((held) => held.houseId === set.houseId)) {
      invalid += 1;
      continue;
    }
    invalid += set.unreadable?.length ?? 0;
    const { unreadable: _left, ...readable } = set;
    sets.push(readable);
  }
  return { sets, invalid };
}

export interface ImportedOptions {
  added: number;
  /** Already here, the same house in the same letter: neither added nor skipped. */
  alreadyHere: number;
  /** Their letter holds another house here: left out, never stored over it. */
  letterTaken: number;
  /** Left out because storage had no room (or refused). */
  noRoom: number;
  /** Left out because a tour is showing: a tour writes nothing. */
  inTour: number;
}

function sameStored(a: unknown, b: unknown): boolean {
  const left = parseStoredLayout(a);
  const right = parseStoredLayout(b);
  return left !== null && right !== null && JSON.stringify(comparablePlanImage(left)) === JSON.stringify(comparablePlanImage(right));
}

/**
 * Add a backup's options (add-only): a house with no options here gains its
 * set whole, unattached (the house on screen is known to be none of them); a
 * house with some gains only the letters it lacks, and keeps what it is
 * attached to. `current` is the open house, whose autosave room the write
 * must leave.
 */
export function importOptionSets(incoming: readonly OptionSet[], current: RoomLayout, opts: { storage?: Storage } = {}): ImportedOptions {
  const report: ImportedOptions = { added: 0, alreadyHere: 0, letterTaken: 0, noRoom: 0, inTour: 0 };
  const total = incoming.reduce((sum, set) => sum + set.options.length, 0);
  if (isTourSession()) return { ...report, inTour: total };
  const storage = storageOf(opts.storage);
  if (!storage) return { ...report, noRoom: total };
  let store = readStore(storage);
  // Stored as a slot stores a house: an image already in the image store by ref.
  const stored = (option: DesignOption): DesignOption => {
    const house = parseStoredLayout(option.layout);
    return house ? { ...option, layout: storedForm(house) } : option;
  };
  for (const file of incoming) {
    const held = store.sets.find((candidate) => candidate.houseId === file.houseId);
    if (!held) {
      // Never attached: no token.
      store = withSet(store, { houseId: file.houseId, active: null, options: file.options.map(stored).sort(byLetter) });
      report.added += file.options.length;
      continue;
    }
    const taken = lettersTaken(held);
    const missing: DesignOption[] = [];
    for (const option of file.options) {
      if (!taken.has(option.letter)) missing.push(stored(option));
      else if (sameStored(held.options.find((have) => have.letter === option.letter)?.layout, option.layout)) report.alreadyHere += 1;
      else report.letterTaken += 1;
    }
    if (missing.length === 0) continue;
    store = withSet(store, { ...held, options: [...held.options, ...missing].sort(byLetter) });
    report.added += missing.length;
  }
  if (report.added === 0) return report;
  // One write for them all: refused whole when there is no room.
  if (writeStore(store, current, storage) !== null) return { ...report, noRoom: report.noRoom + report.added, added: 0 };
  return report;
}
