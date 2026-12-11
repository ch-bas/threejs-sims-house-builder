/** 家具として読み込んだ 3D モデル（#1179）。 */
import { type Translation } from '../core';
import type { modelImport as en } from '../en/model-import';

export const modelImport: Translation<typeof en> = {
  importButton: "3D モデルを読み込む",
  reading: "モデルを読み込み中…",
  hint: "{size} MB までの GLB ファイル。マイ家具に加わり、他の家具と同じように配置できます。",
  formTitle: "3D モデルから新しい家具",
  keepProportions: "縦横比を保つ",
  ownSize: "モデル本来のサイズ：{size} × {height}。",
  pieceShape: "3D モデル",
  notGlb: "このファイルは GLB モデルではありません。バイナリ glTF（.glb）で書き出してから、もう一度お試しください。",
  tooLarge: "このモデルは {size} MB を超えています。",
  externalFiles: "このモデルには別のファイルが必要です。すべてを含む 1 つの GLB として書き出してください。",
  unsupported: "このモデルには、このアプリで読めないもの（圧縮、リグ、WebP テクスチャなど）が使われています。",
  tooManyTriangles: "このモデルの三角形は {limit} 個を超えています。簡略化してから、もう一度お試しください。",
  textureTooLarge: "このモデルのテクスチャの 1 つが、一辺 {size} ピクセルを超えています。",
  tooManyTextures: "このモデルのテクスチャは {limit} 枚を超えています。",
  tooComplex: "このモデルは複雑すぎます。パーツや頂点が多すぎます。簡略化してから、もう一度お試しください。",
  texturesTooLarge: "このモデルのテクスチャは合計で大きすぎます。テクスチャの数を減らすか小さくしてから、もう一度お試しください。",
  noGeometry: "このモデルには描画するものがありません。",
  unreadable: "このモデルを読み込めませんでした。",
  notKept: "このブラウザーではモデルを保存できませんでした。",
  sessionOnly: "「{name}」を保存しましたが、このブラウザーではモデルを保存できませんでした。再読み込み後は箱として表示されます。",
  missing: () => "この家には、この端末にない読み込み済み 3D モデルが {count} 個あります。箱として表示されます。",
};
