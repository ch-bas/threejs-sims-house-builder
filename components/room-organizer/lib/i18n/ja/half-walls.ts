import type { Translation } from '../core';
import type { halfWalls as en } from '../en/half-walls';

export const halfWalls: Translation<typeof en> = {
  title: '壁の高さ',
  full: '全高',
  half: '腰壁',
  top: '上端',
  itemTooTall: 'この壁の{item}はその高さに収まりません。先に移動してください。',
  openingTooTall: '{item}は取り付けた腰壁より上にはみ出します。',
  decorAbove: '掛けている腰壁より上にはみ出します。',
};
