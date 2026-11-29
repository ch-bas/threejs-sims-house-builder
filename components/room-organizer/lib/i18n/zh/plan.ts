import type { Translation } from '../core';
import type { plan as en } from '../en/plan';

export const plan: Translation<typeof en> = {
  nameThisRoom: '为此房间命名',
  densityLegend: '{unit} 密度',
  openBelow: '下方镂空',
  printScaleFits: '1:{denominator}（{paper} {orientation}）',
  printScaleShrunk: '未按比例——在 1:{denominator} 下超出 {paper}，已缩小以适应',
  orientationPortrait: '纵向',
  orientationLandscape: '横向',
  popupBlockedPlan: '弹出窗口被拦截——请允许本站弹出窗口以打印平面图。',
  popupBlockedBlueprint: '弹出窗口被拦截——请允许本站弹出窗口以打印蓝图。',
  printFailedPlan: '无法打印平面图。请关闭一些标签页后重试。',
  printFailedBlueprint: '无法打印蓝图。请关闭一些标签页后重试。',
  printLoadFailedPlan: '无法加载打印平面图所需的内容。请检查网络连接后重试。',
  printLoadFailedBlueprint: '无法加载打印蓝图所需的内容。请检查网络连接后重试。',
};
