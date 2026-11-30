import type { Translation } from '../core';
import type { careerMode as en } from '../en/career-mode';

export const careerMode: Translation<typeof en> = {
  modeQuestion: 'どのように始めますか？',
  playGame: 'ゲームを遊ぶ',
  playGameBlurb: 'お客様、入居日、報酬、アンロック',
  buildHome: '家を建てるだけ',
  buildHomeBlurb: 'すべてのツールとアイテムが使える自由建築です',
  back: '戻る',
  menuButton: 'ハウスメニュー：言語とモード',
  menuTitle: 'ハウスメニュー',
  modeHeading: 'モード',
  modeGame: 'ゲーム',
  modeGameHint: 'お客様と入居日。設計ツールは控えめになります',
  modeHome: '自由建築',
  modeHomeHint: 'すべてのツールが使える自由建築です',
  modeTourNote: 'モードはご自身の家で変更できます。',
  allTools: 'すべてのツールを表示',
  allToolsHint: '図面の書き出し、寸法、カメラ、Wi-Fi、間取り図のトレースをゲームでも表示します',
  switchedToGame: 'ゲームモードです。お家は戻るときまで保存されています。',
  switchedToHome: '自由建築です。ゲームは戻るときまで保存されています。',
  switchNoRoom: 'このブラウザにはこの家を保管する空きがないため、モードは変わりません。「管理 → ストレージ」で空きを作ってください。',
  switchWhileOpening: '家をまだ開いています。少し待ってからもう一度お試しください。',
  otherHouseKeptAside: 'もう一方のモードの家を読み込めなかったため、復元コピーとして保管しました。',
};
