// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../__testfixtures__/fixtures';
import { createBackup, describeRestore, parseBackup, restoreBackup, summarizeBackup } from '../backup';
import { describeContents } from '../backup-file';
import { STORAGE_KEY } from '../constants';
import { listSavedLayouts, loadNamedLayout } from '../library';
import { resetTourPhaseForTests, setTourPhase } from '../tour-session';
import { VERSION_HISTORY_STORAGE_KEY, listSnapshots, recordSnapshot } from '../version-history';
import {
  CAREER_STORAGE_KEY,
  CAREER_UNREADABLE_KEY,
  EMPTY_CAREER,
  MAX_CAREER_HISTORY,
  finishCommission,
  finishFailureMessage,
  hasFinishedId,
  lastCareerSaveFailure,
  loadCareer,
  mergeCareer,
  parseCareer,
  payFor,
  resetCareerStoreForTests,
  saveCareer,
  setActiveCommission,
  settle,
  subscribeCareer,
  updateCareer,
} from './career-store';
import { levelFor } from './levels';
import type { CareerState, Commission, CommissionRef, FinishedCommission, MoveInResult } from './types';

const COMMISSION: Commission = {
  id: 'c-7-1',
  seed: 7,
  level: 1,
  householdKey: 'hh0',
  residents: [{ id: 'r0', nameKey: 'n0', age: 30, traits: ['cook'] }],
  lot: { kind: 'starter', width: 8, depth: 6, floors: 1 },
  budget: 20_000,
  fee: 4_000,
  wishes: ['kitchenWithWorktop', 'underBudget'],
};

function ref(startedAt = 1_000, id = 'c-7-1'): CommissionRef {
  return { id, seed: 7, level: 1, startedAt };
}

function result(stars: 1 | 2 | 3, leftover = 0): MoveInResult {
  return { stars, score: stars * 30, wishes: [], findings: [], events: [], leftover };
}

function finished(overrides: Partial<FinishedCommission> = {}): FinishedCommission {
  return { ref: ref(), stars: 3, score: 90, paid: 4_000, reputationDelta: 20, libraryId: 'lib', finishedAt: 2_000, ...overrides };
}

