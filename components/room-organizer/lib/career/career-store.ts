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
import {
  deleteNamedLayout,
  keepRoomShortfall,
  layoutSlugExists,
  librarySaveFailureMessage,
  saveNamedLayout,
  type LibrarySaveFailure,
} from '../library';
import { parseLayoutJson } from '../persistence';
import { localStorageOrNull } from '../saved-house';
import { MAX_NAME_LENGTH, capText } from '../schema';
import { classifyStorageError } from '../storage-errors';
import { isTourSession } from '../tour-session';
import { setItemEvictingSnapshots } from '../version-history';
import { levelFor } from './levels';
import type { RoomLayout } from '../types';
import type { CareerState, Commission, CommissionRef, FinishedCommission, MoveInResult } from './types';

export const CAREER_STORAGE_KEY = 'standalone-room-organizer-career';
/** Where an unreadable career record is copied before the first write over it. */
export const CAREER_UNREADABLE_KEY = `${CAREER_STORAGE_KEY}-unreadable`;

/** Newest finished commissions kept in the history; money and reputation keep the rest. */
export const MAX_CAREER_HISTORY = 200;

export const EMPTY_CAREER: CareerState = { version: 1, money: 0, reputation: 0, history: [] };

/** Pay per star: the fee times this (#1025). */
export const STAR_PAY: Readonly<Record<1 | 2 | 3, number>> = { 1: 0.4, 2: 0.75, 3: 1 };
/** Reputation per star: a 1-star hand-over costs reputation (#1025). */
export const STAR_REPUTATION: Readonly<Record<1 | 2 | 3, number>> = { 1: -10, 2: 10, 3: 20 };
/** Share of the unspent budget paid as a bonus, up to half the fee. */
export const LEFTOVER_BONUS_RATE = 0.1;

const MAX_ID_CHARS = 200;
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
  const { stars, score, paid, reputationDelta, libraryId, finishedAt } = value;
  if (!ref || !isStars(stars) || !finite(score) || score < 0 || score > 100) return null;
  if (!finite(paid) || paid < 0 || !finite(reputationDelta) || !finite(finishedAt)) return null;
  if (typeof libraryId !== 'string' || libraryId.length > MAX_ID_CHARS) return null;
  return { ref, stars, score, paid, reputationDelta, libraryId, finishedAt };
}

/**
 * A career record of any version, read as this version's shape, or null
 * when it isn't one. `newer`: written by a later version, which this one
 * must not write over.
 */
function readCareerValue(value: unknown): { state: CareerState; newer: boolean } | null {
  if (!isRecord(value) || !finite(value.version) || !Number.isInteger(value.version) || value.version < 1) return null;
  const { money, reputation, history, active, daily } = value;
  if (!finite(money) || !finite(reputation) || reputation < 0 || !Array.isArray(history)) return null;
  const entries: FinishedCommission[] = [];
  const seen = new Set<string>();
  for (const candidate of history as unknown[]) {
    const entry = parseFinishedCommission(candidate);
    if (!entry || seen.has(finishedKey(entry.ref))) continue;
    seen.add(finishedKey(entry.ref));
    entries.push(entry);
  }
  const activeRef = active === undefined ? null : parseCommissionRef(active);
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
      ...(activeRef ? { active: activeRef } : {}),
      ...(streak ? { daily: streak } : {}),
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
  return state.history.length === 0 && state.money === 0 && state.reputation === 0 && !state.active && !state.daily;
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
export type CareerSaveFailure = 'touring' | 'newer' | 'autosave-room' | 'quota' | 'blocked';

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
  const valid = parseCareer(JSON.parse(JSON.stringify(state)) as unknown);
  if (!valid) throw new Error('saveCareer: not a career state');
  const json = JSON.stringify(valid);
  const stored = readStored(storage);
  if (stored.raw === json) return null;
  if (stored.status === 'newer') return 'newer';
  if (stored.status === 'unreadable' && stored.raw !== null) {
    // Kept aside, never lost: a write over it waits until the copy is stored.
    try {
      setItemEvictingSnapshots(storage, CAREER_UNREADABLE_KEY, stored.raw);
    } catch {
      return 'quota';
    }
  }
  const growth = json.length - (stored.raw === null ? -CAREER_STORAGE_KEY.length : stored.raw.length);
  const house = options.house ?? storedHouse(storage);
  if (growth > 0 && house && keepRoomShortfall(house, growth, storage) !== null) return 'autosave-room';
  try {
    setItemEvictingSnapshots(storage, CAREER_STORAGE_KEY, json);
  } catch (error) {
    return classifyStorageError(error) === 'quota' ? 'quota' : 'blocked';
  }
  return null;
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
  return saveCareer(after, options) ? after : null;
}

