import { useSyncExternalStore } from 'react';
import { useRoomEditor } from '../contexts';
import { finishCommission, finishFailureMessage, hasFinishedId, loadCareer, type FinishOutcome } from '../lib/career/career-store';
import { commissionHouseName } from '../lib/career/commissions';
import { commitDaily, dailyResultOf, dailyStreak, localDateKey } from '../lib/career/daily';
import { rankedReasons } from '../lib/career/move-in';
import { findingLine, findingText, residentNamer } from '../lib/career/move-in-text';
import { householdLabel, residentName } from '../lib/career/names';
import { unlockList, unlocksAt } from '../lib/career/unlocks';
import { createChannel, notify, notifyRefused, type RefusedCue } from '../lib/editor-notices';
import { formatMoney } from '../lib/format';
import { t } from '../lib/i18n';
import { countEvent } from '../lib/visit-count';
import { useEvent } from './use-event';
import { handOverCommission } from './use-move-in-reveal';
import type { HandedOver, HandOverRefusal, RevealTexts } from './move-in-reveal-store';
import type { DailyResult } from '../lib/career/daily-result';
import type { CareerState, Commission, MoveInResult } from '../lib/career/types';
import type { RoomLayout } from '../lib/types';

/*
 * The hand-over, wired end to end (#1022–#1030): the commission card's Hand
 * over runs the day (`handOverCommission`: K3's `runMoveIn` with K2's
 * `wishResults`), the reveal plays it and ends on the move-in card, and
 * its Continue settles the career (`finishCommission`: the house to the
 * library, the pay by `payFor`, reputation, history). A daily brief also
 * counts in the streak and shows its result card. Game mode only: the
 * card that calls this is only mounted there.
 */

/** Words the reveal says: the residents' names and their lines, in the language shown. */
export function revealTexts(commission: Commission): RevealTexts {
  const nameOf = residentNamer(commission.residents, (resident) => residentName(resident.nameKey));
  return {
    resident: (resident) => residentName(resident.nameKey),
    household: () => householdLabel(commission.householdKey, commission.residents.length),
    finding: (finding) => findingLine(finding, nameOf),
  };
}

/** What the daily result card shows after a daily brief's hand-over (#1027). */
export interface DailyOutcome {
  readonly result: DailyResult;
  readonly layout: RoomLayout;
  readonly topReason: string | null;
  readonly streak: number;
}

let dailyOutcome: DailyOutcome | null = null;
const dailyChanged = createChannel<void>();

function setDailyOutcome(next: DailyOutcome | null): void {
  dailyOutcome = next;
  dailyChanged.emit();
}

/** The daily result to show, until its Continue. */
export function useDailyOutcome(): DailyOutcome | null {
  return useSyncExternalStore(
    (listener) => dailyChanged.subscribe(listener),
    () => dailyOutcome,
    () => null
  );
}

export function closeDailyOutcome(): void {
  setDailyOutcome(null);
}

/** Why a hand-over didn't start, in words; null when it says nothing (one already playing). */
export function handOverRefusalText(reason: HandOverRefusal): string | null {
  switch (reason) {
    case 'already':
      return t('careerProgress.alreadyHandedOver');
    case 'touring':
      return t('careerProgress.notWhileTouring');
    case 'busy':
    case 'noCommission':
      return null;
  }
}

/**
 * Settle a rated hand-over with the career (after the move-in card's
 * Continue). Says what was paid, and a new level; a refusal says why.
 */
export function settleHandOver(result: MoveInResult, handed: HandedOver, playCue: RefusedCue, now: () => Date = () => new Date()): FinishOutcome {
  const { layout, commission, ref } = handed;
  const outcome = finishCommission({ layout, commission, ref, result, name: layout.name || commissionHouseName(commission) });
  if (!outcome.ok) {
    notifyRefused(finishFailureMessage(outcome, layout), playCue);
    return outcome;
  }
  countEvent('hand-over');
  notify(t('careerProgress.paid', { amount: formatMoney(outcome.pay.paid) }), 'success');
  if (outcome.levelAfter > outcome.levelBefore) {
    const opens = unlocksAt(outcome.levelAfter);
    notify(t('careerProgress.levelReached', { level: outcome.levelAfter, list: opens ? unlockList(opens) : '' }), 'success');
  }
  const daily = dailyResultOf(commission, result);
  if (daily && commission.daily) {
    commitDaily(commission.daily);
    const nameOf = residentNamer(commission.residents, (resident) => residentName(resident.nameKey));
    const top = rankedReasons(result.findings)[0];
    setDailyOutcome({ result: daily, layout, topReason: top ? findingText(top.finding, nameOf) : null, streak: dailyStreak(loadCareer(), localDateKey(now())) });
  }
  return outcome;
}

/*
 * Practice runs handed over in this tab (#1027), by house and start: the
 * commission card gives way to the daily brief and the offers, as after a
 * paid hand-over. Nothing of it is stored; a reload shows the practice
 * house's card again, to hand over once more if the player likes.
 */
const practiceDone = new Set<string>();
const practiceChanged = createChannel<void>();

function practiceKey(layout: Pick<RoomLayout, 'id' | 'commission'>): string {
  return `${layout.id ?? ''}|${layout.commission?.startedAt ?? ''}`;
}

/** Whether the house's practice run was handed over in this tab. */
export function practiceHandedOver(layout: Pick<RoomLayout, 'id' | 'commission'>): boolean {
  return layout.commission?.practice === true && practiceDone.has(practiceKey(layout));
}

/** Re-renders on a practice hand-over; returns `practiceHandedOver` for the house. */
export function usePracticeHandedOver(layout: Pick<RoomLayout, 'id' | 'commission'>): boolean {
  return useSyncExternalStore(
    (listener) => practiceChanged.subscribe(listener),
    () => practiceHandedOver(layout),
    () => false
  );
}

/**
 * Whether the house's commission is still to hand over: not in the career
 * history, or a practice run not handed over in this tab.
 */
export function commissionOpen(layout: Pick<RoomLayout, 'id' | 'commission'>, career: CareerState, practiceShown = practiceHandedOver(layout)): boolean {
  const ref = layout.commission;
  if (!ref) return false;
  return ref.practice ? !practiceShown : !hasFinishedId(career, ref.id);
}

/**
 * A practice run rated (after the move-in card's Continue): nothing is
 * paid, stored or counted; the notice says so.
 */
export function settlePractice(handed: HandedOver): void {
  practiceDone.add(practiceKey(handed.layout));
  practiceChanged.emit();
  notify(t('careerDaily.practiceDone'), 'info');
}

/** Tests only. */
export function resetPracticeForTests(): void {
  practiceDone.clear();
}

/** The commission card's Hand over. */
export function useHandOver(): () => void {
  const { playCue } = useRoomEditor();
  return useEvent(() => {
    const refusal = handOverCommission({
      texts: revealTexts,
      onDone: (result, handed) => {
        if (handed.ref.practice) settlePractice(handed);
        else settleHandOver(result, handed, playCue);
      },
    });
    const text = refusal === null ? null : handOverRefusalText(refusal);
    if (text !== null) notifyRefused(text, playCue);
  });
}
