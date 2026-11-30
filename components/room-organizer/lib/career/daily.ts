/**
 * The daily brief (#1027): one client a day, the same for everyone. The
 * commission comes from a seed of the local date alone, so two devices on
 * the same date get the same client, lot and budget with no server. The
 * streak lives in the career save; the result rides in share links
 * (`lib/share.ts`, `./daily-result.ts`), and a link that carries one sets
 * the tour's "score to beat" (`setScoreToBeat` in `./daily-result.ts`).
 */
import { hasFinishedId, loadCareer, saveCareer } from './career-store';
import { generateCommission } from './commissions';
import { isDateKey, makeDailyResult, previousDateKey, type DailyResult } from './daily-result';
import type { CareerState, Commission, FinishedCommission, MoveInResult } from './types';

export { localDateKey, previousDateKey } from './daily-result';

/** Every daily brief is a level-2 commission, whatever the player's level. */
export const DAILY_LEVEL = 2;

/**
 * The seed of a date: FNV-1a over the date's characters, then a final mix
 * so neighbouring days land far apart. Only the date goes in — no time,
 * zone, language or device — and only 32-bit integer maths, which every
 * JavaScript engine computes alike.
 */
export function dailySeed(date: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < date.length; i++) {
    hash ^= date.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

export type GenerateCommission = typeof generateCommission;

/** The brief of `date`: the same commission on every device. */
export function dailyCommission(date: string, generate: GenerateCommission = generateCommission): Commission {
  return generate(dailySeed(date), DAILY_LEVEL, { daily: date });
}

/** The brief of `date`, or null while it can't be made (the generator refused). */
export function tryDailyCommission(date: string, generate: GenerateCommission = generateCommission): Commission | null {
  try {
    return dailyCommission(date, generate);
  } catch {
    return null;
  }
}

/** The stored daily record, or null when it is missing or corrupt (a bad date or streak counts as none). */
function storedDaily(state: CareerState): { readonly lastDate: string; readonly streak: number } | null {
  const last = state.daily;
  if (!last || !isDateKey(last.lastDate) || !Number.isInteger(last.streak) || last.streak < 1) return null;
  return last;
}

/**
 * The career after finishing the brief of `date`: a day after the last one
 * adds to the streak, a gap starts it again at 1, and the same day twice
 * changes nothing (the same state back). A stored date later than `date` is
 * a clock that moved back: the streak is kept, and `date` is recorded so it
 * can't freeze the streak. A corrupt record starts again at 1.
 */
export function recordDaily(state: CareerState, date: string): CareerState {
  if (!isDateKey(date)) return state;
  const last = storedDaily(state);
  if (last && date === last.lastDate) return state;
  const streak = !last ? 1 : date < last.lastDate ? last.streak : previousDateKey(date) === last.lastDate ? last.streak + 1 : 1;
  return { ...state, daily: { lastDate: date, streak } };
}

/**
 * The streak as it stands on `today`: kept while yesterday's or today's
 * brief was finished, and while the stored date is later than today (a
 * clock change); 0 after a gap or for a corrupt record.
 */
export function dailyStreak(state: CareerState, today: string): number {
  const last = storedDaily(state);
  if (!last || !isDateKey(today)) return 0;
  return last.lastDate >= today || last.lastDate === previousDateKey(today) ? last.streak : 0;
}

/** Today's finished brief from the career history, if there is one (the best, if played twice). */
export function dailyPlayed(state: CareerState, today: string): FinishedCommission | null {
  let best: FinishedCommission | null = null;
  for (const entry of state.history) {
    if (entry.ref.daily !== today) continue;
    if (!best || entry.stars > best.stars || (entry.stars === best.stars && entry.score > best.score)) best = entry;
  }
  return best;
}

/**
 * The brief as it is started: a daily brief already handed over is played
 * again as practice (`Commission.practice`). A commission id is paid once,
 * so a replay could never be paid: it is rated, and nothing of it goes into
 * the career (no pay, no history, no streak). Anything else as it is.
 */
export function practiceIfPlayed(commission: Commission, state: CareerState): Commission {
  if (commission.daily === undefined || commission.practice || !hasFinishedId(state, commission.id)) return commission;
  return { ...commission, practice: true };
}

export interface CareerStorage {
  load(): CareerState;
  save(state: CareerState): boolean;
}

const CAREER_STORAGE: CareerStorage = { load: loadCareer, save: saveCareer };

/**
 * Count the brief of `date` in the stored streak. Read afresh and written
 * once; false when storage refused it (the streak then stays as it was).
 */
export function commitDaily(date: string, storage: CareerStorage = CAREER_STORAGE): boolean {
  const state = storage.load();
  const next = recordDaily(state, date);
  return next === state ? true : storage.save(next);
}

/** The shareable result of a brief's move-in day, or null when the day isn't a daily brief's. */
export function dailyResultOf(commission: Commission, result: MoveInResult): DailyResult | null {
  if (!commission.daily) return null;
  return makeDailyResult(commission.daily, result.stars, result.score, result.leftover);
}
