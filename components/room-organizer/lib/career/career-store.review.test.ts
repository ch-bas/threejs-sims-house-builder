// @vitest-environment jsdom
// The review round on the career save (R1–R8): each scenario the review found, held to the fixed behaviour.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeItem, makeLayout } from '../__testfixtures__/fixtures';
import { createBackup, parseBackup, restoreBackup } from '../backup';
import { STORAGE_KEY } from '../constants';
import { deleteNamedLayout, listSavedLayouts, saveNamedLayout } from '../library';
import { resetTourPhaseForTests } from '../tour-session';
import { recordSnapshot, listSnapshots } from '../version-history';
import {
  CAREER_STORAGE_KEY,
  CAREER_UNREADABLE_KEY,
  EMPTY_CAREER,
  MAX_CAREER_HISTORY,
  MAX_UNREADABLE_COPIES,
  careerLockRefusal,
  finishCommission,
  finishedHouseKey,
  lastCareerSaveFailure,
  loadCareer,
  mergeCareer,
  parseCareer,
  payFor,
  resetCareerStoreForTests,
  resolveFinishedHouses,
  saveCareer,
  setHousesCarryBriefsForTests,
  settle,
  subscribeCareer,
  unreadableCopies,
  updateCareer,
} from './career-store';
import type { CareerState, Commission, CommissionRef, FinishedCommission, MoveInResult } from './types';

const mode = vi.hoisted(() => ({ current: null as 'game' | 'home' | null }));
vi.mock('./app-mode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./app-mode')>()),
  getAppMode: () => mode.current,
  setAppMode: () => undefined,
  subscribeAppMode: () => () => undefined,
}));

const COMMISSION: Commission = {
  id: 'c-7-1', seed: 7, level: 1, householdKey: 'hh0',
  residents: [{ id: 'r0', nameKey: 'n0', age: 30, traits: ['cook'] }],
  lot: { kind: 'starter', width: 8, depth: 6, floors: 1 }, budget: 20_000, fee: 4_000, wishes: [],
};
const ref = (startedAt = 1_000, id = 'c-7-1'): CommissionRef => ({ id, seed: 7, level: 1, startedAt });
/** Another client's commission: each id is paid once. */
const REF_B: CommissionRef = { id: 'c-8-1', seed: 8, level: 1, startedAt: 2 };
const result = (stars: 1 | 2 | 3, extra: Partial<MoveInResult> = {}): MoveInResult => ({ stars, score: stars * 30, wishes: [], findings: [], events: [], leftover: 0, ...extra });
const finished = (o: Partial<FinishedCommission> = {}): FinishedCommission => ({ ref: ref(), stars: 3, score: 90, paid: 4_000, reputationDelta: 20, libraryId: 'lib', finishedAt: 2_000, ...o });
const fullHistory = (): FinishedCommission[] =>
  Array.from({ length: MAX_CAREER_HISTORY }, (_, i) => finished({ ref: ref(10_000 + i, `c-${100 + i}-1`), finishedAt: 10_000 + i, libraryId: `l${i}` }));

