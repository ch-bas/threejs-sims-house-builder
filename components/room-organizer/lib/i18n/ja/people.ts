import type { Translation } from '../core';
import type { people as en } from '../en/people';

export const people: Translation<typeof en> = {
  body: '人物',
  bodyGroup: 'この人物は誰か',
  female: '女性、ピンクのブラウス',
  male: '男性、ボーダーのポロシャツ',
  female2: '女性、茶色のトップス',
  male2: '男性、グレーのパーカー',
  female3: '女性、黒のスーツ',
  male3: '男性、ツイードのジャケット',
  female4: '女性、ワインレッドのジャケット',
  male4: '男性、黒のTシャツ',
  pose: 'ポーズ',
  poseGroup: 'この人物の立ち方',
  poseStanding: '立つ',
  poseLooking: '見回す',
  poseTalking: '話す',
  poseListening: '聞く',
  posePhone: 'スマホ',
  poseWaving: '手を振る',
  // #1216: a person sitting on a seat
  poseGroupSeated: 'この人物の座り方',
  poseSitting: '座る',
  poseTexting: 'メッセージ中',
};
