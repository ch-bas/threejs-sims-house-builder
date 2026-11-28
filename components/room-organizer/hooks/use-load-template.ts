import { useRoomEditor, useSelection } from '../contexts';
import { hardBudgetSellBackNote, isHardBudgetOn, loadTemplateUnderBudget, SELL_BACK_RATE } from '../lib/budget';
import { CURRENCY_SYMBOL } from '../lib/constants';
import { notify, notifyRefused } from '../lib/editor-notices';
import { formatNumber } from '../lib/format';
import { t } from '../lib/i18n';
import { confirmReplace, snapshotBeforeReplace } from '../lib/restore-point';
import { countEvent } from '../lib/visit-count';
import { markLayoutLoaded } from './use-achievements';
import { useEvent } from './use-event';
import { layoutStore } from './use-layout-store';
import type { ROOM_TEMPLATES, RoomTemplateKey } from '../lib/constants';

export type RoomTemplate = (typeof ROOM_TEMPLATES)[RoomTemplateKey];

/**
 * A template over the current house, through the whole-house load path:
 * the Templates panel and the first-run start chooser (#721) share it.
 * Resolves true once the template replaced the house, false when it was
 * refused (hard budget) or the replace question was declined.
 */
export function useLoadTemplate(): (template: RoomTemplate) => Promise<boolean> {
  const { actions, history, playCue } = useRoomEditor();
  const { selectOnly } = useSelection();
  return useEvent(async (template: RoomTemplate) => {
    // The hard budget and its write-off stay the player's; under it
    // a template is a purchase, refused before asking (#691).
    const label = t('notices.templateLabel', { name: template.name });
    const house = layoutStore.getState().layout;
    const asked = loadTemplateUnderBudget(house, template, label);
    if (asked.refusal !== null) {
      notifyRefused(asked.refusal, playCue);
      return false;
    }
    const note = isHardBudgetOn(house) ? hardBudgetSellBackNote() : '';
    if (!(await confirmReplace(house, { title: t('notices.replaceTitleTemplate', { template: template.name }) }, { note }))) return false;
    // Read again after the answer: another tab's version may have
    // been adopted while it asked, and its budget is what counts.
    const current = layoutStore.getState().layout;
    const load = loadTemplateUnderBudget(current, template, label);
    if (load.refusal !== null) {
      notifyRefused(load.refusal, playCue);
      return false;
    }
    snapshotBeforeReplace(current);
    history.commitNow();
    actions.applyLayout({
      ...load.layout,
      floors: load.layout.floors.map((floor) => ({ ...floor, items: [...floor.items] })),
    });
    markLayoutLoaded();
    countEvent('template');
    if (load.writtenOff > 0) {
      notify(t('notices.templateSoldBack', { rate: Math.round(SELL_BACK_RATE * 100), amount: `${CURRENCY_SYMBOL}${formatNumber(load.writtenOff)}` }), 'info');
    }
    selectOnly(null);
    return true;
  });
}
