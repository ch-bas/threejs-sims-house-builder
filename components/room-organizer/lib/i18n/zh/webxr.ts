import type { Translation } from '../core';
import type { webxr as en } from '../en/webxr';

export const webxr: Translation<typeof en> = {
  viewItem: "在 AR 中查看此物品（1:1）",
  viewItemHint: "所选物品按实际尺寸显示，看看是否放得进你的房间",
  searching: "缓慢移动手机，找到桌面或地面。",
  tapToPlace: "轻点即可放在圆环处。",
  placed: "轻点其他位置即可移动。",
  startFailed: "AR 无法启动。请重试，如有提示请允许使用相机。",
  itemFailed: "无法生成此物品的 AR 模型。",
};
