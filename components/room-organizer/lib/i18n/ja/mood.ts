import { plural, type MessageParams, type Translation } from '../core';
import type { mood as en } from '../en/mood';

export const mood: Translation<typeof en> = {
  title: 'くつろぎ度',
  help: '部屋ごとの雰囲気です。暖かい光のランプ、植物、やわらかい家具、日の光、調和した色で加点、散らかりとちぐはぐな色で減点になります。',
  badge: '{feel} {hearts}',
  badgeSpoken: '{feel}（{hearts}）',
  heartsOf: 'ハート {total} 個中 {count} 個',
  feelBare: '殺風景',
  feelHomely: '家庭的',
  feelCosy: 'くつろげる',
  line: '{badge}：{reasons}',
  reasonUp: '{what}（+{points}）',
  reasonDown: '{what}（−{points}）',
  warmLamps: (p: MessageParams) => plural(Number(p.count), { other: '暖かい光のランプ {count} 台' }, 'ja'),
  fire: '暖炉かキャンドル',
  plants: (p: MessageParams) => plural(Number(p.count), { other: '植物 {count} 鉢' }, 'ja'),
  soft: '座ったり寝たりできるやわらかい家具',
  rug: 'ラグ',
  curtains: 'カーテン',
  window: '窓からの日の光',
  harmony: '調和した色',
  clash: 'ちぐはぐな色',
  clutter: (p: MessageParams) => plural(Number(p.count), { other: '物が多すぎ：{count} 点' }, 'ja'),
  nothingYet: 'まだ加点はありません',
};
