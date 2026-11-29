import type { Translation } from '../core';
import type { wiring as en } from '../en/wiring';

export const wiring: Translation<typeof en> = {
  layPaving: '在房屋外拖动以铺设地砖',
  layGravel: '在房屋外拖动以铺设碎石',
  layDeck: '在房屋外拖动以铺设木平台',
  layLawn: '在房屋外拖动以铺设草坪',
  escToStop: '按 Esc 停止',
  itemLocked: '已锁定',
};
