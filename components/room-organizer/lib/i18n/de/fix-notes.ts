import type { Translation } from '../core';
import type { fixNotes as en } from '../en/fix-notes';

export const fixNotes: Translation<typeof en> = {
  storeyNotesFull: 'Diese Etage kann die Notizen des Raums nicht aufnehmen: Eine Etage hat höchstens {max} Notizen.',
  houseNotesFull: 'Dieses Haus kann die Notizen des Raums nicht aufnehmen: Ein Haus hat höchstens {max} Notizen.',
  storeyPinsFull: 'Diese Etage kann die angehefteten Maße des Raums nicht aufnehmen: Eine Etage hat höchstens {max}.',
};
