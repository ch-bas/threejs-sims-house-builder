import type { Translation } from '../core';
import type { electrical as en } from '../en/electrical';

export const electrical: Translation<typeof en> = {
  viewLabel: '電気設備図',
  viewHint: '間取り図にコンセント、スイッチ、照明位置を凡例付きで表示します',
  legendTitle: '電気',
  legendSocket: 'コンセント',
  legendDoubleSocket: '2口コンセント',
  legendSwitch: '照明スイッチ',
  legendLight: '照明位置',
  legendLink: 'スイッチから照明へ',
  linksTitle: 'このスイッチで操作する照明',
  linksNone: 'この階にはまだ照明がありません。',
  linksHint: '探索モードでは、このスイッチでチェックした照明をオン・オフします。',
  lampNumbered: '{name} {number}',
  switchOffLights: '照明を消す',
  switchOnLights: '照明をつける',
};
