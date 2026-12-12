import type { Translation } from '../core';
import type { fixNotes as en } from '../en/fix-notes';

export const fixNotes: Translation<typeof en> = {
  storeyNotesFull: 'Lantai ini tidak bisa menampung catatan ruangan: satu lantai menyimpan paling banyak {max} catatan.',
  houseNotesFull: 'Rumah ini tidak bisa menampung catatan ruangan: satu rumah menyimpan paling banyak {max} catatan.',
  storeyPinsFull: 'Lantai ini tidak bisa menampung dimensi yang disematkan dari ruangan: satu lantai menyimpan paling banyak {max}.',
};
