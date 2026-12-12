import type { Translation } from '../core';
import type { fixNotes as en } from '../en/fix-notes';

export const fixNotes: Translation<typeof en> = {
  storeyNotesFull: 'この階には部屋のメモを追加できません。1 つの階のメモは最大 {max} 件です。',
  houseNotesFull: 'この家には部屋のメモを追加できません。1 軒の家のメモは最大 {max} 件です。',
  storeyPinsFull: 'この階には部屋の固定寸法を追加できません。1 つの階の固定寸法は最大 {max} 個です。',
};
