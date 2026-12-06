/** My furniture (#1110). */
import { type MessageParams, type Translation, plural } from '../core';
import type { furniture as en } from '../en/furniture';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const furniture: Translation<typeof en> = {
  title: "我的家具",
  intro: "按真实尺寸添加你已有的家具。保存的家具可以像其他物品一样摆放。",
  empty: "还没有家具。",
  newPiece: "新家具",
  closeForm: "关闭表单",
  name: "名称",
  shape: "形状",
  shapeBox: "方块",
  shapeLShape: "L 形",
  shapeCylinder: "圆柱",
  width: "宽度",
  depth: "深度",
  height: "高度",
  colour: "颜色",
  category: "类别",
  price: "价格",
  sizeHint: "输入米或英尺和英寸，例如 2.1 m 或 6' 11\"。",
  save: "保存到“我的家具”",
  placeHint: "{name}：点击拿起，再次点击放下；或按 Enter 用键盘放置并调整位置",
  deleteNamed: "删除 {name}",
  deleteTitle: "删除“{name}”？",
  deleteBody: "它会从“我的家具”中移除。已摆放的家具仍留在房子里。",
  delete: "删除",
  saved: "已将“{name}”保存到“我的家具”。",
  noName: "请给家具起个名称。",
  badWidth: "请输入 {min} 到 {max} 之间的宽度。",
  badDepth: "请输入 {min} 到 {max} 之间的深度。",
  badHeight: "请输入 {min} 到 {max} 之间的高度。",
  badPrice: "请输入 {min} 到 {max} 之间的价格。",
  full: "“我的家具”已满：请先删除一件。",
  notSaved: "此浏览器的存储空间已不足以保存这件家具。",
  pieceLine: "{shape} · {size} × {height} · {price}",
  countPieces: (p) => plural(n(p), { other: "“我的家具”中的 {count} 件家具" }),
  skippedPieces: (p) => plural(n(p), { other: "“我的家具”中的 {count} 件家具：列表已满" }),
  failedPieces: "我的家具",
  notInGame: '游戏模式下不能摆放你自己的家具。',
};
