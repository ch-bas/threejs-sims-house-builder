// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_CAREER, loadCareer, payFor, resetCareerStoreForTests } from '../lib/career/career-store';
import { commissionLayout, dailySeed, generateCommission } from '../lib/career/commissions';
import { practiceIfPlayed } from '../lib/career/daily';
import { subscribeNotices } from '../lib/editor-notices';
import { INITIAL_LAYOUT } from '../lib/initial-layout';
import { listSavedLayouts } from '../lib/library';
import { closeDailyOutcome, commissionOpen, handOverRefusalText, practiceHandedOver, resetPracticeForTests, settlePractice, settleHandOver } from './use-hand-over';
import { layoutStore } from './use-layout-store';
import { finishMoveIn, handOverCommission, mountMoveInDriverForTests, resetMoveInRevealForTests, type HandedOver } from './use-move-in-reveal';
import type { MoveInResult } from '../lib/career/types';

const COMMISSION = generateCommission(4242, 1);

function showHouse(startedAt = 1_000): void {
  layoutStore.setState({ layout: commissionLayout(COMMISSION, startedAt), activeFloorIndex: 0 });
}

/** Hand the house on screen over and press Continue: what the career is asked to settle. */
function handOverAndRate(): { result: MoveInResult; handed: HandedOver } {
  let rated: { result: MoveInResult; handed: HandedOver } | null = null;
  expect(handOverCommission({ onDone: (result, handed) => (rated = { result, handed }) })).toBeNull();
  finishMoveIn();
  if (!rated) throw new Error('not rated');
  return rated;
}

let stopDriver: () => void = () => undefined;

beforeEach(() => {
  localStorage.clear();
  resetCareerStoreForTests();
  resetMoveInRevealForTests();
  stopDriver = mountMoveInDriverForTests();
});

afterEach(() => {
  stopDriver();
  resetPracticeForTests();
  closeDailyOutcome();
  layoutStore.setState({ layout: INITIAL_LAYOUT, activeFloorIndex: 0 });
});

describe('the hand-over, wired (#1022–#1030)', () => {
  it('runs the day with the wishes, plays the reveal and settles once with payFor', () => {
    showHouse();
    const { result, handed } = handOverAndRate();
    // The day checked the client's wishes (K2's wishResults).
    expect(result.wishes.map((wish) => wish.id)).toEqual([...COMMISSION.wishes]);
    expect(handed.ref.id).toBe(COMMISSION.id);
    const cue = vi.fn();
    const outcome = settleHandOver(result, handed, cue);
    expect(outcome.ok).toBe(true);
    expect(loadCareer().money).toBe(payFor(COMMISSION, result).paid);
    expect(loadCareer().history.map((entry) => entry.ref.id)).toEqual([COMMISSION.id]);
    expect(listSavedLayouts()).toHaveLength(1);
  });

  it('pays nothing for an unlivable house: an empty lot has no toilet and no way in (dealbreaker)', () => {
    showHouse();
    const { result, handed } = handOverAndRate();
    expect(result.dealbreaker).toBe(true);
    expect(payFor(COMMISSION, result).paid).toBe(0);
    const outcome = settleHandOver(result, handed, vi.fn());
    expect(outcome.ok && outcome.pay.paid).toBe(0);
    expect(loadCareer().money).toBe(0);
  });

  it('refuses a commission id already in the history, however it was started: no double pay, no startedAt replay', () => {
    showHouse(1_000);
    const first = handOverAndRate();
    expect(settleHandOver(first.result, first.handed, vi.fn()).ok).toBe(true);
    const after = loadCareer();
    // The same house again: nothing plays.
    const onDone = vi.fn();
    expect(handOverCommission({ onDone })).toBe('already');
    // The same brief started again later.
    showHouse(9_999);
    expect(handOverCommission({ onDone })).toBe('already');
    expect(onDone).not.toHaveBeenCalled();
    expect(handOverRefusalText('already')).toMatch(/already handed over/);
    // Even a settle that got this far pays nothing again.
    const cue = vi.fn();
    const replay = settleHandOver(first.result, { ...first.handed, ref: { ...first.handed.ref, startedAt: 9_999 } }, cue);
    expect(replay).toEqual({ ok: false, reason: 'already' });
    expect(cue).toHaveBeenCalledWith('refused');
    expect(loadCareer()).toEqual(after);
  });

  it('refuses a house without a commission, and plays one reveal at a time', () => {
    layoutStore.setState({ layout: INITIAL_LAYOUT, activeFloorIndex: 0 });
    expect(handOverCommission()).toBe('noCommission');
    showHouse();
    expect(handOverCommission()).toBeNull();
    expect(handOverCommission()).toBe('busy');
    finishMoveIn();
    expect(loadCareer()).toEqual(EMPTY_CAREER);
  });
});

describe('a daily brief played again is practice (#1027)', () => {
  const DAY = '2026-11-29';
  const DAILY = generateCommission(dailySeed(DAY), 2, { daily: DAY });

  it('is rated but never paid: no money, no history, no streak, and the card gives way in this tab', () => {
    // The first play: paid and counted.
    layoutStore.setState({ layout: commissionLayout(DAILY, 1_000), activeFloorIndex: 0 });
    const first = handOverAndRate();
    expect(settleHandOver(first.result, first.handed, vi.fn(), () => new Date(2026, 10, 29)).ok).toBe(true);
    closeDailyOutcome();
    const paid = loadCareer();
    expect(paid.history).toHaveLength(1);
    expect(paid.daily).toEqual({ lastDate: DAY, streak: 1 });
    const libraryAfterPaid = listSavedLayouts().length;

    // Play again: the start marks it practice, and the hand-over plays.
    const again = practiceIfPlayed(DAILY, loadCareer());
    expect(again.practice).toBe(true);
    const house = commissionLayout(again, 2_000);
    layoutStore.setState({ layout: house, activeFloorIndex: 0 });
    expect(commissionOpen(house, loadCareer())).toBe(true);
    const run = handOverAndRate();
    expect(run.handed.ref.practice).toBe(true);
    expect(run.handed.commission.practice).toBe(true);

    const notices: string[] = [];
    const stop = subscribeNotices((notice) => notices.push(notice.message));
    settlePractice(run.handed);
    stop();
    expect(notices).toEqual(['Practice run done: nothing was paid or counted.']);
    // Nothing went into the career or the library.
    expect(loadCareer()).toEqual(paid);
    expect(listSavedLayouts()).toHaveLength(libraryAfterPaid);
    // The card gives way to the daily brief and the offers.
    expect(practiceHandedOver(house)).toBe(true);
    expect(commissionOpen(house, loadCareer())).toBe(false);
    // It can be handed over again as practice (never refused as paid before).
    expect(handOverCommission()).toBeNull();
    finishMoveIn();
  });

  it('a practice flag never makes another house open or settled', () => {
    const plain = commissionLayout(COMMISSION, 1_000);
    expect(practiceHandedOver(plain)).toBe(false);
    expect(commissionOpen(plain, loadCareer())).toBe(true);
    expect(commissionOpen(INITIAL_LAYOUT, loadCareer())).toBe(false);
  });
});