/** An in-memory Storage that refuses writes past `limit` characters of key plus value. */
function quotaStore(initialLimit: number): Storage & { data: Map<string, string>; limit: number; used(): number } {
  const data = new Map<string, string>();
  const used = (): number => [...data].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  const store = {
    data,
    limit: initialLimit,
    used,
    get length() {
      return data.size;
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
    setItem: (key: string, value: string) => {
      const before = data.get(key);
      const growth = key.length + value.length - (before === undefined ? 0 : key.length + before.length);
      if (used() + growth > store.limit) throw new DOMException('full', 'QuotaExceededError');
      data.set(key, value);
    },
  };
  return store as unknown as Storage & { data: Map<string, string>; limit: number; used(): number };
}

beforeEach(() => {
  localStorage.clear();
  resetCareerStoreForTests();
  resetTourPhaseForTests();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the career record', () => {
  it('reads back what was saved, as the same object while unchanged', () => {
    const state: CareerState = { ...EMPTY_CAREER, money: 1200, reputation: 30, history: [finished()] };
    expect(saveCareer(state)).toBe(true);
    const first = loadCareer();
    expect(first).toEqual(state);
    expect(loadCareer()).toBe(first);
  });

  it('starts fresh when nothing is stored, and never writes on a read', () => {
    expect(loadCareer()).toEqual(EMPTY_CAREER);
    expect(localStorage.getItem(CAREER_STORAGE_KEY)).toBeNull();
  });

  it('validates: a record of the wrong shape reads as a fresh career, a bad history entry is left out', () => {
    expect(parseCareer({ version: 1, money: 'lots', reputation: 0, history: [] })).toBeNull();
    expect(parseCareer({ version: 1, money: 0, reputation: -5, history: [] })).toBeNull();
    expect(parseCareer([])).toBeNull();
    const parsed = parseCareer({
      version: 1,
      money: 10,
      reputation: 5,
      history: [finished(), { ...finished({ ref: ref(5) }), stars: 4 }, { nonsense: true }, finished()],
      active: { id: '', seed: 1, level: 1, startedAt: 0 },
      daily: { lastDate: 'yesterday', streak: 2 },
      extra: 'ignored',
    });
    expect(parsed).toEqual({ version: 1, money: 10, reputation: 5, history: [finished()] });
  });

  it('keeps an unreadable record aside before the first write over it', () => {
    localStorage.setItem(CAREER_STORAGE_KEY, '{"broken":');
    expect(loadCareer()).toEqual(EMPTY_CAREER);
    expect(saveCareer({ ...EMPTY_CAREER, money: 5 })).toBe(true);
    expect(localStorage.getItem(CAREER_UNREADABLE_KEY)).toBe('{"broken":');
    expect(loadCareer().money).toBe(5);
  });

  it('never writes over a career a newer version saved', () => {
    const newer = JSON.stringify({ version: 2, money: 900, reputation: 40, history: [], perks: ['x'] });
    localStorage.setItem(CAREER_STORAGE_KEY, newer);
    expect(loadCareer().money).toBe(900);
    expect(saveCareer({ ...EMPTY_CAREER, money: 1 })).toBe(false);
    expect(lastCareerSaveFailure()).toBe('newer');
    expect(localStorage.getItem(CAREER_STORAGE_KEY)).toBe(newer);
  });

  it('writes nothing during a share-link tour', () => {
    setTourPhase('touring');
    expect(saveCareer({ ...EMPTY_CAREER, money: 5 })).toBe(false);
    expect(lastCareerSaveFailure()).toBe('touring');
    expect(setActiveCommission(ref())).toBe(false);
    expect(localStorage.getItem(CAREER_STORAGE_KEY)).toBeNull();
    const outcome = finishCommission({ layout: makeLayout(), commission: COMMISSION, ref: ref(), result: result(3), name: 'Job' });
    expect(outcome.ok).toBe(false);
    expect(listSavedLayouts()).toEqual([]);
  });

  it('tells subscribers about a write here and in another tab', () => {
    const listener = vi.fn();
    const stop = subscribeCareer(listener);
    saveCareer({ ...EMPTY_CAREER, money: 5 });
    expect(listener).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new StorageEvent('storage', { key: CAREER_STORAGE_KEY }));
    expect(listener).toHaveBeenCalledTimes(2);
    window.dispatchEvent(new StorageEvent('storage', { key: 'something-else' }));
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    saveCareer({ ...EMPTY_CAREER, money: 6 });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('updates from the stored record, so another tab’s write is not lost', () => {
    saveCareer({ ...EMPTY_CAREER, money: 100 });
    // Another tab pays in meanwhile.
    localStorage.setItem(CAREER_STORAGE_KEY, JSON.stringify({ ...EMPTY_CAREER, money: 300 }));
    const after = updateCareer((state) => ({ ...state, reputation: state.reputation + 1 }));
    expect(after).toEqual({ ...EMPTY_CAREER, money: 300, reputation: 1 });
  });

  it('marks and clears the commission being played', () => {
    expect(setActiveCommission(ref())).toBe(true);
    expect(loadCareer().active).toEqual(ref());
    expect(setActiveCommission(null)).toBe(true);
    expect(loadCareer().active).toBeUndefined();
  });
});

describe('a full storage', () => {
  const house = makeLayout({ id: 'open-house', name: 'Open' });

  it('gives way to the career by dropping restore points, never the house save', () => {
    const storage = quotaStore(10_000_000);
    const houseJson = JSON.stringify(house);
    storage.setItem(STORAGE_KEY, houseJson);
    for (let i = 0; i < 10; i += 1) {
      const items = Array.from({ length: 150 }, (_, n) => makeItem({ id: `p${i}-${n}`, position: { x: n % 8, z: 1 } }));
      recordSnapshot(makeLayout({ id: 'open-house', name: 'Open', floors: [makeFloor({ items })] }), { storage, force: true, now: () => i * 1_000 });
    }
    const pointsBefore = listSnapshots({ storage }).length;
    expect(pointsBefore).toBeGreaterThan(2);
    const big: CareerState = {
      ...EMPTY_CAREER,
      money: 1,
      history: Array.from({ length: MAX_CAREER_HISTORY }, (_, i) => finished({ ref: ref(i), libraryId: `lib-${'y'.repeat(150)}-${i}` })),
    };
    // Full but for half the career: only restore points can make the room.
    storage.limit = storage.used() + JSON.stringify(big).length / 2;
    expect(saveCareer(big, { storage, house })).toBe(true);
    expect(listSnapshots({ storage }).length).toBeLessThan(pointsBefore);
    expect(storage.getItem(STORAGE_KEY)).toBe(houseJson);
    expect(loadCareer({ storage }).history).toHaveLength(MAX_CAREER_HISTORY);
  });

  it('refuses to grow when the house would have no room left to autosave, and changes nothing', () => {
    const storage = quotaStore(65_000);
    const houseJson = JSON.stringify(house);
    storage.setItem(STORAGE_KEY, houseJson);
    const small: CareerState = { ...EMPTY_CAREER, money: 1 };
    // The autosave keeps at least 64 K of room to grow into: 65 K in all leaves less.
    expect(saveCareer(small, { storage, house })).toBe(false);
    expect(lastCareerSaveFailure()).toBe('autosave-room');
    expect(storage.getItem(CAREER_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(STORAGE_KEY)).toBe(houseJson);
  });

  it('says so when storage is full', () => {
    const storage = quotaStore(10);
    expect(saveCareer({ ...EMPTY_CAREER, money: 1 }, { storage })).toBe(false);
    expect(lastCareerSaveFailure()).toBe('quota');
    expect(storage.data.has(VERSION_HISTORY_STORAGE_KEY)).toBe(false);
  });
});

describe('settling a hand-over', () => {
  it('pays the fee by stars plus a tenth of the leftover, up to half the fee, scaled by stars', () => {
    expect(payFor(COMMISSION, result(3))).toEqual({ fee: 4_000, bonus: 0, paid: 4_000 });
    expect(payFor(COMMISSION, result(3, 5_000))).toEqual({ fee: 4_000, bonus: 500, paid: 4_500 });
    expect(payFor(COMMISSION, result(3, 20_000))).toEqual({ fee: 4_000, bonus: 2_000, paid: 6_000 });
    expect(payFor(COMMISSION, result(2, 5_000))).toEqual({ fee: 3_000, bonus: 250, paid: 3_250 });
    expect(payFor(COMMISSION, result(2, 900_000))).toEqual({ fee: 3_000, bonus: 1_000, paid: 4_000 });
    expect(payFor(COMMISSION, result(1, 5_000))).toEqual({ fee: 1_600, bonus: 0, paid: 1_600 });
    expect(payFor(COMMISSION, result(3, -50))).toEqual({ fee: 4_000, bonus: 0, paid: 4_000 });
  });

  it('pays nothing for a dealbreaker, fee and bonus, whatever the stars', () => {
    const unlivable = (stars: 1 | 2 | 3) => ({ ...result(stars, COMMISSION.budget), dealbreaker: true as const });
    for (const stars of [1, 2, 3] as const) expect(payFor(COMMISSION, unlivable(stars))).toEqual({ fee: 0, bonus: 0, paid: 0 });
  });

  it('a dealbreaker costs the 1-star reputation, may drop the level, never goes below zero', () => {
    const atLevel2: CareerState = { ...EMPTY_CAREER, money: 9_000, reputation: 30 };
    const after = settle(atLevel2, COMMISSION, ref(1), { ...result(3, 5_000), dealbreaker: true }, 'l', 10);
    expect(after.money).toBe(9_000);
    expect(after.reputation).toBe(20);
    expect(levelFor(after.reputation).level).toBe(1);
    expect(after.history[0]).toMatchObject({ stars: 1, paid: 0, reputationDelta: -10 });
    // Can't be farmed: a second unlivable plot pays nothing again, and reputation stops at zero.
    const low = settle({ ...EMPTY_CAREER, reputation: 5 }, COMMISSION, ref(2), { ...result(1, COMMISSION.budget), dealbreaker: true }, 'l', 11);
    expect(low).toMatchObject({ money: 0, reputation: 0 });
    expect(low.history[0]?.reputationDelta).toBe(-5);
  });

  it('records a dealbreaker hand-over through finishCommission, paying nothing', () => {
    saveCareer({ ...EMPTY_CAREER, money: 100, reputation: 30 });
    const outcome = finishCommission({ layout: makeLayout({ id: 'empty-plot' }), commission: COMMISSION, ref: ref(7), result: { ...result(1, COMMISSION.budget), dealbreaker: true }, name: 'Empty' });
    expect(outcome.ok).toBe(true);
    expect(loadCareer()).toMatchObject({ money: 100, reputation: 20 });
    const odd = finishCommission({ layout: makeLayout({ id: 'odd' }), commission: COMMISSION, ref: ref(8, 'c-8-1'), result: { ...result(1), dealbreaker: 'yes' as unknown as true }, name: 'Odd' });
    expect(odd).toEqual({ ok: false, reason: 'invalid' });
  });

  it('pays an empty plot handed over (all the budget left, one star) only 0.4 × the fee', () => {
    const pay = payFor(COMMISSION, result(1, COMMISSION.budget));
    expect(pay).toEqual({ fee: 1_600, bonus: 0, paid: 0.4 * COMMISSION.fee });
    // Well below a perfect job that spent everything.
    expect(pay.paid).toBeLessThan(payFor(COMMISSION, result(3, 0)).paid / 2);
  });

  it('never pays past the ceiling: a fee that would is refused as a hand-over', () => {
    const huge = { ...COMMISSION, fee: 1e9, budget: 1e12 };
    expect(payFor(huge, result(3, 1e12)).paid).toBe(1.5e9);
    expect(settle(EMPTY_CAREER, huge, ref(), result(3, 1e12), 'l', 1)).toBe(EMPTY_CAREER);
    expect(settle(EMPTY_CAREER, huge, ref(), result(1, 1e12), 'l', 1).money).toBe(4e8);
  });

  it('raises reputation with stars and lowers it for one star, never below zero', () => {
    const three = settle(EMPTY_CAREER, COMMISSION, ref(1), result(3), 'a', 10);
    expect(three.reputation).toBe(20);
    expect(three.money).toBe(4_000);
    const two = settle(three, COMMISSION, ref(2, 'c-2-1'), result(2), 'b', 20);
    expect(two.reputation).toBe(30);
    const one = settle(two, COMMISSION, ref(3, 'c-3-1'), result(1), 'c', 30);
    expect(one.reputation).toBe(20);
    expect(one.history.map((entry) => entry.reputationDelta)).toEqual([20, 10, -10]);
    const floor = settle(EMPTY_CAREER, COMMISSION, ref(4), result(1), 'd', 40);
    expect(floor.reputation).toBe(0);
    expect(floor.history[0]?.reputationDelta).toBe(0);
  });

  it('pays a commission once, and clears it as the one being played', () => {
    const playing: CareerState = { ...EMPTY_CAREER, active: ref(1) };
    const once = settle(playing, COMMISSION, ref(1), result(3), 'a', 10);
    expect(once.active).toBeUndefined();
    expect(settle(once, COMMISSION, ref(1), result(3), 'a2', 11)).toBe(once);
    // Another commission being played stays.
    const other = settle({ ...EMPTY_CAREER, active: ref(9, 'c-9-1') }, COMMISSION, ref(1), result(3), 'a', 10);
    expect(other.active).toEqual(ref(9, 'c-9-1'));
  });

  it('keeps the newest history only, with every coin earned', () => {
    let state = EMPTY_CAREER;
    for (let i = 0; i < MAX_CAREER_HISTORY + 5; i += 1) state = settle(state, COMMISSION, ref(i, `c-${i}-1`), result(3), `l${i}`, i);
    expect(state.history).toHaveLength(MAX_CAREER_HISTORY);
    expect(state.history[0]?.ref.startedAt).toBe(5);
    expect(state.money).toBe((MAX_CAREER_HISTORY + 5) * 4_000);
  });
});

describe('finishing a commission', () => {
  const layout = makeLayout({ id: 'job-house', name: 'The Okafor house' });

  it('saves the house as its own library entry and pays the career', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(makeLayout({ id: 'free-build', name: 'My Home' })));
    const outcome = finishCommission({ layout, commission: COMMISSION, ref: ref(), result: result(3, 1_000), name: 'The Okafor house', at: 5_000 });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.pay.paid).toBe(4_100);
    expect(outcome.levelBefore).toBe(1);
    expect(loadNamedLayout(outcome.libraryId)?.id).toBe('job-house');
    expect(loadCareer()).toMatchObject({ money: 4_100, reputation: 20 });
    expect(loadCareer().history[0]).toMatchObject({ libraryId: outcome.libraryId, stars: 3, finishedAt: 5_000 });
    // The free-build house is untouched.
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}').id).toBe('free-build');
  });

  it('never saves over another library entry of the same name', () => {
    const first = finishCommission({ layout, commission: COMMISSION, ref: ref(1), result: result(2), name: 'Job' });
    const second = finishCommission({ layout, commission: COMMISSION, ref: ref(2, 'c-8-1'), result: result(2), name: 'Job' });
    expect(first.ok && second.ok).toBe(true);
    expect(listSavedLayouts().map((entry) => entry.name).sort()).toEqual(['Job', 'Job (2)']);
  });

  it('pays a commission id once: a copy or the same brief started again is refused (no startedAt replay)', () => {
    const first = finishCommission({ layout, commission: COMMISSION, ref: ref(1_000), result: result(3), name: 'Job' });
    expect(first.ok).toBe(true);
    // The same brief taken again later, and a copy of the house with a new id.
    const replay = finishCommission({ layout, commission: COMMISSION, ref: ref(9_000), result: result(3), name: 'Job' });
    const copy = finishCommission({ layout: { ...layout, id: 'copy' }, commission: COMMISSION, ref: ref(1_000), result: result(3), name: 'Job copy' });
    expect(replay).toEqual({ ok: false, reason: 'already' });
    expect(copy).toEqual({ ok: false, reason: 'already' });
    expect(hasFinishedId(loadCareer(), 'c-7-1')).toBe(true);
    expect(loadCareer().money).toBe(4_000);
    expect(loadCareer().history).toHaveLength(1);
    expect(listSavedLayouts()).toHaveLength(1);
    // settle refuses it too, whatever calls it.
    const state = loadCareer();
    expect(settle(state, COMMISSION, ref(9_000), result(3), 'x', 1)).toBe(state);
  });

  it('pays nothing and saves nothing for a house already handed over', () => {
    finishCommission({ layout, commission: COMMISSION, ref: ref(), result: result(3), name: 'Job' });
    const again = finishCommission({ layout, commission: COMMISSION, ref: ref(), result: result(3), name: 'Job' });
    expect(again).toEqual({ ok: false, reason: 'already' });
    expect(listSavedLayouts()).toHaveLength(1);
    expect(loadCareer().money).toBe(4_000);
    expect(finishFailureMessage({ ok: false, reason: 'already' })).toMatch(/already handed over/);
  });

  it('takes the library entry back out when the career can’t be stored', () => {
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === CAREER_STORAGE_KEY) throw new DOMException('full', 'QuotaExceededError');
      setItem.call(this, key, value);
    });
    const outcome = finishCommission({ layout, commission: COMMISSION, ref: ref(), result: result(3), name: 'Job' });
    expect(outcome).toEqual({ ok: false, reason: 'career', failure: 'quota' });
    expect(listSavedLayouts()).toEqual([]);
    expect(loadCareer()).toEqual(EMPTY_CAREER);
  });
});

