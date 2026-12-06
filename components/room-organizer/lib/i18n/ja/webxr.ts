import type { Translation } from '../core';
import type { webxr as en } from '../en/webxr';

export const webxr: Translation<typeof en> = {
  viewItem: "このアイテムを AR で（1:1）",
  viewItemHint: "選択したアイテムを実寸で表示し、部屋に収まるか確かめます",
  searching: "テーブルや床が見つかるまで、スマートフォンをゆっくり動かしてください。",
  tapToPlace: "タップしてリングの位置に置きます。",
  placed: "別の場所をタップすると移動します。",
  startFailed: "AR を開始できませんでした。もう一度お試しください。確認が表示されたらカメラを許可してください。",
  itemFailed: "このアイテムの AR モデルを作成できませんでした。",
};
