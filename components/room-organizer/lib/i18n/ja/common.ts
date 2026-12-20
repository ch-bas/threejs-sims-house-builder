import type { Translation } from '../core';
import type { common as en } from '../en/common';

export const common: Translation<typeof en> = {
  close: '閉じる',
  cancel: 'キャンセル',
  ok: 'OK',
  labelled: '{label}：',
  labelledValue: '{label}：{value}',
  documentTitle: 'Three.js ハウスビルダー',
};
