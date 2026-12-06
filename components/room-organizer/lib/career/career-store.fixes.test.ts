// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { resetTourPhaseForTests, setTourPhase } from '../tour-session';
import {
  CAREER_STORAGE_KEY,
  EMPTY_CAREER,
  FREE_REROLLS,
  REROLL_FEE,
  loadCareer,
  mergeCareer,
  offerSetSeed,
  offersRound,
  rerollOffers,
  rerollPrice,
  resetCareerStoreForTests,
  saveCareer,
} from './career-store';
import { findingText, levelChangeText } from './move-in-text';
import type { CareerState, CommissionRef, FinishedCommission } from './types';

const ref = (startedAt: number, id = 'c-7-1'): CommissionRef => ({ id, seed: 7, level: 1, startedAt });
const finished = (o: Partial<FinishedCommission> = {}): FinishedCommission => ({
  ref: ref(1_000),
  stars: 3,
  score: 90,
  paid: 4_000,
  reputationDelta: 20,
  libraryId: 'lib',
  finishedAt: 2_000,
  ...o,
});

beforeEach(() => {
  localStorage.clear();
  resetCareerStoreForTests();
  resetTourPhaseForTests();
});

describe('a backup pays one brief once (#1137)', () => {
  it('skips an incoming entry whose commission id is already held, whenever it was started', () => {
    // The same brief handed over in another browser: another startedAt.
    const local: CareerState = { ...EMPTY_CAREER, money: 4_000, reputation: 20, history: [finished()] };
    const incoming: CareerState = { ...EMPTY_CAREER, money: 4_000, reputation: 20, history: [finished({ ref: ref(5_000), finishedAt: 6_000 })] };
    expect(mergeCareer(local, incoming)).toEqual({ state: local, added: 0 });
  });

  it('adds one brief once even when the backup holds it twice', () => {
    const local: CareerState = { ...EMPTY_CAREER, money: 100, reputation: 10, history: [finished({ ref: ref(1, 'c-1-1') })] };
    const twice = [finished({ ref: ref(5_000), finishedAt: 6_000 }), finished({ ref: ref(7_000), finishedAt: 8_000 })];
    const { state, added } = mergeCareer(local, { ...EMPTY_CAREER, money: 8_000, reputation: 40, history: twice });
    expect(added).toBe(1);
    expect(state.money).toBe(4_100);
    expect(state.history.map((entry) => entry.ref.id)).toEqual(['c-1-1', 'c-7-1']);
  });
});

describe('re-rolling the offers (#1133, #1137)', () => {
  it('prices the first new set free and the rest from the career’s money', () => {
    expect(FREE_REROLLS).toBe(1);
    expect(rerollPrice(EMPTY_CAREER, 42)).toBe(0);
    expect(rerollPrice({ ...EMPTY_CAREER, offers: { seed: 42, round: 1 } }, 42)).toBe(REROLL_FEE);
    // Another offer set (a new day, a finished job) starts free again.
    expect(rerollPrice({ ...EMPTY_CAREER, offers: { seed: 42, round: 3 } }, 43)).toBe(0);
  });

  it('stores the round, takes the fee, and refuses when the money is short', () => {
    saveCareer({ ...EMPTY_CAREER, money: REROLL_FEE + 10 });
    const free = rerollOffers(42);
    expect(free).toMatchObject({ ok: true, round: 1, price: 0 });
    expect(loadCareer().money).toBe(REROLL_FEE + 10);
    const paid = rerollOffers(42);
    expect(paid).toMatchObject({ ok: true, round: 2, price: REROLL_FEE });
    expect(loadCareer().money).toBe(10);
    expect(offersRound(loadCareer(), 42)).toBe(2);
    // Too little left: nothing changes.
    const before = localStorage.getItem(CAREER_STORAGE_KEY);
    expect(rerollOffers(42)).toEqual({ ok: false, reason: 'money', price: REROLL_FEE });
    expect(localStorage.getItem(CAREER_STORAGE_KEY)).toBe(before);
  });

  it('keeps the round through a reload, and refuses in a share-link tour', () => {
    expect(rerollOffers(9).ok).toBe(true);
    resetCareerStoreForTests();
    expect(loadCareer().offers).toEqual({ seed: 9, round: 1 });
    setTourPhase('touring');
    expect(rerollOffers(10)).toEqual({ ok: false, reason: 'career', failure: 'touring' });
  });

  it('reads a forged round as none', () => {
    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify({ ...EMPTY_CAREER, money: 5, offers: { seed: 1, round: -3 } }));
    expect(loadCareer()).toEqual({ ...EMPTY_CAREER, money: 5 });
  });

  it('leaves this browser’s rounds alone on a restore, and never adopts a backup’s', () => {
    const incoming: CareerState = { ...EMPTY_CAREER, money: 4_000, reputation: 20, history: [finished()], offers: { seed: 1, round: 4 } };
    expect(mergeCareer(EMPTY_CAREER, incoming).state.offers).toBeUndefined();
    // A browser whose career holds only its re-rolls keeps them when it takes a backup's.
    const rerolledOnly: CareerState = { ...EMPTY_CAREER, offers: { seed: 7, round: 1 } };
    const merged = mergeCareer(rerolledOnly, incoming);
    expect(merged.added).toBe(1);
    expect(merged.state.offers).toEqual({ seed: 7, round: 1 });
    expect(merged.state.money).toBe(4_000);
  });

  it('makes each round of a set from its own seed: no round lands on another set’s clients', () => {
    expect(offerSetSeed(500, 0)).toBe(500);
    // The base seeds of the offers sit 7 (a finished job) and 131 (a day) apart.
    const seeds = new Set<number>();
    for (let base = 1_000; base < 1_000 + 131 * 3; base += 7) {
      for (let round = 0; round < 20; round++) {
        const seed = offerSetSeed(base, round);
        expect(seed).toBeGreaterThanOrEqual(0);
        expect(seed).toBeLessThan(2 ** 29);
        seeds.add(seed);
      }
    }
    expect(seeds.size).toBe(57 * 20);
  });
});

describe('a level change at hand-over is said (#1136)', () => {
  it('names what a lost level locks again, and what a new one opens', () => {
    expect(levelChangeText(2, 2)).toBeNull();
    expect(levelChangeText(3, 2)).toBe('Back to architect level 2. Reach level 3 again to unlock: corner lots, more of the catalogue.');
    expect(levelChangeText(1, 2)).toMatch(/^Architect level 2! New: /);
  });
});

describe('the rating card says day means per day (#1137)', () => {
  it('words the meals eaten standing and the stairs taken as a day’s', () => {
    const nameOf = (): string => 'Ana';
    expect(findingText({ kind: 'ateStanding', tone: 'bad', weight: -6, params: { count: 5 } }, nameOf)).toBe('5 meals a day eaten standing up');
    expect(findingText({ kind: 'ateStanding', tone: 'bad', weight: -3, params: { count: 1 } }, nameOf)).toBe('1 meal a day eaten standing up');
    expect(findingText({ kind: 'stairsForAvoider', tone: 'bad', weight: -4, params: { count: 2 }, residentId: 'r0' }, nameOf)).toBe(
      'Ana had to take the stairs 2 times a day, which they avoid'
    );
  });
});
