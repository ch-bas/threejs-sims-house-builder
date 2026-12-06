import type { Translation } from '../core';
import type { photos as en } from '../en/photos';

export const photos: Translation<typeof en> = {
  title: "あなたの写真",
  choose: "自分の写真を使う…",
  change: "写真を変更…",
  remove: "写真を外す",
  floorImage: "床の画像",
  wallImage: "壁の画像",
  chooseImage: "自分の画像を使う…",
  changeImage: "画像を変更…",
  removeImage: "画像を外す",
  tileWidth: "タイルの幅",
  tileHeight: "タイルの高さ",
  tileHint: "タイル1枚の実寸（例：{example}）。",
  tileRange: "タイルの一辺は {min} から {max} までです。",
  working: "画像を読み込んでいます…",
  notImage: "このファイルは画像ではありません。",
  unreadable: "この画像を読み込めませんでした。",
  sessionOnly: "このブラウザーでは画像を保存できなかったため、ページを閉じるまでのみ表示されます。",
  shareNote: "共有リンクには画像が含まれません。そこでは色が表示されます。",
};
