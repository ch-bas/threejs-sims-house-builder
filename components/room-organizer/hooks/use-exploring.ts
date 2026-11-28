import { useEditorView } from '../contexts';
import { ENGLISH, t } from '../lib/i18n';
import { useT } from './use-t';
import { useTourPhase } from './use-tour-phase';

/**
 * Why a house-editing control is off: EXPLORE looks around and never edits
 * the house (#339, #643). The controls that edit it are disabled there with
 * this as their hint.
 */
export const NOT_WHILE_EXPLORING: string = ENGLISH.refusals.notWhileExploring;

/** `NOT_WHILE_EXPLORING` in the language shown (#1040): what a control's hint should say. */
export function notWhileExploring(): string {
  return t('refusals.notWhileExploring');
}

/** Whether the editor is in EXPLORE, where nothing edits the house (#643). */
export function useExploring(): boolean {
  return useEditorView((state) => state.gameMode === 'live');
}

/** The same hint over a shared house, which is edited by keeping a copy (#722). */
export const NOT_WHILE_TOURING: string = ENGLISH.refusals.notWhileTouring;

/** The hint on a house-editing control that EXPLORE turns off, tour-aware (#722). */
export function useNotWhileExploring(): string {
  const translate = useT();
  return translate(useTourPhase() === 'touring' ? 'refusals.notWhileTouring' : 'refusals.notWhileExploring');
}
