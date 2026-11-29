import type { Translation } from '../core';
import type { panelsB as en } from '../en/panels-b';

export const panelsB: Translation<typeof en> = {
  runRoundLotTaken: '地块边缘已有一个“{item}”。先移除它，才能沿地块新建一圈。',
  runRoundLotBlocked: '“{item}”位于地块边缘，正挡在环绕地块的路线上。请先移动或移除它。',
  runBlocked: '这排物品会压到“{item}”。请避开它重新绘制。',
  fileInPhotoMode: '请先退出拍照模式，再重新打开文件。',
};
