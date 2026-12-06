import { plural, type MessageParams, type Translation } from '../core';
import type { mood as en } from '../en/mood';

export const mood: Translation<typeof en> = {
  title: '温馨度',
  help: '每个房间的感觉：暖光灯、植物、柔软的家具、日光和协调的颜色会加分；杂乱和冲突的颜色会减分。',
  badge: '{feel} {hearts}',
  badgeSpoken: '{feel}（{hearts}）',
  heartsOf: '{total} 颗心中的 {count} 颗',
  feelBare: '冷清',
  feelHomely: '居家',
  feelCosy: '温馨',
  line: '{badge}：{reasons}',
  reasonUp: '{what}（+{points}）',
  reasonDown: '{what}（−{points}）',
  warmLamps: (p: MessageParams) => plural(Number(p.count), { other: '{count} 盏暖光灯' }, 'zh'),
  fire: '炉火或蜡烛',
  plants: (p: MessageParams) => plural(Number(p.count), { other: '{count} 盆植物' }, 'zh'),
  soft: '可坐可睡的柔软家具',
  rug: '一块地毯',
  curtains: '窗帘',
  window: '窗户透进的日光',
  harmony: '协调的颜色',
  clash: '冲突的颜色',
  clutter: (p: MessageParams) => plural(Number(p.count), { other: '拥挤：{count} 件家具' }, 'zh'),
  nothingYet: '暂时还没有加分项',
};
