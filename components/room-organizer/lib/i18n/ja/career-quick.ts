import type { Translation } from '../core';
import type { careerQuick as en } from '../en/career-quick';

export const careerQuick: Translation<typeof en> = {
  replaceTitle: 'この家の代わりにクイック案件を始めますか？',
  hintsLabel: 'クイック案件',
  houseName: 'クイック案件',
  step: 'ステップ {n}/{total}',
  hintFurnish: 'お客様の 2 つの希望はカードに書かれています。カタログから必要なものを追加してください。',
  hintHandOver: '両方の希望にチェックが付いたら、カードの「引き渡し」を押してください。',
  hideHints: 'ヒントを隠す',
};
