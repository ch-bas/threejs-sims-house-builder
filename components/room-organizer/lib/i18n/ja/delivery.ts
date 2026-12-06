import { plural, type MessageParams, type Translation } from '../core';
import type { delivery as en } from '../en/delivery';

export const delivery: Translation<typeof en> = {
  check: '搬入経路をチェック',
  checkHint: '玄関からの搬入経路をたどり、通れないかもしれないドア・通路・階段を探します',
  fits: 'おそらく搬入できます。玄関からの経路は問題なさそうです。',
  fitsTight: ({ count }: MessageParams) =>
    plural(Number(count), { other: 'おそらく搬入できますが、経路に狭い箇所が {count} か所あります。配送日の前に測ってください。' }, 'ja'),
  doorWidth: 'このドアを確認してください。有効幅は約 {have} で、「{item}」には {need} 以上必要です。',
  doorHeight: 'このドアを確認してください。高さは約 {have} で、「{item}」には {need} 以上必要です。',
  doorTurn: 'このドアを確認してください。手前に「{item}」の向きを変える空間が約 {have} しかありません。',
  passage: 'この通路を確認してください。幅は約 {have} で、「{item}」には {need} 以上必要です。',
  stairWidth: '階段を確認してください。手すりの内側の幅は約 {have} で、「{item}」には {need} 以上必要です。',
  stairHeadroom: '階段の頭上空間を確認してください。約 {have} で、「{item}」には {need} 以上必要です。',
  stairTurn: '階段の曲がり部分を確認してください。「{item}」にはおそらく狭すぎます。',
  noStairs: '「{floor}」へ通じる階段がないため、「{item}」を運べません。',
  noWay: '玄関から「{item}」までの経路がありません。壁でふさがれています。',
  noDoor: 'この家には「{item}」を運び込める外のドアがありません。',
  markedOn: '通れない箇所は「{floor}」の間取り図に赤で示しています。',
  caveat: 'あくまで目安です。購入前に家具と経路上のすべてのドアを測ってください。',
  showOn: '「{floor}」で表示',
  loadFailed: '搬入経路のチェックを読み込めませんでした。接続を確認して、もう一度お試しください。',
};
