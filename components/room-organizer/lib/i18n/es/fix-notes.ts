import type { Translation } from '../core';
import type { fixNotes as en } from '../en/fix-notes';

export const fixNotes: Translation<typeof en> = {
  storeyNotesFull: 'Esta planta no admite las notas de la habitación: una planta admite como máximo {max} notas.',
  houseNotesFull: 'Esta casa no admite las notas de la habitación: una casa admite como máximo {max} notas.',
  storeyPinsFull: 'Esta planta no admite las cotas fijadas de la habitación: una planta admite como máximo {max}.',
};