beforeEach(() => {
  localStorage.clear();
  resetCareerStoreForTests();
  resetTourPhaseForTests();
  mode.current = null;
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('R1: a restore is idempotent at any history size', () => {
  it('never pays for an entry the cap cuts at once', () => {
    const local: CareerState = { ...EMPTY_CAREER, money: 800_000, reputation: 4_000, history: fullHistory() };
    const incoming: CareerState = { ...EMPTY_CAREER, money: 4_000, reputation: 20, history: [finished({ ref: ref(5), finishedAt: 5 })] };
    const a = mergeCareer(local, incoming);
    expect(a).toEqual({ state: local, added: 0 });
    expect(mergeCareer(a.state, incoming).state).toBe(local);
  });

  it('pays a newer entry once, and a second merge changes nothing', () => {
    const local: CareerState = { ...EMPTY_CAREER, money: 800_000, reputation: 4_000, history: fullHistory() };
    const newer = finished({ ref: ref(99_999), finishedAt: 99_999 });
    const incoming: CareerState = { ...EMPTY_CAREER, money: 4_000, reputation: 20, history: [newer] };
    const a = mergeCareer(local, incoming);
    expect(a.added).toBe(1);
    expect(a.state.money).toBe(804_000);
    expect(a.state.history).toHaveLength(MAX_CAREER_HISTORY);
    const b = mergeCareer(a.state, incoming);
    expect(b.added).toBe(0);
    expect(b.state).toBe(a.state);
  });

  it('through restoreBackup twice at the cap', () => {
    const current = makeLayout({ id: 'open', name: 'Open' });
    saveCareer({ ...EMPTY_CAREER, money: 800_000, reputation: 4_000, history: fullHistory() });
    const career = { ...EMPTY_CAREER, money: 8_000, reputation: 40, history: [finished({ ref: ref(5, 'c-5-1'), finishedAt: 5 }), finished({ ref: ref(99_999, 'c-9-1'), finishedAt: 99_999 })] };
    const parsed = parseBackup(JSON.stringify({ ...createBackup(current), career }));
    if (!parsed.ok) throw new Error('parse');
    expect(restoreBackup(parsed.bundle, current).career).toBe(1);
    expect(loadCareer().money).toBe(804_000);
    expect(restoreBackup(parsed.bundle, current).career).toBe(0);
    expect(loadCareer().money).toBe(804_000);
  });
});

describe('R2/R3: a hand-over that would not validate pays nothing and saves nothing', () => {
  const layout = makeLayout({ id: 'job', name: 'Job' });
  const cases: [string, Partial<FinishInputish>][] = [
    ['a NaN score', { result: result(3, { score: Number.NaN }) }],
    ['a NaN leftover', { result: result(3, { leftover: Number.NaN }) }],
    ['an infinite fee', { commission: { ...COMMISSION, fee: Number.POSITIVE_INFINITY } }],
    ['a NaN budget', { commission: { ...COMMISSION, budget: Number.NaN } }],
    ['an over-long ref id', { ref: ref(1_000, 'x'.repeat(250)) }],
    ['stars out of range', { result: { ...result(3), stars: 4 as 3 } }],
  ];
  type FinishInputish = { result: MoveInResult; commission: Commission; ref: CommissionRef };
  for (const [what, change] of cases) {
    it(`refuses ${what} before any write, twice in a row`, () => {
      for (let i = 0; i < 2; i += 1) {
        const outcome = finishCommission({ layout, commission: COMMISSION, ref: ref(), result: result(3), name: 'Job', ...change });
        expect(outcome).toEqual({ ok: false, reason: 'invalid' });
      }
      expect(listSavedLayouts()).toEqual([]);
      expect(loadCareer()).toEqual(EMPTY_CAREER);
      expect(localStorage.getItem(CAREER_STORAGE_KEY)).toBeNull();
    });
  }

  it('settle leaves the state as it was for a result that would not validate', () => {
    expect(settle(EMPTY_CAREER, COMMISSION, ref(), result(3, { score: Number.NaN }), 'l', 1)).toBe(EMPTY_CAREER);
    expect(settle(EMPTY_CAREER, COMMISSION, ref(1, 'x'.repeat(250)), result(3), 'l', 1)).toBe(EMPTY_CAREER);
  });

  it('payFor counts non-finite amounts as nothing', () => {
    expect(payFor({ ...COMMISSION, fee: Number.NaN }, result(3))).toEqual({ fee: 0, bonus: 0, paid: 0 });
    expect(payFor(COMMISSION, result(3, { leftover: Number.POSITIVE_INFINITY }))).toEqual({ fee: 4_000, bonus: 0, paid: 4_000 });
  });

  it('updateCareer returns the state as stored', () => {
    const after = updateCareer(() => ({ ...EMPTY_CAREER, money: 5, history: [finished(), finished()], stray: 1 } as CareerState));
    expect(after).toEqual({ ...EMPTY_CAREER, money: 5, history: [finished()] });
    expect(updateCareer(() => ({ ...EMPTY_CAREER, money: -1 }))).toBeNull();
    expect(lastCareerSaveFailure()).toBe('invalid');
  });

  it('keeps the house and the pay together whichever write fails, a throw included', () => {
    for (let n = 1; n <= 8; n += 1) {
      localStorage.clear();
      resetCareerStoreForTests();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(makeLayout({ id: 'free', name: 'Free' })));
      const real = Storage.prototype.setItem;
      let count = 0;
      const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
        count += 1;
        if (count === n) throw n % 2 === 0 ? new DOMException('full', 'QuotaExceededError') : new Error('boom');
        real.call(this, key, value);
      });
      const job = makeLayout({ id: 'job', name: 'Job', floors: [{ ...makeLayout().floors[0]!, items: [makeItem({ id: 'a' })] }] });
      try {
        finishCommission({ layout: job, commission: COMMISSION, ref: ref(), result: result(3), name: 'Job' });
      } catch {
        // A throw is allowed through; what matters is what was left behind.
      }
      spy.mockRestore();
      resetCareerStoreForTests();
      const career = loadCareer();
      expect((listSavedLayouts().length === 1) === (career.history.length === 1), `write ${n}`).toBe(true);
      expect(career.money).toBe(career.history.reduce((sum, entry) => sum + entry.paid, 0));
    }
  });
});

