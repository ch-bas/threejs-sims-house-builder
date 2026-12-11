import type { Translation } from '../core';
import type { houseSummary as en } from '../en/house-summary';

export const houseSummary: Translation<typeof en> = {
  menuEntry: "家の概要",
  menuEntryHint: "家全体をテキストで表示します（スクリーンリーダー向け）：階、部屋、ドア、窓、家具",
  title: "家の概要",
  intro: "「{house}」をテキストで表示します：各階、その部屋、部屋のドアと窓、そして中の家具です。",
  untitled: "無題の家",
  overview: "概要",
  footprint: "建築面積",
  footprintL: "L字形、{area}（{size} の範囲内）",
  storeys: "階数",
  rooms: "部屋",
  doors: "ドア",
  windows: "窓",
  furniture: "家具",
  size: "サイズ",
  roomNumber: "部屋 {number}",
  sizeAndArea: "{size}、{area}",
  itemCount: "{item} × {count}",
  noFurniture: "家具はありません。",
  elsewhere: "この階のその他の場所",
  outside: "屋外",
  emptyStorey: "この階にはまだ何もありません。",
  noRooms: "この階に部屋が見つかりません。",
};
