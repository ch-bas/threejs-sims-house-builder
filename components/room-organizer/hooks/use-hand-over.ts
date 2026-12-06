import { useSyncExternalStore } from 'react';
import { useRoomEditor } from '../contexts';
import { finishCommission, finishFailureMessage, hasFinishedId, loadCareer, type FinishOutcome } from '../lib/career/career-store';
import { commissionFromRef, commissionHouseName, commissionTermsBroken } from '../lib/career/commissions';
import { commitDaily, dailyResultOf, dailyStreak, localDateKey } from '../lib/career/daily';
import { rankedReasons } from '../lib/career/move-in';
import { findingLine, findingText, levelChangeText, residentNamer } from '../lib/career/move-in-text';
import { householdLabel, residentName } from '../lib/career/names';
import { createChannel, notify, notifyRefused, type RefusedCue } from '../lib/editor-notices';
import { formatMoney } from '../lib/format';
import { t } from '../lib/i18n';
import { countEvent } from '../lib/visit-count';
import { afterReveal } from './move-in-reveal-store';
import { useEvent } from './use-event';
import { layoutStore } from './use-layout-store';
import { handOverCommission } from './use-move-in-reveal';
import type { HandedOver, HandOverRefusal, MoveInSettlement, RevealTexts } from './move-in-reveal-store';
import type { DailyResult } from '../lib/career/daily-result';
import type { CareerState, Commission, MoveInResult } from '../lib/career/types';
import type { RoomLayout } from '../lib/types';

/*
 * The hand-over, wired end to end (#1022–#1030): the commission card's Hand
 * over runs the day (`handOverCommission`: K3's `runMoveIn` with K2's
 * `wishResults`) and settles the career at once (`finishCommission`: the
 * house to the library, the pay by `payFor`, reputation, history, #1130);
 * then the reveal plays it and ends on the move-in card, which shows what
 * was recorded. A daily brief also counts in the streak and shows its
 * result card once the reveal ends. Game mode only: the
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

/** The daily result waiting to show, or null (tests; the HUD reads `useDailyOutcome`). */
export function readDailyOutcome(): DailyOutcome | null {
  return dailyOutcome;
}

export function closeDailyOutcome(): void {
  setDailyOutcome(null);
}

/**
 * Why a hand-over didn't start, in words; null when it says nothing (one
 * already playing, or the career's refusal, said where it was refused).
 * `layout`: the house that was handed over, for the client's terms.
 */
export function handOverRefusalText(reason: HandOverRefusal, layout: RoomLayout = layoutStore.getState().layout): string | null {
  switch (reason) {
    case 'already':
      return t('careerProgress.alreadyHandedOver');
    case 'touring':
      return t('careerProgress.notWhileTouring');
    case 'terms': {
      const terms = termsBroken(layout);
      return terms === null ? null : t('careerOffers.outsideTerms', { terms });
    }
    case 'busy':
    case 'noCommission':
    case 'refused':
      return null;
  }
}

/** Why the house is outside its commission's terms, or null (also for a house without one). */
export function termsBroken(layout: RoomLayout): string | null {
  return layout.commission ? commissionTermsBroken(layout, commissionFromRef(layout.commission)) : null;
}

/**
 * Settle a rated hand-over with the career, as soon as it is rated and
 * before the reveal plays (#1130): the house to the library, the pay,
 * reputation, history, and a daily brief's streak. A refusal says why at
 * once (nothing plays then); what was paid is said once the reveal ends
 * (`announceHandOver`).
 */
export function settleHandOver(result: MoveInResult, handed: HandedOver, playCue: RefusedCue): FinishOutcome {
  const { layout, commission, ref } = handed;
  const outcome = finishCommission({ layout, commission, ref, result, name: layout.name || commissionHouseName(commission) });
  if (!outcome.ok) {
    notifyRefused(finishFailureMessage(outcome, layout), playCue);
    return outcome;
  }
  countEvent('hand-over');
  if (commission.daily && dailyResultOf(commission, result)) commitDaily(commission.daily);
  return outcome;
}

/** What the move-in card shows of a settled hand-over (#1136). */
export function settlementOf(outcome: Extract<FinishOutcome, { ok: true }>): MoveInSettlement {
  return {
    reputationDelta: outcome.entry.reputationDelta,
    reputation: outcome.state.reputation,
    levelBefore: outcome.levelBefore,
    levelAfter: outcome.levelAfter,
  };
}

/**
 * Say what a settled hand-over paid once the reveal has ended
 * (`afterReveal`). `cardShown`: the move-in card was read and closed, so it
 * already said the level change, and a daily brief's result card follows.
 * Otherwise (another house was loaded over the reveal) only notices say
 * it, the level change included: nothing opens over the other house.
 */
export function announceHandOver(
  outcome: Extract<FinishOutcome, { ok: true }>,
  result: MoveInResult,
  handed: HandedOver,
  { cardShown, now = () => new Date() }: { cardShown: boolean; now?: () => Date }
): void {
  const { layout, commission } = handed;
  notify(t('careerProgress.paid', { amount: formatMoney(outcome.pay.paid) }), 'success');
  if (!cardShown) {
    const level = levelChangeText(outcome.levelBefore, outcome.levelAfter);
    if (level !== null) notify(level, outcome.levelAfter > outcome.levelBefore ? 'success' : 'info');
    return;
  }
  const daily = dailyResultOf(commission, result);
  if (daily && commission.daily) {
    const nameOf = residentNamer(commission.residents, (resident) => residentName(resident.nameKey));
    const top = rankedReasons(result.findings)[0];
    setDailyOutcome({ result: daily, layout, topReason: top ? findingText(top.finding, nameOf) : null, streak: dailyStreak(loadCareer(), localDateKey(now())) });
  }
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
    const settled: { outcome?: Extract<FinishOutcome, { ok: true }>; result?: MoveInResult; handed?: HandedOver; cardShown?: boolean } = {};
    const refusal = handOverCommission({
      texts: revealTexts,
      // Recorded before the reveal plays (#1130); a practice run records nothing.
      settle: (result, handed) => {
        if (handed.ref.practice) return undefined;
        const outcome = settleHandOver(result, handed, playCue);
        if (!outcome.ok) return null;
        Object.assign(settled, { outcome, result, handed });
        return settlementOf(outcome);
      },
      // Continue (or Escape) on the card: it was read.
      onDone: (_result, handed) => {
        settled.cardShown = true;
        if (handed.ref.practice) settlePractice(handed);
      },
    });
    const { outcome, result, handed } = settled;
    // Said once the reveal ends, however it ends (a house loaded over it too).
    if (outcome && result && handed) void afterReveal().then(() => announceHandOver(outcome, result, handed, { cardShown: settled.cardShown === true }));
    const text = refusal === null ? null : handOverRefusalText(refusal);
    if (text !== null) notifyRefused(text, playCue);
  });
}
