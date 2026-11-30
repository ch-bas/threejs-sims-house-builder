// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_CAREER, loadCareer, payFor, resetCareerStoreForTests } from '../lib/career/career-store';
import { commissionLayout, generateCommission } from '../lib/career/commissions';
import { INITIAL_LAYOUT } from '../lib/initial-layout';
import { listSavedLayouts } from '../lib/library';
import { closeDailyOutcome, handOverRefusalText, settleHandOver } from './use-hand-over';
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
