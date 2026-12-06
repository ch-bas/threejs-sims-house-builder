/** My furniture (#1110). */
import { type MessageParams, type Translation, plural } from '../core';
import type { furniture as en } from '../en/furniture';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const furniture: Translation<typeof en> = {
  title: "マイ家具",
  intro: "お持ちの家具を実際のサイズで追加できます。保存した家具は他のアイテムと同じように配置できます。",
  empty: "まだ家具がありません。",
  newPiece: "新しい家具",
  closeForm: "フォームを閉じる",
  name: "名前",
  shape: "形",
  shapeBox: "箱形",
  shapeLShape: "L字形",
  shapeCylinder: "円柱",
  width: "幅",
  depth: "奥行き",
  height: "高さ",
  colour: "色",
  category: "カテゴリー",
  price: "価格",
  sizeHint: "メートル、またはフィートとインチで入力します（例: 2.1 m、6' 11\"）。",
  save: "マイ家具に保存",
  placeHint: "{name} — クリックで持ち上げ、もう一度クリックで配置します。Enter キーでキーボードから配置して位置を調整できます",
  deleteNamed: "{name} を削除",
  deleteTitle: "「{name}」を削除しますか？",
  deleteBody: "マイ家具から削除されます。すでに配置した家具は家に残ります。",
  delete: "削除",
  saved: "「{name}」をマイ家具に保存しました。",
  noName: "家具に名前を付けてください。",
  badWidth: "幅は {min} から {max} の間で入力してください。",
  badDepth: "奥行きは {min} から {max} の間で入力してください。",
  badHeight: "高さは {min} から {max} の間で入力してください。",
  badPrice: "価格は {min} から {max} の間で入力してください。",
  full: "マイ家具がいっぱいです。先に家具を削除してください。",
  notSaved: "このブラウザーのストレージに家具を保存する空きがありません。",
  pieceLine: "{shape} · {size} × {height} · {price}",
  countPieces: (p) => plural(n(p), { other: "マイ家具 {count} 点" }),
  skippedPieces: (p) => plural(n(p), { other: "マイ家具 {count} 点：リストがいっぱいです" }),
  failedPieces: "マイ家具",
  notInGame: 'ゲームモードではマイ家具を配置できません。',
};
