import type { Translation } from '../core';
import type { plan as en } from '../en/plan';

export const plan: Translation<typeof en> = {
  nameThisRoom: 'この部屋に名前を付ける',
  densityLegend: '{unit} の密度',
  openBelow: '下階へ吹き抜け',
  printScaleFits: '1:{denominator}（{paper}・{orientation}）',
  printScaleShrunk: '縮尺どおりではありません — 1:{denominator} では {paper} に収まらないため、縮小しています',
  orientationPortrait: '縦向き',
  orientationLandscape: '横向き',
  popupBlockedPlan: 'ポップアップがブロックされています。間取り図を印刷するには、このサイトのポップアップを許可してください。',
  popupBlockedBlueprint: 'ポップアップがブロックされています。設計図を印刷するには、このサイトのポップアップを許可してください。',
  printFailedPlan: '間取り図を印刷できませんでした。いくつかのタブを閉じて、もう一度お試しください。',
  printFailedBlueprint: '設計図を印刷できませんでした。いくつかのタブを閉じて、もう一度お試しください。',
  printLoadFailedPlan: '間取り図の印刷に必要なものを読み込めませんでした。接続を確認して、もう一度お試しください。',
  printLoadFailedBlueprint: '設計図の印刷に必要なものを読み込めませんでした。接続を確認して、もう一度お試しください。',
};
