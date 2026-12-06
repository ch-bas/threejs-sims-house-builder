import { useRoomEditor, useSelection } from '../contexts';
import { challengeLayout, isUntouchedChallengeLot, type Challenge } from '../lib/challenges';
import { isUntouchedCozyShell } from '../lib/cozy-prompts';
import { formatMoney } from '../lib/format';
import { t } from '../lib/i18n';
import { confirmReplace, snapshotBeforeReplace } from '../lib/restore-point';
import { notifyBriefStarted } from './commission-offers-store';
import { markLayoutLoaded } from './use-achievements';
import { useEvent } from './use-event';
import { layoutStore } from './use-layout-store';

/**
 * Start a challenge brief (#909): an empty house of the brief's lot with its
 * funds, through the whole-house load path, like a template. The brief sets
 * its own funds and hard budget: it is a new game, not a purchase. Resolves
 * true once the brief replaced the house, false when the replace question
 * was declined.
 */
export function useStartChallenge(): (challenge: Challenge) => Promise<boolean> {
  const { actions, history } = useRoomEditor();
  const { selectOnly } = useSelection();
  return useEvent(async (challenge: Challenge) => {
    const house = layoutStore.getState().layout;
    // A brief's lot nothing was done on is as good as the starting house.
    // Otherwise the question says the funds change with the house: nothing
    // is sold back, the old house and its funds come back on undo.
    const note = t('notices.challengeFundsNote', { funds: formatMoney(challenge.funds) });
    // A cosy prompt's shell nothing was done in (#1124) is as good as the starting house too.
    if (!isUntouchedChallengeLot(house) && !isUntouchedCozyShell(house) && !(await confirmReplace(house, { title: t('notices.replaceTitleChallenge', { challenge: challenge.name }) }, { note }))) return false;
    // The house on screen now: asking takes time, and another tab's
    // version may have been adopted meanwhile.
    snapshotBeforeReplace(layoutStore.getState().layout);
    history.commitNow();
    actions.applyLayout(challengeLayout(challenge, Date.now()));
    markLayoutLoaded();
    selectOnly(null);
    notifyBriefStarted();
    return true;
  });
}
