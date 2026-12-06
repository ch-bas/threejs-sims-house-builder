/**
 * The career save (#1025): money, reputation and the finished commissions,
 * in a storage record of its own, never part of a house.
 *
 * - Validated on every read, like a house through lib/schema.ts: a record
 *   that isn't one reads as a fresh career, a history entry that isn't one
 *   is left out. A record from a newer version is shown but never written
 *   over; an unreadable one is copied aside before the first write over it.
 * - Storage-full safe: written through `setItemEvictingSnapshots`, so it
 *   outranks restore points (they give way, oldest first) but never evicts
 *   kept versions or the open house's save, and a write that grows the
 *   record is refused when it would leave the house's autosave less than
 *   its headroom, the library's rule (#565).
 * - Never written during a share-link tour (#722): the visitor's storage is
 *   untouched until they keep a copy.
 * - Other tabs see a change through the `storage` event.
 * - Carried by backups (lib/backup.ts, add-only: `mergeCareer`).
 */
import { STORAGE_KEY } from '../constants';
import { t } from '../i18n';
import { withHouseId } from '../ids';
import { INITIAL_LAYOUT } from '../initial-layout';
import {
  deleteNamedLayout,
  keepRoomShortfall,
  layoutSlugExists,
  librarySaveFailureMessage,
  librarySlotId,
  listSavedLayouts,
  loadNamedLayout,
  saveNamedLayout,
  type LibrarySaveFailure,
} from '../library';
import { parseLayoutJson } from '../persistence';
import { localStorageOrNull } from '../saved-house';
import { MAX_NAME_LENGTH, capText, parseStoredLayout } from '../schema';
import { classifyStorageError } from '../storage-errors';
import { isTourSession } from '../tour-session';
import { setItemEvictingSnapshots } from '../version-history';
import { getAppMode } from './app-mode';
import { levelFor } from './levels';
import { lockedText, typeLockedLevel } from './unlocks';
import type { RoomLayout } from '../types';
import type { CareerState, Commission, CommissionRef, FinishedCommission, MoveInResult } from './types';

export const CAREER_STORAGE_KEY = 'standalone-room-organizer-career';
/**
 * Where an unreadable career record is copied before the first write over
 * it: this key, then `-2` … up to `MAX_UNREADABLE_COPIES`, oldest first; a
 * new copy past that pushes out the oldest, never another copy's slot.
 */
export const CAREER_UNREADABLE_KEY = `${CAREER_STORAGE_KEY}-unreadable`;
export const MAX_UNREADABLE_COPIES = 5;

/** Ceilings no honest career reaches: a forged record past them isn't one. */
export const MAX_CAREER_MONEY = 1e12;
export const MAX_PAID = 1e9;
export const MAX_REPUTATION = 1e6;

/** Newest finished commissions kept in the history; money and reputation keep the rest. */
export const MAX_CAREER_HISTORY = 200;

export const EMPTY_CAREER: CareerState = { version: 1, money: 0, reputation: 0, history: [] };

/** Pay per star: the fee times this (#1025). */
export const STAR_PAY: Readonly<Record<1 | 2 | 3, number>> = { 1: 0.4, 2: 0.75, 3: 1 };
/** Reputation per star: a 1-star hand-over costs reputation (#1025). */
export const STAR_REPUTATION: Readonly<Record<1 | 2 | 3, number>> = { 1: -10, 2: 10, 3: 20 };
/** Share of the unspent budget paid as a bonus, up to half the fee. */
export const LEFTOVER_BONUS_RATE = 0.1;
/**
 * The leftover bonus by stars: savings count only on a house the client
 * likes, so an empty plot (all budget left, one star) pays the 1-star fee alone.
 */
export const STAR_BONUS: Readonly<Record<1 | 2 | 3, number>> = { 1: 0, 2: 0.5, 3: 1 };

const MAX_ID_CHARS = 200;
/** Re-rolls of one offer set no honest career makes (#1137). */
const MAX_OFFER_ROUND = 1e6;
const MAX_LEVEL = 99;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function idText(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && value.length <= MAX_ID_CHARS;
}

function isStars(value: unknown): value is 1 | 2 | 3 {
  return value === 1 || value === 2 || value === 3;
}

