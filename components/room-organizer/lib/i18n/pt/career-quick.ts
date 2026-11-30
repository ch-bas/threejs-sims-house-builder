import type { Translation } from '../core';
import type { careerQuick as en } from '../en/career-quick';
/** The quick first job (#1029): its start and its hint chain. */
// Placeholder: the English text until it is translated.
export const careerQuick: Translation<typeof en> = {
  replaceTitle: 'Start the quick job instead of this house?',
  hintsLabel: 'Quick job',
  /** n, total: the hint's place in the chain. */
  step: 'Step {n} of {total}',
  hintFurnish: 'Your client’s two wishes are on their card. Add what they ask for from the catalogue.',
  hintHandOver: 'When both wishes have a tick, press Hand over on the card.',
  hideHints: 'Hide hints',
};
