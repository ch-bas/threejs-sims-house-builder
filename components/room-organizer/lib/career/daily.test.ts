import { describe, expect, it, vi } from 'vitest';
import {
  DAILY_LEVEL,
  commitDaily,
  dailyCommission,
  dailyPlayed,
  dailyResultOf,
  dailySeed,
  dailyStreak,
  localDateKey,
  practiceIfPlayed,
  previousDateKey,
  recordDaily,
  tryDailyCommission,
  type GenerateCommission,
} from './daily';
import type { CareerState, Commission, CommissionRef, FinishedCommission, MoveInResult } from './types';

const EMPTY: CareerState = { version: 1, money: 0, reputation: 0, history: [] };

/** A small deterministic stand-in for the commissions track's generator. */
const fakeGenerate: GenerateCommission = (seed, level, options = {}) => ({
  id: options.daily ? `daily-${options.daily}` : `c-${seed}-${level}`,
  seed,
  level,
  householdKey: `household${seed % 7}`,
  residents: [{ id: 'r0', nameKey: `name${seed % 11}`, age: 30 + (seed % 40), traits: [] }],
  lot: { kind: 'starter', width: 8 + (seed % 4), depth: 8, floors: 1 },
  budget: 20_000 + (seed % 10) * 1_000,
  fee: 2_000,
  wishes: ['kitchenWithWorktop'],
  ...(options.daily ? { daily: options.daily } : {}),
});

function finished(daily: string | undefined, stars: 1 | 2 | 3, score: number): FinishedCommission {
  const ref: CommissionRef = { id: 'x', seed: 1, level: 2, startedAt: 0, ...(daily ? { daily } : {}) };
  return { ref, stars, score, paid: 0, reputationDelta: 0, libraryId: 'lib', finishedAt: 0 };
}

describe('the same brief everywhere (#1027)', () => {
  it('reads the local calendar date, not UTC', () => {
    expect(localDateKey(new Date(2026, 10, 29, 0, 0, 1))).toBe('2026-11-29');
    expect(localDateKey(new Date(2026, 10, 29, 23, 59, 59))).toBe('2026-11-29');
    expect(localDateKey(new Date(2027, 0, 5, 12))).toBe('2027-01-05');
  });

  it('seeds from the date alone: pinned values, so every build and device agrees', () => {
    expect(dailySeed('2026-11-29')).toBe(dailySeed('2026-11-29'));
    // Pinned: a change here would give everyone a different brief for the day.
    expect([dailySeed('2026-11-29'), dailySeed('2026-11-30'), dailySeed('2027-01-01')]).toMatchInlineSnapshot(`
      [
        3311665386,
        1006334536,
        1773858151,
      ]
    `);
  });

  it('gives each day of ten years its own seed', () => {
    const seeds = new Set<number>();
    let date = '2035-12-31';
    for (let i = 0; i < 3653; i++) {
      const seed = dailySeed(date);
      expect(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff).toBe(true);
      seeds.add(seed);
      date = previousDateKey(date);
    }
    expect(seeds.size).toBe(3653);
  });

  it('asks the generator for a level-2 daily commission of the date', () => {
    const generate = vi.fn(fakeGenerate);
    const brief = dailyCommission('2026-11-29', generate);
    expect(generate).toHaveBeenCalledWith(dailySeed('2026-11-29'), DAILY_LEVEL, { daily: '2026-11-29' });
    expect(brief.daily).toBe('2026-11-29');
    expect(dailyCommission('2026-11-29', fakeGenerate)).toEqual(brief);
    expect(dailyCommission('2026-11-30', fakeGenerate)).not.toEqual(brief);
  });

  it('two devices on the same local date get the same brief, whatever their zone or clock', () => {
    // 23:30 in one place and 00:30 the next morning elsewhere are different dates,
    // but any two moments on the same local date give the same key.
    const morning = localDateKey(new Date(2026, 10, 29, 6, 15));
    const night = localDateKey(new Date(2026, 10, 29, 22, 45));
    expect(dailyCommission(morning, fakeGenerate)).toEqual(dailyCommission(night, fakeGenerate));
  });

  it('is null while the generator refuses', () => {
    const refusing: GenerateCommission = () => {
      throw new Error('not yet');
    };
    expect(tryDailyCommission('2026-11-29', refusing)).toBeNull();
    expect(tryDailyCommission('2026-11-29', fakeGenerate)?.id).toBe('daily-2026-11-29');
  });
});

describe('previousDateKey', () => {
  it('steps back over months, years and leap days', () => {
    expect(previousDateKey('2026-11-29')).toBe('2026-11-28');
    expect(previousDateKey('2026-12-01')).toBe('2026-11-30');
    expect(previousDateKey('2027-01-01')).toBe('2026-12-31');
    expect(previousDateKey('2028-03-01')).toBe('2028-02-29');
  });
});