/** A stored commission ref, or null. */
export function parseCommissionRef(value: unknown): CommissionRef | null {
  if (!isRecord(value)) return null;
  const { id, seed, level, daily, quick, startedAt } = value;
  if (!idText(id) || !finite(seed) || !Number.isInteger(seed) || !finite(startedAt)) return null;
  if (!finite(level) || !Number.isInteger(level) || level < 1 || level > MAX_LEVEL) return null;
  if (daily !== undefined && (typeof daily !== 'string' || !DATE.test(daily))) return null;
  if (quick !== undefined && quick !== true) return null;
  return {
    id,
    seed,
    level,
    ...(daily !== undefined ? { daily } : {}),
    ...(quick === true ? { quick: true as const } : {}),
    startedAt,
  };
}

/** A stored history entry, or null. */
export function parseFinishedCommission(value: unknown): FinishedCommission | null {
  if (!isRecord(value)) return null;
  const ref = parseCommissionRef(value.ref);
  const { stars, score, paid, reputationDelta, libraryId, finishedAt, houseId } = value;
  if (!ref || !isStars(stars) || !finite(score) || score < 0 || score > 100) return null;
  if (!finite(paid) || paid < 0 || paid > MAX_PAID || !finite(finishedAt)) return null;
  // The change a hand-over of these stars can make: never more, nor the wrong way.
  const most = STAR_REPUTATION[stars];
  if (!finite(reputationDelta) || reputationDelta < Math.min(0, most) || reputationDelta > Math.max(0, most)) return null;
  if (typeof libraryId !== 'string' || libraryId.length > MAX_ID_CHARS) return null;
  if (houseId !== undefined && !idText(houseId)) return null;
  return { ref, stars, score, paid, reputationDelta, libraryId, ...(houseId !== undefined ? { houseId } : {}), finishedAt };
}

/**
 * A career record of any version, read as this version's shape, or null
 * when it isn't one. `newer`: written by a later version, which this one
 * must not write over.
 */
function readCareerValue(value: unknown): { state: CareerState; newer: boolean } | null {
  if (!isRecord(value) || !finite(value.version) || !Number.isInteger(value.version) || value.version < 1) return null;
  const { money, reputation, history, daily, offers } = value;
  if (!finite(money) || money < 0 || money > MAX_CAREER_MONEY || !Array.isArray(history)) return null;
  if (!finite(reputation) || reputation < 0 || reputation > MAX_REPUTATION) return null;
  const entries: FinishedCommission[] = [];
  const seen = new Set<string>();
  for (const candidate of history as unknown[]) {
    const entry = parseFinishedCommission(candidate);
    if (!entry || seen.has(finishedKey(entry.ref))) continue;
    seen.add(finishedKey(entry.ref));
    entries.push(entry);
  }
  const offerRound =
    isRecord(offers) && finite(offers.seed) && Number.isInteger(offers.seed) &&
    finite(offers.round) && Number.isInteger(offers.round) && offers.round >= 0 && offers.round <= MAX_OFFER_ROUND
      ? { seed: offers.seed, round: offers.round }
      : null;
  const streak =
    isRecord(daily) && typeof daily.lastDate === 'string' && DATE.test(daily.lastDate) &&
    finite(daily.streak) && Number.isInteger(daily.streak) && daily.streak >= 0
      ? { lastDate: daily.lastDate, streak: daily.streak }
      : null;
  return {
    state: {
      version: 1,
      money,
      reputation,
      history: entries.slice(-MAX_CAREER_HISTORY),
      ...(streak ? { daily: streak } : {}),
      ...(offerRound ? { offers: offerRound } : {}),
    },
    newer: value.version > 1,
  };
}

/** A stored career record of this version, or null when it isn't one. */
export function parseCareer(value: unknown): CareerState | null {
  const read = readCareerValue(value);
  return read && !read.newer ? read.state : null;
}

/** One finished commission's identity: the same brief started at the same moment. */
function finishedKey(ref: CommissionRef): string {
  return `${ref.id}\u0000${ref.startedAt}`;
}

/** Whether the career has anything in it worth keeping. */
export function isEmptyCareer(state: CareerState): boolean {
  return state.history.length === 0 && state.money === 0 && state.reputation === 0 && !state.daily;
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------

interface StoredCareer {
  raw: string | null;
  state: CareerState;
  /** `newer`: a later version's record; `unreadable`: something stored that isn't a career. */
  status: 'empty' | 'ok' | 'newer' | 'unreadable';
}

function readStored(storage: Storage | null): StoredCareer {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(CAREER_STORAGE_KEY) ?? null;
  } catch {
    raw = null;
  }
  if (raw === null) return { raw, state: EMPTY_CAREER, status: 'empty' };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { raw, state: EMPTY_CAREER, status: 'unreadable' };
  }
  const read = readCareerValue(json);
  if (!read) return { raw, state: EMPTY_CAREER, status: 'unreadable' };
  return { raw, state: read.state, status: read.newer ? 'newer' : 'ok' };
}

