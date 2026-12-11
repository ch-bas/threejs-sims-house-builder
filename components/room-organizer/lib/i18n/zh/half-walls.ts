import type { Translation } from '../core';
import type { halfWalls as en } from '../en/half-walls';

export const halfWalls: Translation<typeof en> = {
  title: '墙高',
  full: '全高',
  half: '半墙',
  top: '顶部',
  itemTooTall: '这面墙上的{item}放不进这个高度。请先移开它。',
  openingTooTall: '{item}会高出它所在的半墙。',
  decorAbove: '它会高出所挂的半墙。',
};