describe('R4/R8: forged values are refused the same way everywhere', () => {
  it('a backup whose pay sums past the ceilings changes nothing, and the rest of the restore goes on', () => {
    const current = makeLayout({ id: 'open', name: 'Open' });
    recordSnapshot(makeLayout({ id: 'open', name: 'Open', floors: [{ ...makeLayout().floors[0]!, items: [makeItem({ id: 'x' })] }] }), { force: true, now: () => 1 });
    const bundle = createBackup(current);
    localStorage.clear();
    resetCareerStoreForTests();
    saveCareer({ ...EMPTY_CAREER, money: 1, reputation: 20, history: [finished()] });
    const forged = {
      ...bundle,
      career: { version: 1, money: 0, reputation: 0, history: [finished({ ref: ref(2), paid: 1e308 }), finished({ ref: ref(3), paid: 1e308 })] },
    };
    const parsed = parseBackup(JSON.stringify(forged));
    if (!parsed.ok) throw new Error('parse');
    const report = restoreBackup(parsed.bundle, current);
    expect(loadCareer().money).toBe(1);
    expect(report.restorePoints).toBe(1);
    expect(listSnapshots()).toHaveLength(1);
  });

  it('refuses negative money, a reputation change the stars can’t make, and pay past the ceiling', () => {
    expect(parseCareer({ ...EMPTY_CAREER, money: -1 })).toBeNull();
    expect(parseCareer({ ...EMPTY_CAREER, money: 1e13 })).toBeNull();
    expect(parseCareer({ ...EMPTY_CAREER, history: [finished({ stars: 1, reputationDelta: 20 })] })?.history).toEqual([]);
    expect(parseCareer({ ...EMPTY_CAREER, history: [finished({ stars: 3, reputationDelta: -10 })] })?.history).toEqual([]);
    expect(parseCareer({ ...EMPTY_CAREER, history: [finished({ stars: 2, reputationDelta: 15 })] })?.history).toEqual([]);
    expect(parseCareer({ ...EMPTY_CAREER, history: [finished({ paid: 2e9 })] })?.history).toEqual([]);
    expect(parseCareer({ ...EMPTY_CAREER, history: [finished({ stars: 1, reputationDelta: -10, paid: 1_600 })] })?.history).toHaveLength(1);
  });

  it('an empty browser adopts only a career that passes the same checks', () => {
    expect(mergeCareer(EMPTY_CAREER, { ...EMPTY_CAREER, money: -50_000, history: [finished()] }).added).toBe(0);
    const adopted = mergeCareer(EMPTY_CAREER, { ...EMPTY_CAREER, money: 4_000, history: [finished(), finished({ ref: ref(9), stars: 1, reputationDelta: 30 })] });
    expect(adopted.state.history).toEqual([finished()]);
  });
});

describe('R5/R7: unreadable records', () => {
  it('copying one aside is refused when it would leave the autosave no room', () => {
    const house = makeLayout({ id: 'open-house', name: 'Open' });
    const data = new Map<string, string>();
    let limit = 0;
    const used = (): number => [...data].reduce((s, [k, v]) => s + k.length + v.length, 0);
    const storage = {
      get length() { return data.size; }, key: (i: number) => [...data.keys()][i] ?? null, clear: () => data.clear(),
      getItem: (k: string) => data.get(k) ?? null, removeItem: (k: string) => { data.delete(k); },
      setItem: (k: string, v: string) => { const b = data.get(k); const g = k.length + v.length - (b === undefined ? 0 : k.length + b.length); if (used() + g > limit) throw new DOMException('full', 'QuotaExceededError'); data.set(k, v); },
    } as unknown as Storage;
    data.set(STORAGE_KEY, JSON.stringify(house));
    data.set(CAREER_STORAGE_KEY, 'z'.repeat(100_000));
    limit = used() + 150_000;
    expect(saveCareer({ ...EMPTY_CAREER, money: 5 }, { storage, house })).toBe(false);
    expect(lastCareerSaveFailure()).toBe('autosave-room');
    expect(limit - used()).toBe(150_000);
    expect(data.get(CAREER_STORAGE_KEY)).toBe('z'.repeat(100_000));
  });

  it('keeps every earlier copy, the oldest going only past the ring', () => {
    for (let i = 1; i <= MAX_UNREADABLE_COPIES + 1; i += 1) {
      localStorage.setItem(CAREER_STORAGE_KEY, `broken-${i}`);
      resetCareerStoreForTests();
      expect(saveCareer({ ...EMPTY_CAREER, money: i })).toBe(true);
    }
    expect(unreadableCopies()).toEqual(['broken-2', 'broken-3', 'broken-4', 'broken-5', 'broken-6']);
    expect(localStorage.getItem(CAREER_UNREADABLE_KEY)).toBe('broken-2');
    // The same broken record again is not copied twice.
    localStorage.setItem(CAREER_STORAGE_KEY, 'broken-6');
    resetCareerStoreForTests();
    saveCareer({ ...EMPTY_CAREER, money: 9 });
    expect(unreadableCopies()).toHaveLength(MAX_UNREADABLE_COPIES);
  });
});

