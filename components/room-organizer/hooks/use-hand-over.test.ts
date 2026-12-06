// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_CAREER, loadCareer, payFor, resetCareerStoreForTests } from '../lib/career/career-store';
import { commissionLayout, dailySeed, generateCommission } from '../lib/career/commissions';
import { practiceIfPlayed } from '../lib/career/daily';
import { subscribeNotices } from '../lib/editor-notices';
import { INITIAL_LAYOUT } from '../lib/initial-layout';
import { listSavedLayouts } from '../lib/library';
import { readRevealView, type MoveInSettlement } from './move-in-reveal-store';
import { announceHandOver, closeDailyOutcome, readDailyOutcome, commissionOpen, handOverRefusalText, practiceHandedOver, resetPracticeForTests, settlementOf, settlePractice, settleHandOver } from './use-hand-over';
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
    expect(settleHandOver(first.result, first.handed, vi.fn()).ok).toBe(true);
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

describe('the client’s terms hold at hand-over (#1129)', () => {
  it('refuses, with the reason, while the funds are raised, the budget is off or the lot resized; nothing plays or pays', () => {
    const house = commissionLayout(COMMISSION, 1_000);
    const broken = [
      { ...house, budget: { writeOff: 0, amount: 100_000_000 } },
      { ...house, budget: { writeOff: 0, amount: COMMISSION.budget, enabled: false as const } },
      { ...house, width: house.width + 1 },
    ];
    for (const layout of broken) {
      layoutStore.setState({ layout, activeFloorIndex: 0 });
      const settle = vi.fn(() => undefined);
      expect(handOverCommission({ settle })).toBe('terms');
      expect(settle).not.toHaveBeenCalled();
      expect(readRevealView().request).toBeNull();
      expect(handOverRefusalText('terms')).toMatch(/^Outside the client's terms: /);
    }
    expect(loadCareer()).toEqual(EMPTY_CAREER);
    expect(listSavedLayouts()).toHaveLength(0);
  });
});

describe('the hand-over is settled before the reveal plays (#1130)', () => {
  it('records pay, reputation and history at Hand over: a reload mid-reveal keeps it', () => {
    showHouse();
    let settled: MoveInSettlement | undefined;
    const refusal = handOverCommission({
      settle: (result, handed) => {
        const outcome = settleHandOver(result, handed, vi.fn());
        if (!outcome.ok) return null;
        settled = settlementOf(outcome);
        return settled;
      },
    });
    expect(refusal).toBeNull();
    // Recorded while the reveal still plays: no Continue needed.
    expect(loadCareer().history.map((entry) => entry.ref.id)).toEqual([COMMISSION.id]);
    expect(commissionOpen(layoutStore.getState().layout, loadCareer())).toBe(false);
    // The card is handed what was recorded (#1136).
    expect(readRevealView().request?.settled).toEqual(settled);
    expect(settled).toMatchObject({ levelBefore: 1, levelAfter: 1, reputation: 0, reputationDelta: 0 });
    finishMoveIn();
    expect(loadCareer().history).toHaveLength(1);
  });

  it('plays nothing when the career refuses to record it', () => {
    showHouse();
    expect(handOverCommission({ settle: () => null })).toBe('refused');
    expect(readRevealView().request).toBeNull();
    expect(handOverRefusalText('refused')).toBeNull();
  });

  it('says the pay after the card, and the lost level only when the card was not read', () => {
    showHouse();
    const { result, handed } = handOverAndRate();
    const outcome = settleHandOver(result, handed, vi.fn());
    if (!outcome.ok) throw new Error('not settled');
    const notices: string[] = [];
    const stop = subscribeNotices((notice) => notices.push(notice.message));
    // The card said the level change: no second time.
    announceHandOver({ ...outcome, levelBefore: 3, levelAfter: 2 }, result, handed, { cardShown: true });
    expect(notices).toEqual([expect.stringMatching(/^Paid /)]);
    notices.length = 0;
    // Another house loaded over the reveal: notices only.
    announceHandOver({ ...outcome, levelBefore: 3, levelAfter: 2 }, result, handed, { cardShown: false });
    stop();
    expect(notices).toEqual([expect.stringMatching(/^Paid /), 'Back to architect level 2. Reach level 3 again to unlock: corner lots, more of the catalogue.']);
  });

  it('opens no daily result card over another house loaded over the reveal', () => {
    const DAY = '2026-11-29';
    const daily = generateCommission(dailySeed(DAY), 2, { daily: DAY });
    layoutStore.setState({ layout: commissionLayout(daily, 1_000), activeFloorIndex: 0 });
    const { result, handed } = handOverAndRate();
    const outcome = settleHandOver(result, handed, vi.fn());
    if (!outcome.ok) throw new Error('not settled');
    announceHandOver(outcome, result, handed, { cardShown: false });
    expect(readDailyOutcome()).toBeNull();
    announceHandOver(outcome, result, handed, { cardShown: true });
    expect(readDailyOutcome()).not.toBeNull();
  });
});