/** The last read, so an unchanged record gives back the same object (useSyncExternalStore). */
let cache: { storage: Storage | null; read: StoredCareer } | null = null;

function cachedRead(storage: Storage | null): StoredCareer {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(CAREER_STORAGE_KEY) ?? null;
  } catch {
    raw = null;
  }
  if (cache && cache.storage === storage && cache.read.raw === raw) return cache.read;
  const read = readStored(storage);
  cache = { storage, read };
  return read;
}

export interface CareerStorageOptions {
  /** Storage override for tests; defaults to `window.localStorage`. */
  storage?: Storage;
}

function storageOf(options: CareerStorageOptions): Storage | null {
  return options.storage ?? localStorageOrNull();
}

/**
 * The stored career, or a fresh one. Never writes. The same object while
 * the record is unchanged.
 */
export function loadCareer(options: CareerStorageOptions = {}): CareerState {
  return cachedRead(storageOf(options)).state;
}

/** Why the last `saveCareer` refused, for the message (null after a write). */
export type CareerSaveFailure = 'touring' | 'newer' | 'invalid' | 'autosave-room' | 'quota' | 'blocked';

let lastFailure: CareerSaveFailure | null = null;

/** Why the last career write was refused, or null when it was stored. */
export function lastCareerSaveFailure(): CareerSaveFailure | null {
  return lastFailure;
}

export interface SaveCareerOptions extends CareerStorageOptions {
  /** The open house, for the autosave's headroom; the stored one when omitted. */
  house?: RoomLayout;
}

/** Store the career; false when storage refused it (`lastCareerSaveFailure` says why). */
export function saveCareer(state: CareerState, options: SaveCareerOptions = {}): boolean {
  lastFailure = writeCareer(state, options);
  if (lastFailure === null) notifyCareer();
  return lastFailure === null;
}

function writeCareer(state: CareerState, options: SaveCareerOptions): CareerSaveFailure | null {
  // The visitor's storage is not ours to write while they tour a link (#722).
  if (isTourSession()) return 'touring';
  const storage = storageOf(options);
  if (!storage) return 'blocked';
  // Only what reads back: a caller's stray fields never reach storage.
  const valid = sanitized(state);
  if (!valid) return 'invalid';
  const json = JSON.stringify(valid);
  const stored = readStored(storage);
  if (stored.raw === json) return null;
  if (stored.status === 'newer') return 'newer';
  const copyAside = stored.status === 'unreadable' && stored.raw !== null && !unreadableCopies(storage).includes(stored.raw);
  // Room for the copy while the old record still stands, and for the end state.
  const copyChars = copyAside && stored.raw !== null ? CAREER_UNREADABLE_KEY.length + 3 + stored.raw.length : 0;
  const final = copyChars + json.length - (stored.raw === null ? -CAREER_STORAGE_KEY.length : stored.raw.length);
  const growth = Math.max(copyChars, final);
  const house = options.house ?? storedHouse(storage);
  if (growth > 0 && house && keepRoomShortfall(house, growth, storage) !== null) return 'autosave-room';
  if (copyAside && stored.raw !== null) {
    // Kept aside, never lost: a write over it waits until the copy is stored.
    try {
      keepUnreadableCopy(storage, stored.raw);
    } catch {
      return 'quota';
    }
  }
  try {
    setItemEvictingSnapshots(storage, CAREER_STORAGE_KEY, json);
  } catch (error) {
    return classifyStorageError(error) === 'quota' ? 'quota' : 'blocked';
  }
  return null;
}

/** The state as it would read back, or null when it isn't a career. */
function sanitized(state: CareerState): CareerState | null {
  try {
    return parseCareer(JSON.parse(JSON.stringify(state)) as unknown);
  } catch {
    return null;
  }
}

function unreadableKey(slot: number): string {
  return slot === 1 ? CAREER_UNREADABLE_KEY : `${CAREER_UNREADABLE_KEY}-${slot}`;
}