describe('R6: a row opens only its own house', () => {
  it('never reuses a slot the history names, even once its house was deleted', () => {
    const a = finishCommission({ layout: makeLayout({ id: 'house-A', name: 'Job', commission: ref(1) }), commission: COMMISSION, ref: ref(1), result: result(3), name: 'Job' });
    if (!a.ok) throw new Error('a');
    deleteNamedLayout(a.libraryId);
    const b = finishCommission({ layout: makeLayout({ id: 'house-B', name: 'Job', commission: REF_B }), commission: COMMISSION, ref: REF_B, result: result(1), name: 'Job' });
    if (!b.ok) throw new Error('b');
    expect(b.libraryId).not.toBe(a.libraryId);
    const resolved = resolveFinishedHouses(loadCareer().history);
    expect(resolved.get(finishedHouseKey(a.entry))).toBeNull();
    expect(resolved.get(finishedHouseKey(b.entry))).toBe(b.libraryId);
    expect(b.entry.houseId).toBe('house-B');
  });

  it('says the house is gone once another house was saved over its slot', () => {
    const a = finishCommission({ layout: makeLayout({ id: 'house-A', name: 'Job' }), commission: COMMISSION, ref: ref(1), result: result(3), name: 'Job' });
    if (!a.ok) throw new Error('a');
    saveNamedLayout(makeLayout({ id: 'other', name: 'Job' }), 'Job');
    expect(resolveFinishedHouses(loadCareer().history).get(finishedHouseKey(a.entry))).toBeNull();
  });

  it('finds a house a backup restored under another name', () => {
    const current = makeLayout({ id: 'open', name: 'Open' });
    const job = makeLayout({ id: 'house-A', name: 'Job', commission: ref(1), floors: [{ ...makeLayout().floors[0]!, items: [makeItem({ id: 'sofa' })] }] });
    const a = finishCommission({ layout: job, commission: COMMISSION, ref: ref(1), result: result(3), name: 'Job' });
    if (!a.ok) throw new Error('a');
    const text = JSON.stringify(createBackup(current));
    localStorage.clear();
    resetCareerStoreForTests();
    saveNamedLayout(makeLayout({ id: 'someone-else', name: 'Job' }), 'Job');
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error('parse');
    restoreBackup(parsed.bundle, current);
    const row = loadCareer().history[0]!;
    const slot = resolveFinishedHouses([row]).get(finishedHouseKey(row));
    expect(slot).not.toBeNull();
    expect(slot).not.toBe(row.libraryId);
  });
});

describe('R6 (gate): the placement paths ask the same unlock rule', () => {
  it('refuses locked types in game mode only', () => {
    mode.current = 'game';
    expect(careerLockRefusal(['sofa', 'loveseat', 'pool'])).toBe('Unlocks at architect level 5. Finish commissions to earn reputation.');
    expect(careerLockRefusal(['sofa', 'chair'])).toBeNull();
    mode.current = 'home';
    expect(careerLockRefusal(['pool'])).toBeNull();
  });
});

describe('second review: a later edit never stands in for the finished house', () => {
  it('once houses carry their brief, a brief-less house with the same id is not it', () => {
    setHousesCarryBriefsForTests(true);
    const entry = finished({ ref: ref(1), libraryId: 'job', houseId: 'house-A' });
    saveCareer({ ...EMPTY_CAREER, money: 4_000, reputation: 20, history: [entry] });
    const store = (layout: ReturnType<typeof makeLayout>) => localStorage.setItem('standalone-room-organizer-library:job', JSON.stringify(layout));
    localStorage.setItem('standalone-room-organizer-library:_index', JSON.stringify({ entries: [{ id: 'job', name: 'Job', savedAt: 1, itemCount: 0, floorCount: 1 }] }));
    store(makeLayout({ id: 'house-A', name: 'Job' }));
    expect(resolveFinishedHouses([entry]).get(finishedHouseKey(entry))).toBeNull();
    setHousesCarryBriefsForTests(false);
    expect(resolveFinishedHouses([entry]).get(finishedHouseKey(entry))).toBe('job');
  });

  it('a listener that throws after the career write keeps the house and the pay together', () => {
    const deferred = vi.spyOn(globalThis, 'queueMicrotask').mockImplementation(() => undefined);
    const stop = subscribeCareer(() => {
      throw new Error('listener');
    });
    const outcome = finishCommission({ layout: makeLayout({ id: 'house-A', name: 'Job' }), commission: COMMISSION, ref: ref(1), result: result(3), name: 'Job' });
    stop();
    expect(outcome.ok).toBe(true);
    expect(listSavedLayouts()).toHaveLength(1);
    expect(loadCareer().money).toBe(4_000);
    expect(deferred).toHaveBeenCalledTimes(1);
  });
});
