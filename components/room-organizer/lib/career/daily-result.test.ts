import { describe, expect, it, vi } from 'vitest';
import {
  MAX_DAILY_LEFTOVER,
  beatsResult,
  isDateKey,
  makeDailyResult,
  parseDailyResult,
  scoreToBeat,
  setScoreToBeat,
  subscribeScoreToBeat,
  type DailyResult,
} from './daily-result';

const RESULT: DailyResult = { date: '2026-11-29', stars: 2, score: 64, leftover: 300 };

describe('isDateKey', () => {
  it('takes real calendar dates only', () => {
    expect(isDateKey('2026-11-29')).toBe(true);
    expect(isDateKey('2028-02-29')).toBe(true);
    expect(isDateKey('2026-02-29')).toBe(false);
    expect(isDateKey('2026-13-01')).toBe(false);
    expect(isDateKey('2026-1-01')).toBe(false);
    expect(isDateKey('2026-11-29T00:00')).toBe(false);
    expect(isDateKey('1999-01-01')).toBe(false);
    expect(isDateKey(20261129)).toBe(false);
  });
});

describe('parseDailyResult', () => {
  it('takes exactly the four fields', () => {
    expect(parseDailyResult(RESULT)).toEqual(RESULT);
    expect(parseDailyResult({ ...RESULT, extra: 1 })).toBeNull();
    expect(parseDailyResult({ date: RESULT.date, stars: 2, score: 64 })).toBeNull();
  });

  it('refuses values out of range or of the wrong kind', () => {
    for (const bad of [
      { ...RESULT, stars: 4 },
      { ...RESULT, stars: '3' },
      { ...RESULT, score: 64.5 },
      { ...RESULT, score: -1 },
      { ...RESULT, leftover: MAX_DAILY_LEFTOVER + 1 },
      { ...RESULT, leftover: Number.NaN },
      { ...RESULT, date: 'yesterday' },
      [RESULT],
      null,
      'x',
    ]) {
      expect(parseDailyResult(bad)).toBeNull();
    }
  });

  it('refuses an own __proto__ and objects that are not plain', () => {
    expect(parseDailyResult(JSON.parse('{"date":"2026-11-29","stars":2,"score":64,"__proto__":{"leftover":1}}'))).toBeNull();
    expect(parseDailyResult(Object.assign(Object.create({ leftover: 1 }) as object, { date: RESULT.date, stars: 2, score: 64 }))).toBeNull();
  });

  it('returns a fresh object, never the input', () => {
    const input = { ...RESULT };
    expect(parseDailyResult(input)).not.toBe(input);
  });
});

describe('makeDailyResult', () => {
  it('rounds and clamps the numbers from the day', () => {
    expect(makeDailyResult('2026-11-29', 3, 99.6, 1234.4)).toEqual({ date: '2026-11-29', stars: 3, score: 100, leftover: 1234 });
    expect(makeDailyResult('2026-11-29', 1, -3, -20)).toEqual({ date: '2026-11-29', stars: 1, score: 0, leftover: 0 });
  });

  it('refuses what cannot be a result', () => {
    expect(makeDailyResult('2026-11-29', 4, 50, 0)).toBeNull();
    expect(makeDailyResult('nope', 2, 50, 0)).toBeNull();
    expect(makeDailyResult('2026-11-29', 2, Number.NaN, 0)).toBeNull();
  });
});

describe('beatsResult', () => {
  it('orders by stars, then score, then money left', () => {
    expect(beatsResult({ ...RESULT, stars: 3, score: 10 }, RESULT)).toBe(true);
    expect(beatsResult({ ...RESULT, score: 65 }, RESULT)).toBe(true);
    expect(beatsResult({ ...RESULT, leftover: 301 }, RESULT)).toBe(true);
    expect(beatsResult(RESULT, RESULT)).toBe(false);
    expect(beatsResult({ ...RESULT, stars: 1, leftover: 9999 }, RESULT)).toBe(false);
  });
});

describe('score to beat', () => {
  it('is page state that tells its listeners once per change', () => {
    const listener = vi.fn();
    const stop = subscribeScoreToBeat(listener);
    setScoreToBeat(RESULT);
    setScoreToBeat(RESULT);
    expect(scoreToBeat()).toBe(RESULT);
    expect(listener).toHaveBeenCalledTimes(1);
    setScoreToBeat(null);
    stop();
    setScoreToBeat(RESULT);
    expect(listener).toHaveBeenCalledTimes(2);
    setScoreToBeat(null);
  });
});
