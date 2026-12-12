import type { Translation } from '../core';
import type { fixNotes as en } from '../en/fix-notes';

export const fixNotes: Translation<typeof en> = {
  storeyNotesFull: '此楼层放不下这个房间的备注：一个楼层最多 {max} 条备注。',
  houseNotesFull: '这栋房子放不下这个房间的备注：一栋房子最多 {max} 条备注。',
  storeyPinsFull: '此楼层放不下这个房间的固定尺寸：一个楼层最多 {max} 个。',
};
