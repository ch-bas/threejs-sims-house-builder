import type { Translation } from '../core';
import type { careerQuick as en } from '../en/career-quick';

export const careerQuick: Translation<typeof en> = {
  replaceTitle: '用快速任务替换这栋房子吗？',
  hintsLabel: '快速任务',
  houseName: '快速任务',
  step: '第 {n} 步，共 {total} 步',
  hintFurnish: '客户的两个愿望写在卡片上。从目录中添加他们需要的物品。',
  hintHandOver: '两个愿望都打勾后，点击卡片上的“交房”。',
  hideHints: '隐藏提示',
};
