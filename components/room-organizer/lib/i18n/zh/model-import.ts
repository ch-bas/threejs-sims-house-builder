/** 作为家具导入的 3D 模型（#1179）。 */
import { type Translation } from '../core';
import type { modelImport as en } from '../en/model-import';

export const modelImport: Translation<typeof en> = {
  importButton: "导入 3D 模型",
  reading: "正在读取模型…",
  hint: "不超过 {size} MB 的 GLB 文件。它会加入“我的家具”，可以像其他家具一样摆放。",
  formTitle: "用 3D 模型新建家具",
  keepProportions: "保持比例",
  ownSize: "模型自身尺寸：{size} × {height}。",
  pieceShape: "3D 模型",
  notGlb: "该文件不是 GLB 模型。请导出为二进制 glTF（.glb）后重试。",
  tooLarge: "该模型超过 {size} MB。",
  externalFiles: "该模型需要旁边的其他文件。请导出为包含全部内容的单个 GLB。",
  unsupported: "该模型使用了本应用无法读取的内容，例如压缩、骨骼绑定或 WebP 纹理。",
  tooManyTriangles: "该模型的三角面超过 {limit} 个。请简化后重试。",
  textureTooLarge: "该模型有一张纹理的边长超过 {size} 像素。",
  tooManyTextures: "该模型包含超过 {limit} 张纹理。",
  tooComplex: "该模型过于复杂：部件或顶点太多。请简化后重试。",
  texturesTooLarge: "该模型的纹理合计过大。请使用更少或更小的纹理后重试。",
  noGeometry: "该模型没有可绘制的内容。",
  unreadable: "无法读取该模型。",
  notKept: "此浏览器无法保存该模型。",
  sessionOnly: "已保存“{name}”，但此浏览器无法保存它的模型：重新加载后会显示为方块。",
  missing: () => "这座房子里有 {count} 个导入的 3D 模型不在此设备上：它们会显示为方块。",
};
