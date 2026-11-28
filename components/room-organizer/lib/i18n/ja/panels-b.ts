import type { Translation } from '../core';
import type { panelsB as en } from '../en/panels-b';

export const panelsB: Translation<typeof en> = {
  runRoundLotTaken: '敷地の境界にはすでに「{item}」があります。敷地を囲む新しい列を作るには、先に削除してください。',
  runRoundLotBlocked: '敷地を囲む列が通る境界に「{item}」があります。先に移動するか削除してください。',
  runBlocked: '列が「{item}」に重なります。重ならないように描いてください。',
  fileInPhotoMode: '先にフォトモードを終了してから、もう一度ファイルを開いてください。',
};
