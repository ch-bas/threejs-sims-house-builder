import type { Translation } from '../core';
import type { fixNotes as en } from '../en/fix-notes';

export const fixNotes: Translation<typeof en> = {
  storeyNotesFull: 'Cet étage ne peut pas recevoir les notes de la pièce : un étage garde au plus {max} notes.',
  houseNotesFull: 'Cette maison ne peut pas recevoir les notes de la pièce : une maison garde au plus {max} notes.',
  storeyPinsFull: 'Cet étage ne peut pas recevoir les cotes épinglées de la pièce : un étage en garde au plus {max}.',
};
