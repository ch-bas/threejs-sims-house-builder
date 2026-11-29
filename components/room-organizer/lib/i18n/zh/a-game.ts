import type { Translation } from '../core';
import type { aGame as en } from '../en/a-game';

export const aGame: Translation<typeof en> = {
  achievementUnlocked: '成就解锁',
  challengeComplete: '挑战完成',
  queuedMore: ' · 还有 {count} 个',
  dismiss: '关闭',
  achievementsTitle: '🏆 成就',
  achievementsUnlocked: '已解锁成就',
  challenges: '挑战',
  challengesCompleted: '已完成挑战',
  progressOf: '{done}/{total}',
  unlocked: '已解锁',
  locked: '未解锁',
  foldChecklist: '收起清单',
  showChecklist: '展开清单',
  goalsMet: '已达成 {met}/{total} 个目标',
  challengeDone: '完成！',
  goalsOf: '“{name}”的目标',
  goalMet: '（已达成）',
  goalNotYet: '（未达成）',
  outsideTerms: '不符合任务要求：{terms}。符合要求后才能获得徽章。',
  stepsProgress: '已完成 {count}/{total}',
  dismissGettingStarted: '关闭新手指引',
  gettingStarted: '新手指引',
  allDone: '全部完成，好好享受你的房子吧！',
  stepDone: '（已完成）',
};