/** The unreadable records kept aside, oldest first. */
export function unreadableCopies(storage: Storage | null = localStorageOrNull()): string[] {
  const copies: string[] = [];
  for (let slot = 1; slot <= MAX_UNREADABLE_COPIES; slot += 1) {
    let raw: string | null = null;
    try {
      raw = storage?.getItem(unreadableKey(slot)) ?? null;
    } catch {
      raw = null;
    }
    if (raw !== null) copies.push(raw);
  }
  return copies;
}

function keepUnreadableCopy(storage: Storage, raw: string): void {
  const copies = unreadableCopies(storage);
  if (copies.length < MAX_UNREADABLE_COPIES) {
    setItemEvictingSnapshots(storage, unreadableKey(copies.length + 1), raw);
    return;
  }
  // The ring is full: the oldest goes, the rest move down one, the new one last.
  const next = [...copies.slice(1), raw];
  next.forEach((copy, index) => setItemEvictingSnapshots(storage, unreadableKey(index + 1), copy));
}

function storedHouse(storage: Storage): RoomLayout | null {
  let raw: string | null = null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  return raw === null ? null : parseLayoutJson(raw);
}

/**
 * Read the stored career afresh, change it, store it: another tab's write
 * since this one last read is never lost. The stored result, or null when
 * the write was refused (nothing changed then).
 */
export function updateCareer(change: (state: CareerState) => CareerState, options: SaveCareerOptions = {}): CareerState | null {
  const before = readStored(storageOf(options)).state;
  const after = change(before);
  if (after === before) {
    lastFailure = null;
    return before;
  }
  // What is stored is what reads back: the caller sees exactly that.
  return saveCareer(after, options) ? sanitized(after) : null;
}

// ---------------------------------------------------------------------------
// Change signal: this tab, and other tabs through the `storage` event
// ---------------------------------------------------------------------------

const listeners = new Set<() => void>();
let detachStorageEvent: (() => void) | null = null;

/**
 * A listener that throws must not undo a write already made (the hand-over
 * would lose its house while keeping the pay): its error is raised on its
 * own, after the others ran.
 */
function notifyCareer(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch (error) {
      queueMicrotask(() => {
        throw error;
      });
    }
  }
}

/** Subscribe to career changes (other tabs too). */
export function subscribeCareer(listener: () => void): () => void {
  listeners.add(listener);
  if (!detachStorageEvent && typeof window !== 'undefined') {
    const onStorage = (event: StorageEvent): void => {
      // `key` null: storage was cleared.
      if (event.key === null || event.key === CAREER_STORAGE_KEY) notifyCareer();
    };
    window.addEventListener('storage', onStorage);
    detachStorageEvent = () => window.removeEventListener('storage', onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && detachStorageEvent) {
      detachStorageEvent();
      detachStorageEvent = null;
    }
  };
}

// ---------------------------------------------------------------------------
// Settling a hand-over
// ---------------------------------------------------------------------------

export interface Pay {
  /** The fee scaled by stars. */
  readonly fee: number;
  /** The leftover-budget bonus. */
  readonly bonus: number;
  readonly paid: number;
}

/**
 * What a hand-over pays: the fee by stars (0.4 / 0.75 / 1), plus a tenth of
 * the unspent budget, up to half the fee, scaled by stars (0 / 0.5 / 1).
 */
export function payFor(commission: Commission, result: MoveInResult): Pay {
  // An unlivable house earns nothing, so an empty plot can't be farmed.
  if (result.dealbreaker === true) return { fee: 0, bonus: 0, paid: 0 };
  const feeBase = nonNegative(commission.fee);
  const stars = isStars(result.stars) ? result.stars : 1;
  const fee = Math.round(feeBase * STAR_PAY[stars]);
  const leftover = Math.min(nonNegative(result.leftover), nonNegative(commission.budget));
  const bonus = Math.round(Math.min(leftover * LEFTOVER_BONUS_RATE, feeBase / 2) * STAR_BONUS[stars]);
  return { fee, bonus, paid: fee + bonus };
}

/** A finite amount of at least zero; anything else counts as nothing. */
function nonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** Whether the history already holds this commission (a second hand-over pays nothing). */
export function hasFinished(state: CareerState, ref: CommissionRef): boolean {
  const key = finishedKey(ref);
  return state.history.some((entry) => finishedKey(entry.ref) === key);
}