describe('the streak', () => {
  it('starts at 1, grows on consecutive days, restarts after a gap', () => {
    const one = recordDaily(EMPTY, '2026-11-27');
    expect(one.daily).toEqual({ lastDate: '2026-11-27', streak: 1 });
    const two = recordDaily(one, '2026-11-28');
    expect(two.daily).toEqual({ lastDate: '2026-11-28', streak: 2 });
    expect(recordDaily(two, '2026-11-30').daily).toEqual({ lastDate: '2026-11-30', streak: 1 });
  });

  it('the same day twice changes nothing', () => {
    const state = recordDaily(EMPTY, '2026-11-29');
    expect(recordDaily(state, '2026-11-29')).toBe(state);
  });

  it('a stored date after today is a clock change: the streak is kept and today records', () => {
    const ahead: CareerState = { ...EMPTY, daily: { lastDate: '2026-12-25', streak: 5 } };
    expect(dailyStreak(ahead, '2026-11-29')).toBe(5);
    const back = recordDaily(ahead, '2026-11-29');
    expect(back.daily).toEqual({ lastDate: '2026-11-29', streak: 5 });
    // Not frozen: the next day counts again.
    expect(recordDaily(back, '2026-11-30').daily).toEqual({ lastDate: '2026-11-30', streak: 6 });
  });

  it('a corrupt stored record never freezes the streak: it starts again at 1', () => {
    for (const daily of [
      { lastDate: '9999-99-99', streak: 4 },
      { lastDate: 'tomorrow', streak: 4 },
      { lastDate: '2026-11-28', streak: -2 },
      { lastDate: '2026-11-28', streak: 1.5 },
    ]) {
      const state: CareerState = { ...EMPTY, daily };
      expect(dailyStreak(state, '2026-11-29')).toBe(0);
      expect(recordDaily(state, '2026-11-29').daily).toEqual({ lastDate: '2026-11-29', streak: 1 });
    }
  });

  it('refuses a date that is not one', () => {
    expect(recordDaily(EMPTY, 'nope')).toBe(EMPTY);
  });

  it('keeps the rest of the career', () => {
    const state: CareerState = { ...EMPTY, money: 500, reputation: 12, history: [finished(undefined, 2, 50)] };
    const next = recordDaily(state, '2026-11-29');
    expect({ ...next, daily: undefined }).toEqual({ ...state, daily: undefined });
  });

  it('shows while yesterday or today was played, else 0', () => {
    const state: CareerState = { ...EMPTY, daily: { lastDate: '2026-11-28', streak: 4 } };
    expect(dailyStreak(state, '2026-11-28')).toBe(4);
    expect(dailyStreak(state, '2026-11-29')).toBe(4);
    expect(dailyStreak(state, '2026-11-30')).toBe(0);
    expect(dailyStreak(EMPTY, '2026-11-30')).toBe(0);
  });

  it('commits through the career storage, once, and says when storage refused', () => {
    let stored: CareerState = EMPTY;
    const save = vi.fn((next: CareerState) => {
      stored = next;
      return true;
    });
    expect(commitDaily('2026-11-29', { load: () => stored, save })).toBe(true);
    expect(stored.daily).toEqual({ lastDate: '2026-11-29', streak: 1 });
    expect(commitDaily('2026-11-29', { load: () => stored, save })).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    expect(commitDaily('2026-11-30', { load: () => stored, save: () => false })).toBe(false);
  });
});

describe('dailyPlayed', () => {
  it('finds the best finished brief of the day', () => {
    const state: CareerState = {
      ...EMPTY,
      history: [finished('2026-11-29', 2, 70), finished('2026-11-28', 3, 99), finished('2026-11-29', 2, 80), finished(undefined, 3, 100)],
    };
    expect(dailyPlayed(state, '2026-11-29')?.score).toBe(80);
    expect(dailyPlayed(state, '2026-11-30')).toBeNull();
  });
});

describe('dailyResultOf', () => {
  const day: MoveInResult = { stars: 3, score: 91.4, wishes: [], findings: [], events: [], leftover: 812.6 };

  it('is the four fields of a daily brief, rounded', () => {
    const brief: Commission = fakeGenerate(1, 2, { daily: '2026-11-29' });
    expect(dailyResultOf(brief, day)).toEqual({ date: '2026-11-29', stars: 3, score: 91, leftover: 813 });
  });

  it('is null for any other commission', () => {
    expect(dailyResultOf(fakeGenerate(1, 2), day)).toBeNull();
  });
});

describe('practiceIfPlayed', () => {
  const brief = fakeGenerate(9, 2, { daily: '2026-11-29' });
  const played = (id: string): CareerState => ({ ...EMPTY, history: [{ ...finished('2026-11-29', 2, 70), ref: { id, seed: 9, level: 2, startedAt: 0, daily: '2026-11-29' } }] });

  it('marks a daily brief already in the history as practice', () => {
    expect(practiceIfPlayed(brief, played(brief.id))).toEqual({ ...brief, practice: true });
  });

  it('leaves a first play, another commission and a practice run as they are', () => {
    expect(practiceIfPlayed(brief, EMPTY)).toBe(brief);
    const other = fakeGenerate(9, 2);
    expect(practiceIfPlayed(other, played(other.id))).toBe(other);
    const already = { ...brief, practice: true as const };
    expect(practiceIfPlayed(already, played(brief.id))).toBe(already);
  });
});
