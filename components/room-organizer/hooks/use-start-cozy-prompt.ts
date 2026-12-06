import { useRoomEditor, useSelection } from '../contexts';
import { cozyLayout, cozyName, isUntouchedCozyShell, type CozyPrompt } from '../lib/cozy-prompts';
import { t } from '../lib/i18n';
import { confirmReplace, snapshotBeforeReplace } from '../lib/restore-point';
import { notifyBriefStarted } from './commission-offers-store';
import { markLayoutLoaded } from './use-achievements';
import { useEvent } from './use-event';
import { layoutStore } from './use-layout-store';

/**
 * Start a cosy prompt (#1124): its ready shell through the whole-house load
 * path, like a template. No funds change hands: the shell has no hard
 * budget, so nothing is sold back. Resolves true once the shell replaced
 * the house, false when the replace question was declined.
 */
export function useStartCozyPrompt(): (prompt: CozyPrompt) => Promise<boolean> {
  const { actions, history } = useRoomEditor();
  const { selectOnly } = useSelection();
  return useEvent(async (prompt: CozyPrompt) => {
    const house = layoutStore.getState().layout;
    // Another prompt's shell nothing was done in is as good as the starting house.
    if (!isUntouchedCozyShell(house) && !(await confirmReplace(house, { title: t('cozy.replaceTitle', { name: cozyName(prompt) }) }))) return false;
    // The house on screen now: asking takes time, and another tab's
    // version may have been adopted meanwhile.
    snapshotBeforeReplace(layoutStore.getState().layout);
    history.commitNow();
    actions.applyLayout(cozyLayout(prompt));
    // A load earns nothing: only edits do.
    markLayoutLoaded();
    selectOnly(null);
    // The phone drawer steps aside to show the prompt's card.
    notifyBriefStarted();
    return true;
  });
}