/**
 * Whether the history holds a commission with this id, whenever it was
 * started: a commission is paid once, so a hand-over of a copy, or of the
 * same brief started again (a new `startedAt`), is refused.
 */
export function hasFinishedId(state: CareerState, id: string): boolean {
  return state.history.some((entry) => entry.ref.id === id);
}

/**
 * The history entry a hand-over makes, or null when it couldn't be stored
 * as one (a ref or result that doesn't validate, pay past the ceilings):
 * such a hand-over pays nothing.
 */
function finishedEntry(state: CareerState, commission: Commission, ref: CommissionRef, result: MoveInResult, libraryId: string, at: number, houseId?: string): FinishedCommission | null {
  if (!isStars(result.stars) || !finite(result.score) || !finite(result.leftover)) return null;
  if (result.dealbreaker !== undefined && result.dealbreaker !== true) return null;
  if (!finite(commission.fee) || !finite(commission.budget)) return null;
  const { paid } = payFor(commission, result);
  if (state.money + paid > MAX_CAREER_MONEY) return null;
  // A dealbreaker counts as a 1-star hand-over, whatever the score: the
  // 1-star penalty, which may drop the level but never goes below zero.
  const stars = result.dealbreaker === true ? 1 : result.stars;
  const reputation = Math.min(MAX_REPUTATION, Math.max(0, state.reputation + STAR_REPUTATION[stars]));
  return parseFinishedCommission({
    ref,
    stars,
    score: Math.min(100, Math.max(0, Math.round(result.score))),
    paid,
    reputationDelta: reputation - state.reputation,
    libraryId,
    ...(houseId !== undefined ? { houseId } : {}),
    finishedAt: at,
  });
}

/**
 * The career after a hand-over: pay, reputation, history (pure). The same
 * state for a repeat, and for a hand-over that doesn't validate.
 * `houseId`: the id of the house handed over (K4 addition, optional).
 */
export function settle(state: CareerState, commission: Commission, ref: CommissionRef, result: MoveInResult, libraryId: string, at: number, houseId?: string): CareerState {
  if (hasFinished(state, ref) || hasFinishedId(state, ref.id)) return state;
  const entry = finishedEntry(state, commission, ref, result, libraryId, at, houseId);
  if (!entry) return state;
  return {
    ...state,
    money: state.money + entry.paid,
    reputation: state.reputation + entry.reputationDelta,
    history: [...state.history, entry].slice(-MAX_CAREER_HISTORY),
  };
}

// ---------------------------------------------------------------------------
// Hand-over: the house to the library, then the career
// ---------------------------------------------------------------------------

export type FinishOutcome =
  | { ok: true; state: CareerState; entry: FinishedCommission; libraryId: string; pay: Pay; levelBefore: number; levelAfter: number }
  | { ok: false; reason: 'already' }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'library'; failure: LibrarySaveFailure }
  | { ok: false; reason: 'career'; failure: CareerSaveFailure };

export interface FinishInput {
  /** The house handed over, as on screen (carrying its `commission`). */
  readonly layout: RoomLayout;
  readonly commission: Commission;
  readonly ref: CommissionRef;
  readonly result: MoveInResult;
  /** The library name to save it under; a free one is found when taken. */
  readonly name: string;
  readonly at?: number;
}

/**
 * A library name nobody uses yet: `name`, then `name (2)`, `name (3)`…
 * `reserved`: slots that must not be reused either (those the career's
 * history names, whose house may since have been deleted).
 */