/** Mark the commission being played, or none (`active`). */
export function setActiveCommission(ref: CommissionRef | null, options: SaveCareerOptions = {}): boolean {
  return (
    updateCareer((state) => {
      if (ref === null) {
        if (!state.active) return state;
        const { active: _active, ...rest } = state;
        return rest;
      }
      return { ...state, active: ref };
    }, options) !== null
  );
}

// ---------------------------------------------------------------------------
// Change signal: this tab, and other tabs through the `storage` event
// ---------------------------------------------------------------------------

const listeners = new Set<() => void>();
let detachStorageEvent: (() => void) | null = null;

function notifyCareer(): void {
  for (const listener of [...listeners]) listener();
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

/** What a hand-over pays: the fee by stars, plus a tenth of the unspent budget, up to half the fee. */
export function payFor(commission: Commission, result: MoveInResult): Pay {
  const fee = Math.round(Math.max(0, commission.fee) * STAR_PAY[result.stars]);
  const leftover = Math.min(Math.max(0, result.leftover), Math.max(0, commission.budget));
  const bonus = Math.min(Math.round(leftover * LEFTOVER_BONUS_RATE), Math.round(Math.max(0, commission.fee) / 2));
  return { fee, bonus, paid: fee + bonus };
}

/** Whether the history already holds this commission (a second hand-over pays nothing). */
export function hasFinished(state: CareerState, ref: CommissionRef): boolean {
  const key = finishedKey(ref);
  return state.history.some((entry) => finishedKey(entry.ref) === key);
}

/** The career after a hand-over: pay, reputation, history (pure). The same state for a repeat. */
export function settle(state: CareerState, commission: Commission, ref: CommissionRef, result: MoveInResult, libraryId: string, at: number): CareerState {
  if (hasFinished(state, ref)) return state;
  const { paid } = payFor(commission, result);
  const reputation = Math.max(0, state.reputation + STAR_REPUTATION[result.stars]);
  const entry: FinishedCommission = {
    ref,
    stars: result.stars,
    score: Math.min(100, Math.max(0, Math.round(result.score))),
    paid,
    reputationDelta: reputation - state.reputation,
    libraryId,
    finishedAt: at,
  };
  const { active, ...rest } = state;
  return {
    ...rest,
    // The commission handed over is no longer the one being played.
    ...(active && active.id !== ref.id ? { active } : {}),
    money: state.money + paid,
    reputation,
    history: [...state.history, entry].slice(-MAX_CAREER_HISTORY),
  };
}

// ---------------------------------------------------------------------------
// Hand-over: the house to the library, then the career
// ---------------------------------------------------------------------------

export type FinishOutcome =
  | { ok: true; state: CareerState; entry: FinishedCommission; libraryId: string; pay: Pay; levelBefore: number; levelAfter: number }
  | { ok: false; reason: 'already' }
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

/** A library name nobody uses yet: `name`, then `name (2)`, `name (3)`… */
export function freeLibraryName(name: string): string {
  const base = capText(name.trim() || 'Untitled', MAX_NAME_LENGTH - 6);
  if (!layoutSlugExists(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base} (${n})`;
    if (!layoutSlugExists(candidate)) return candidate;
  }
}

/**
 * Hand a commission over (#1025): the house is saved as its own library
 * entry (never over the free-build house, never over another entry), then
 * the career is paid. Both or neither: a career write that fails takes the
 * new library entry back out. A commission already in the history pays
 * nothing and saves nothing. Refused in a share-link tour.
 */
export function finishCommission(input: FinishInput, options: SaveCareerOptions = {}): FinishOutcome {
  const { layout, commission, ref, result } = input;
  const at = input.at ?? Date.now();
  if (isTourSession()) return { ok: false, reason: 'career', failure: 'touring' };
  const stored = readStored(storageOf(options));
  if (stored.status === 'newer') return { ok: false, reason: 'career', failure: 'newer' };
  const before = stored.state;
  if (hasFinished(before, ref)) return { ok: false, reason: 'already' };
  const saved = saveNamedLayout(layout, freeLibraryName(input.name), { savedAt: at });
  if (!saved.ok) return { ok: false, reason: 'library', failure: saved.reason };
  const libraryId = saved.entry.id;
  const state = updateCareer((current) => settle(current, commission, ref, result, libraryId, at), {
    ...options,
    house: options.house ?? layout,
  });
  if (state === null) {
    deleteNamedLayout(libraryId);
    return { ok: false, reason: 'career', failure: lastCareerSaveFailure() ?? 'quota' };
  }
  const entry = state.history.find((candidate) => finishedKey(candidate.ref) === finishedKey(ref));
  if (!entry || entry.libraryId !== libraryId) {
    // Another tab handed it over first: this copy is a duplicate.
    deleteNamedLayout(libraryId);
    return { ok: false, reason: 'already' };
  }
  return {
    ok: true,
    state,
    entry,
    libraryId,
    pay: payFor(commission, result),
    levelBefore: levelFor(before.reputation).level,
    levelAfter: levelFor(state.reputation).level,
  };
}

/** What to tell the player about a hand-over that wasn't recorded, in the language shown. */
export function finishFailureMessage(outcome: Extract<FinishOutcome, { ok: false }>, layout?: RoomLayout): string {
  switch (outcome.reason) {
    case 'already':
      return t('careerProgress.alreadyHandedOver');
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
    case 'autosave-room':
    case 'quota':
      return t('careerProgress.noRoom');
    case 'blocked':
      return t('careerProgress.storageBlocked');
  }
}

// ---------------------------------------------------------------------------
// Backups (lib/backup.ts): add-only
// ---------------------------------------------------------------------------

/**
 * The career a backup's career adds to this browser's (#620's add-only
 * rule): a browser with no career takes the backup's; otherwise every
 * finished commission it lacks is added with its pay and reputation, and
 * nothing this browser holds is replaced or removed. The commission being
 * played stays this browser's (the backup's goes to the library as a house).
 * `added`: finished commissions added.
 */
export function mergeCareer(local: CareerState, incoming: CareerState): { state: CareerState; added: number } {
  if (isEmptyCareer(local)) {
    const { active: _active, ...rest } = incoming;
    const state: CareerState = rest;
    return { state: isEmptyCareer(state) ? local : state, added: incoming.history.length };
  }
  const held = new Set(local.history.map((entry) => finishedKey(entry.ref)));
  const added = incoming.history.filter((entry) => !held.has(finishedKey(entry.ref)));
  if (added.length === 0 && (local.daily || !incoming.daily)) return { state: local, added: 0 };
  const history = [...local.history, ...added].sort((a, b) => a.finishedAt - b.finishedAt).slice(-MAX_CAREER_HISTORY);
  const money = local.money + added.reduce((sum, entry) => sum + entry.paid, 0);
  const reputation = Math.max(0, local.reputation + added.reduce((sum, entry) => sum + entry.reputationDelta, 0));
  return {
    state: {
      ...local,
      money,
      reputation,
      history,
      ...(!local.daily && incoming.daily ? { daily: incoming.daily } : {}),
    },
    added: added.length,
  };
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

/** Tests only: forget the cached read and the last failure. */
export function resetCareerStoreForTests(): void {
  cache = null;
  lastFailure = null;
}
