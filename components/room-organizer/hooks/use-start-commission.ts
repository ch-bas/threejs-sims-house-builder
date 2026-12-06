import { useRoomEditor, useSelection } from '../contexts';
import { loadCareer } from '../lib/career/career-store';
import { commissionLayout, isUntouchedCommissionLot } from '../lib/career/commissions';
import { practiceIfPlayed } from '../lib/career/daily';
import { residentNames } from '../lib/career/names';
import { isUntouchedChallengeLot } from '../lib/challenges';
import { isUntouchedCozyShell } from '../lib/cozy-prompts';
import { formatMoney } from '../lib/format';
import { t } from '../lib/i18n';
import { confirmReplace, snapshotBeforeReplace } from '../lib/restore-point';
import { countEvent } from '../lib/visit-count';
import { notifyBriefStarted } from './commission-offers-store';
import { markLayoutLoaded } from './use-achievements';
import { useEvent } from './use-event';
import { layoutStore } from './use-layout-store';
import type { Commission } from '../lib/career/types';

/**
 * Take a client's commission (#1022): an empty house of its lot with the
 * client's funds and the hard budget on, through the whole-house load path,
 * as a challenge brief starts (#909). The house's `layout.commission` is
 * the only record of it. Resolves true once the commission replaced the house, false
 * when the replace question was declined.
 */
export function useStartCommission(): (commission: Commission) => Promise<boolean> {
  const { actions, history } = useRoomEditor();
  const { selectOnly } = useSelection();
  return useEvent(async (commission: Commission) => {
    const house = layoutStore.getState().layout;
    const names = residentNames(commission.residents);
    // An empty lot nothing was done on (a cosy prompt's untouched shell too, #1124) is as good as the starting house.
    const untouched = isUntouchedCommissionLot(house) || isUntouchedChallengeLot(house) || isUntouchedCozyShell(house);
    const note = t('careerOffers.fundsNote', { funds: formatMoney(commission.budget) });
    if (!untouched && !(await confirmReplace(house, { title: t('careerOffers.replaceTitle', { names }) }, { note }))) return false;
    // The house on screen now: asking takes time, and another tab's
    // version may have been adopted meanwhile.
    snapshotBeforeReplace(layoutStore.getState().layout);
    history.commitNow();
    const startedAt = Date.now();
    actions.applyLayout(commissionLayout(practiceIfPlayed(commission, loadCareer()), startedAt));
    markLayoutLoaded();
    selectOnly(null);
    notifyBriefStarted();
    countEvent('career');
    return true;
  });
}
