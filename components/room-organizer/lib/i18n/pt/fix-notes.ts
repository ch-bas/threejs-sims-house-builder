import type { Translation } from '../core';
import type { fixNotes as en } from '../en/fix-notes';

export const fixNotes: Translation<typeof en> = {
  storeyNotesFull: 'Este andar não comporta as notas do cômodo: um andar mantém no máximo {max} notas.',
  houseNotesFull: 'Esta casa não comporta as notas do cômodo: uma casa mantém no máximo {max} notas.',
  storeyPinsFull: 'Este andar não comporta as cotas fixadas do cômodo: um andar mantém no máximo {max}.',
};
