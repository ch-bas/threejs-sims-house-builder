import type { Translation } from '../core';
import type { fixNotes as en } from '../en/fix-notes';

export const fixNotes: Translation<typeof en> = {
  storeyNotesFull: 'Bu kat odanın notlarını alamaz: bir katta en fazla {max} not olabilir.',
  houseNotesFull: 'Bu ev odanın notlarını alamaz: bir evde en fazla {max} not olabilir.',
  storeyPinsFull: 'Bu kat odanın sabitlenmiş ölçülerini alamaz: bir katta en fazla {max} ölçü olabilir.',
};
