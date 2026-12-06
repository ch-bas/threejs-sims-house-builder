import type { Translation } from '../core';
import type { electrical as en } from '../en/electrical';

export const electrical: Translation<typeof en> = {
  viewLabel: '电气平面图',
  viewHint: '在平面图上显示插座、开关和灯位，并附图例',
  legendTitle: '电气',
  legendSocket: '插座',
  legendDoubleSocket: '双插座',
  legendSwitch: '电灯开关',
  legendLight: '灯位',
  legendLink: '开关至灯具',
  linksTitle: '控制这些灯',
  linksNone: '这层楼还没有灯。',
  linksHint: '在探索模式中，这个开关会打开和关闭勾选的灯。',
  lampNumbered: '{name} {number}',
  switchOffLights: '关灯',
  switchOnLights: '开灯',
};