describe('backups', () => {
  const current = makeLayout({ id: 'open', name: 'Open' });

  it('a browser without a career takes the backup’s, without its commission in progress', () => {
    const incoming: CareerState = { ...EMPTY_CAREER, money: 50, reputation: 20, history: [finished()], active: ref(9) };
    const { state, added } = mergeCareer(EMPTY_CAREER, incoming);
    expect(state).toEqual({ ...EMPTY_CAREER, money: 50, reputation: 20, history: [finished()] });
    expect(added).toBe(1);
  });

  it('adds only the finished houses this browser lacks, with their pay and reputation', () => {
    const local: CareerState = { ...EMPTY_CAREER, money: 4_000, reputation: 20, history: [finished()], active: ref(50) };
    const extra = finished({ ref: ref(3_000), paid: 1_500, reputationDelta: 10, finishedAt: 1_500 });
    const incoming: CareerState = { ...EMPTY_CAREER, money: 5_500, reputation: 30, history: [finished(), extra] };
    const { state, added } = mergeCareer(local, incoming);
    expect(added).toBe(1);
    expect(state.money).toBe(5_500);
    expect(state.reputation).toBe(30);
    expect(state.history.map((entry) => entry.ref.startedAt)).toEqual([3_000, 1_000]);
    expect(state.active).toEqual(ref(50));
    expect(mergeCareer(state, incoming).state).toBe(state);
  });

  it('survive a backup and a restore into a fresh browser, and a second restore adds nothing', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    finishCommission({ layout: makeLayout({ id: 'job', name: 'Job' }), commission: COMMISSION, ref: ref(), result: result(3), name: 'Job' });
    const bundle = createBackup(current);
    expect(bundle.career).toBeDefined();
    const text = JSON.stringify(bundle);

    localStorage.clear();
    resetCareerStoreForTests();
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error(parsed.reason);
    expect(summarizeBackup(parsed.bundle).career).toBe(1);
    expect(describeContents(summarizeBackup(parsed.bundle))).toContain('your architect career (1 finished house)');
    const report = restoreBackup(parsed.bundle, current);
    expect(report.career).toBe(1);
    expect(describeRestore(report)).toContain('1 finished house for your career');
    expect(loadCareer()).toMatchObject({ money: 4_000, reputation: 20 });
    // The house came back too, so the history row can reopen it.
    const libraryId = loadCareer().history[0]?.libraryId ?? '';
    expect(listSavedLayouts().some((entry) => entry.name === 'Job')).toBe(true);
    expect(libraryId).not.toBe('');

    const again = restoreBackup(parsed.bundle, current);
    expect(again.career).toBe(0);
    expect(loadCareer().money).toBe(4_000);
  });

  it('counts a career part that isn’t one as unreadable, and backs up nothing when there is no career', () => {
    expect(createBackup(current).career).toBeUndefined();
    const bundle = { ...createBackup(current), career: { version: 1, money: 'no' } };
    const parsed = parseBackup(JSON.stringify(bundle));
    if (!parsed.ok) throw new Error(parsed.reason);
    expect(parsed.bundle.career).toBeUndefined();
    expect(parsed.bundle.invalid).toBe(1);
  });
});
