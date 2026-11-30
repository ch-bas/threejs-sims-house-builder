/**
 * The daily brief's result as it rides in a share link (#1027): the date it
 * belongs to, the stars, the score and the money left. Nothing else ever
 * goes in or comes out: `parseDailyResult` takes exactly these four fields,
 * each in range, and refuses anything more. Pure, no imports, so the
 * share-link codec can read it without the career modules.
 */

export interface DailyResult {
  /** Local date of the brief, YYYY-MM-DD. */
  readonly date: string;
  readonly stars: 1 | 2 | 3;
  /** 0–100, a whole number. */
  readonly score: number;
  /** Funds the build left unspent, whole money units. */
  readonly leftover: number;
}

/** No brief is worth more than this; a bigger number is a forged link. */
export const MAX_DAILY_LEFTOVER = 100_000_000;
const FIRST_YEAR = 2020;
const LAST_YEAR = 2200;
const RESULT_KEYS = ['date', 'stars', 'score', 'leftover'] as const;

/** The local calendar date of `now`, YYYY-MM-DD: the player's day, not UTC's. */
export function localDateKey(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${String(now.getFullYear()).padStart(4, '0')}-${month}-${day}`;
}

/** The date key one day before `date` (calendar arithmetic, no clock changes). */
export function previousDateKey(date: string): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const before = new Date(Date.UTC(year, month - 1, day - 1));
  const mm = String(before.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(before.getUTCDate()).padStart(2, '0');
  return `${String(before.getUTCFullYear()).padStart(4, '0')}-${mm}-${dd}`;
}

/** Whether `value` is a real calendar date written YYYY-MM-DD, within the years the game can have. */
export function isDateKey(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < FIRST_YEAR || year > LAST_YEAR || month < 1 || month > 12 || day < 1) return false;
  // Day 0 of the next month is this month's last day (UTC: no clock changes).
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isWhole(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** The result in `value`, or null unless it is exactly a valid result: four fields, nothing more. */
export function parseDailyResult(value: unknown): DailyResult | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  if (Object.getPrototypeOf(value) !== Object.prototype) return null;
  const keys = Object.keys(value);
  if (keys.length !== RESULT_KEYS.length || !RESULT_KEYS.every((key) => Object.hasOwn(value, key))) return null;
  const record = value as Readonly<Record<string, unknown>>;
  const { date, stars, score, leftover } = record;
  if (!isDateKey(date)) return null;
  if (stars !== 1 && stars !== 2 && stars !== 3) return null;
  if (!isWhole(score, 0, 100) || !isWhole(leftover, 0, MAX_DAILY_LEFTOVER)) return null;
  return { date, stars, score, leftover };
}

/**
 * A result fit for a link, from what the move-in day gave: score and
 * leftover rounded and clamped, so a valid day always makes a valid link.
 * Null when the date or stars are not a result's.
 */
export function makeDailyResult(date: string, stars: number, score: number, leftover: number): DailyResult | null {
  if (!Number.isFinite(score) || !Number.isFinite(leftover)) return null;
  return parseDailyResult({
    date,
    stars,
    score: Math.min(100, Math.max(0, Math.round(score))),
    leftover: Math.min(MAX_DAILY_LEFTOVER, Math.max(0, Math.round(leftover))),
  });
}

/** Whether `mine` beats `theirs`: more stars, then a higher score, then more money left. */
export function beatsResult(mine: DailyResult, theirs: DailyResult): boolean {
  if (mine.stars !== theirs.stars) return mine.stars > theirs.stars;
  if (mine.score !== theirs.score) return mine.score > theirs.score;
  return mine.leftover > theirs.leftover;
}

// ---------------------------------------------------------------------------
// The score to beat: the result a toured link carried. Page state, like the
// tour phase: never stored, gone with the page. Here rather than in
// daily.ts so the share-link load path doesn't pull in the career modules.

let toBeat: DailyResult | null = null;
const listeners = new Set<() => void>();

export function scoreToBeat(): DailyResult | null {
  return toBeat;
}

export function setScoreToBeat(next: DailyResult | null): void {
  if (next === toBeat) return;
  toBeat = next;
  for (const listener of [...listeners]) listener();
}

/** Returns the unsubscribe function. */
export function subscribeScoreToBeat(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