export function freeLibraryName(name: string, reserved: ReadonlySet<string> = new Set()): string {
  const base = capText(name.trim() || 'Untitled', MAX_NAME_LENGTH - 8);
  const free = (candidate: string): boolean => !layoutSlugExists(candidate) && !reserved.has(librarySlotId(candidate));
  if (free(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base} (${n})`;
    if (free(candidate)) return candidate;
  }
}

/**
 * Hand a commission over (#1025): the house is saved as its own library
 * entry (never over the free-build house, never over another entry, never in
 * a slot the history already names), then the career is paid. Both or
 * neither, for every failure, a throw included: the new library entry is
 * taken back out. A commission whose id is already in the history (however
 * it was started), or a hand-over whose
 * entry wouldn't validate, pays nothing and saves nothing. Refused in a
 * share-link tour.
 */
export function finishCommission(input: FinishInput, options: SaveCareerOptions = {}): FinishOutcome {
  const { commission, ref, result } = input;
  const at = input.at ?? Date.now();
  if (isTourSession()) return { ok: false, reason: 'career', failure: 'touring' };
  const stored = readStored(storageOf(options));
  if (stored.status === 'newer') return { ok: false, reason: 'career', failure: 'newer' };
  const before = stored.state;
  // Paid once per commission id: a copy, or the brief started again, is refused (no startedAt replay).
  if (hasFinishedId(before, ref.id)) return { ok: false, reason: 'already' };
  // A house always has an id (#479); it names this one in the history.
  const layout = withHouseId(input.layout);
  const houseId = layout.id ?? '';
  // Checked before anything is written: an entry that can't be stored pays nothing.
  if (!finite(at) || !finishedEntry(before, commission, ref, result, '', at, houseId)) return { ok: false, reason: 'invalid' };
  const reserved = new Set(before.history.map((entry) => entry.libraryId));
  let libraryId: string | null = null;
  let done = false;
  try {
    const saved = saveNamedLayout(layout, freeLibraryName(input.name, reserved), { savedAt: at });
    if (!saved.ok) return { ok: false, reason: 'library', failure: saved.reason };
    const id = saved.entry.id;
    libraryId = id;
    const state = updateCareer((current) => settle(current, commission, ref, result, id, at, houseId), {
      ...options,
      house: options.house ?? layout,
    });
    if (state === null) return { ok: false, reason: 'career', failure: lastCareerSaveFailure() ?? 'quota' };
    const entry = state.history.find((candidate) => finishedKey(candidate.ref) === finishedKey(ref));
    // Another tab handed it over first: this copy is a duplicate.
    if (!entry || entry.libraryId !== id) return { ok: false, reason: 'already' };
    // Paid and recorded: from here on nothing may take the house back out.
    done = true;
    return {
      ok: true,
      state,
      entry,
      libraryId: id,
      pay: payFor(commission, result),
      levelBefore: levelFor(before.reputation).level,
      levelAfter: levelFor(state.reputation).level,
    };
  } finally {
    if (!done && libraryId !== null) deleteNamedLayout(libraryId);
  }
}

/** What to tell the player about a hand-over that wasn't recorded, in the language shown. */
export function finishFailureMessage(outcome: Extract<FinishOutcome, { ok: false }>, layout?: RoomLayout): string {
  switch (outcome.reason) {
    case 'already':
      return t('careerProgress.alreadyHandedOver');
    case 'invalid':
      return t('careerProgress.invalidCareer');
    case 'library':
      return librarySaveFailureMessage(outcome.failure, layout);
    case 'career':
      return careerSaveFailureMessage(outcome.failure);
  }
}

/** Why the career couldn't be stored, in the language shown. */
export function careerSaveFailureMessage(failure: CareerSaveFailure): string {
  switch (failure) {
    case 'touring':
      return t('careerProgress.notWhileTouring');
    case 'newer':
      return t('careerProgress.newerCareer');
    case 'invalid':
      return t('careerProgress.invalidCareer');
    case 'autosave-room':
    case 'quota':
      return t('careerProgress.noRoom');
    case 'blocked':
      return t('careerProgress.storageBlocked');
  }
}

// ---------------------------------------------------------------------------
// Finding a finished house again
// ---------------------------------------------------------------------------

/** Whether a stored house is the one a history entry handed over. */
function isFinishedHouse(house: RoomLayout, entry: FinishedCommission): boolean {
  if (entry.houseId !== undefined && house.id !== entry.houseId) return false;
  const brief = parseCommissionRef((house as RoomLayout & { commission?: unknown }).commission);
  if (brief !== null) return brief.id === entry.ref.id && brief.startedAt === entry.ref.startedAt;
  // A house without its brief stands for the finished one only while saved
  // houses can't carry a brief at all (before #1022's schema field): once
  // they can, a brief-less house with the same id is a later edit, not it.
  return entry.houseId === undefined || !housesCarryBriefs();
}

let briefsKept: boolean | null = null;

/** Whether the house schema keeps `commission` (#1022), asked once. */
function housesCarryBriefs(): boolean {
  if (briefsKept === null) {
    const probe = parseStoredLayout({ ...INITIAL_LAYOUT, commission: { id: 'c-1-1', seed: 1, level: 1, startedAt: 1 } });
    briefsKept = probe !== null && (probe as RoomLayout & { commission?: unknown }).commission !== undefined;
  }
  return briefsKept;
}

/**
 * The library slot that holds each finished house, by `finishedKey`, or
 * null when it is gone: its own slot while that still holds this house,
 * else (a backup restored it under another name) the one library house
 * that is it. A row whose house can't be told apart says it's gone. Each
 * stored house is read at most once.
 */
export function resolveFinishedHouses(history: readonly FinishedCommission[]): ReadonlyMap<string, string | null> {
  const resolved = new Map<string, string | null>();
  const houses = new Map<string, RoomLayout | null>();
  const read = (id: string): RoomLayout | null => {
    if (!houses.has(id)) houses.set(id, loadNamedLayout(id));
    return houses.get(id) ?? null;
  };
  let listed: string[] | null = null;
  for (const entry of history) {
    const own = read(entry.libraryId);
    if (own && isFinishedHouse(own, entry)) {
      resolved.set(finishedKey(entry.ref), entry.libraryId);
      continue;
    }
    // Legacy rows without a house id can't be found anywhere else.
    if (entry.houseId === undefined) {
      resolved.set(finishedKey(entry.ref), null);
      continue;
    }
    listed ??= listSavedLayouts().map((saved) => saved.id);
    const matches = listed.filter((id) => {
      const house = read(id);
      return house !== null && isFinishedHouse(house, entry);
    });
    resolved.set(finishedKey(entry.ref), matches.length === 1 ? (matches[0] ?? null) : null);
  }
  return resolved;
}

/** The key `resolveFinishedHouses` files an entry under. */
export function finishedHouseKey(entry: FinishedCommission): string {
  return finishedKey(entry.ref);
}

// ---------------------------------------------------------------------------
// Re-rolling the offers (#1133, #1137): the one thing career money buys
// ---------------------------------------------------------------------------

/** Re-rolls of each offer set that cost nothing. */
export const FREE_REROLLS = 1;
/** What each re-roll past the free ones costs, from the career's money. */
export const REROLL_FEE = 250;

/** How often the offer set of `seed` was re-rolled: 0 for a set not re-rolled yet. */
export function offersRound(state: CareerState, seed: number): number {
  return state.offers?.seed === seed ? state.offers.round : 0;
}

/** What the next re-roll of the offer set of `seed` costs. */
export function rerollPrice(state: CareerState, seed: number): number {
  return offersRound(state, seed) < FREE_REROLLS ? 0 : REROLL_FEE;
}

/**
 * The seed the offers of round `round` of the set of `seed` are made from:
 * the set's own seed first, then a mix of both, so no round of one set
 * lands on another set's clients (the base seeds sit a few apart, #1137).
 * Kept under 2^29, as `offersFor` multiplies it.
 */
export function offerSetSeed(seed: number, round: number): number {
  if (round <= 0) return seed;
  let h = Math.imul((seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(round, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 3;
}

/** The career after one re-roll of the set of `seed` (pure), or null when its money can't pay for it. */
export function rerolled(state: CareerState, seed: number): CareerState | null {
  const price = rerollPrice(state, seed);
  if (state.money < price) return null;
  const round = offersRound(state, seed) + 1;
  if (round > MAX_OFFER_ROUND) return null;
  return { ...state, money: state.money - price, offers: { seed, round } };
}

export type RerollOutcome =
  | { ok: true; state: CareerState; round: number; price: number }
  | { ok: false; reason: 'money'; price: number }
  | { ok: false; reason: 'career'; failure: CareerSaveFailure };

/**
 * Re-roll the offer set of `seed` and store it: the round sticks, so
 * closing and opening the offers again shows the same clients. Read
 * afresh, so another tab's pay or re-roll is counted.
 */
export function rerollOffers(seed: number, options: SaveCareerOptions = {}): RerollOutcome {
  const before = readStored(storageOf(options));
  if (before.status === 'newer') return { ok: false, reason: 'career', failure: 'newer' };
  const price = rerollPrice(before.state, seed);
  if (rerolled(before.state, seed) === null) return { ok: false, reason: 'money', price };
  let paid: number | null = null;
  const state = updateCareer((current) => {
    const next = rerolled(current, seed);
    paid = next === null ? null : rerollPrice(current, seed);
    return next ?? current;
  }, options);
  if (state === null) return { ok: false, reason: 'career', failure: lastCareerSaveFailure() ?? 'quota' };
  if (paid === null) return { ok: false, reason: 'money', price: rerollPrice(state, seed) };
  return { ok: true, state, round: offersRound(state, seed), price: paid };
}

// ---------------------------------------------------------------------------
// Unlocks at the placement sites (#1026)
// ---------------------------------------------------------------------------

/**
 * Why these item types can't be placed in game mode now, or null: the
 * paste, set and room-copy paths ask this, as the catalogue tiles do.
 */
export function careerLockRefusal(types: readonly string[]): string | null {
  const mode = getAppMode();
  if (mode !== 'game') return null;
  const reputation = loadCareer().reputation;
  let level: number | null = null;
  for (const type of new Set(types)) {
    const locked = typeLockedLevel(type, mode, reputation);
    if (locked !== null && (level === null || locked > level)) level = locked;
  }
  return level === null ? null : lockedText(level);
}

// ---------------------------------------------------------------------------
// Backups (lib/backup.ts): add-only
// ---------------------------------------------------------------------------

/**
 * The career a backup's career adds to this browser's (#620's add-only
 * rule). Both sides are read as stored careers first, so a forged one is
 * sanitised (or ignored) the same way as a stored record. A browser with
 * no career takes the backup's; otherwise every finished commission it
 * lacks is added with its pay and reputation. Only entries that stay in
 * the capped history are paid, so restoring the same file again changes
 * nothing at any history size. Nothing this browser holds is replaced or
 * removed, and the offers' re-rolls stay this browser's. A finished
 * commission whose id this browser holds is never added again, whenever it
 * was started (`settle`'s once-per-id rule, #1137). A merge
 * whose totals would leave the ceilings adds nothing. `added`: finished
 * commissions added.
 */
export function mergeCareer(local: CareerState, incoming: CareerState): { state: CareerState; added: number } {
  const theirs = sanitized(incoming);
  const ours = sanitized(local);
  if (!theirs || !ours) return { state: local, added: 0 };
  if (isEmptyCareer(ours)) {
    // Which offers were re-rolled is this browser's own (#1137).
    const { offers: _offers, ...rest } = theirs;
    const state: CareerState = { ...rest, ...(ours.offers ? { offers: ours.offers } : {}) };
    return isEmptyCareer(state) ? { state: local, added: 0 } : { state, added: state.history.length };
  }
  // A commission is paid once by id (#1137): the same brief handed over in
  // another browser, started at another moment, adds nothing.
  const held = new Set(ours.history.map((entry) => entry.ref.id));
  const candidates = theirs.history.filter((entry) => {
    if (held.has(entry.ref.id)) return false;
    held.add(entry.ref.id);
    return true;
  });
  const history = [...ours.history, ...candidates].sort((a, b) => a.finishedAt - b.finishedAt).slice(-MAX_CAREER_HISTORY);
  const kept = new Set(history.map((entry) => finishedKey(entry.ref)));
  // An entry the cap cuts at once is never paid: it would be "missing" again next time.
  const added = candidates.filter((entry) => kept.has(finishedKey(entry.ref)));
  const daily = !ours.daily && theirs.daily ? theirs.daily : null;
  if (added.length === 0 && !daily) return { state: local, added: 0 };
  const money = ours.money + added.reduce((sum, entry) => sum + entry.paid, 0);
  const reputation = Math.max(0, ours.reputation + added.reduce((sum, entry) => sum + entry.reputationDelta, 0));
  const merged = sanitized({
    ...ours,
    money,
    reputation: Math.min(MAX_REPUTATION, reputation),
    history: added.length === 0 ? ours.history : history,
    ...(daily ? { daily } : {}),
  });
  if (!merged || !Number.isFinite(money)) return { state: local, added: 0 };
  return { state: merged, added: added.length };
}

/** The career record as stored, for a backup; null when there is none. */
export function careerForBackup(options: CareerStorageOptions = {}): unknown {
  const stored = readStored(storageOf(options));
  if (stored.raw === null || stored.status === 'unreadable') return null;
  try {
    return JSON.parse(stored.raw) as unknown;
  } catch {
    return null;
  }
}

/** Tests only: forget the cached read, the last failure and the schema probe. */
export function resetCareerStoreForTests(): void {
  cache = null;
  lastFailure = null;
  briefsKept = null;
}

/** Tests only: whether saved houses carry their brief (#1022), or null to ask the schema. */
export function setHousesCarryBriefsForTests(value: boolean | null): void {
  briefsKept = value;
}
