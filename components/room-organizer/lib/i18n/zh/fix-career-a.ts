import { fill, type MessageParams, type Translation } from '../core';
import type { fixCareerA as en } from '../en/fix-career-a';

export const fixCareerA: Translation<typeof en> = {
  levelLost: '降回建筑师等级 {level}。重新达到等级 {next} 后再次解锁：{list}。',
  otherClientsPrice: '其他客户（{amount}）',
  otherClientsHelp: '换一批客户一次免费；之后每次从职业收入中扣除 {amount}。',
  rerollTooPoor: '换一批客户需要 {amount}，你的职业收入为 {money}。',
  ateStandingPerDay: (p: MessageParams) => fill('每天有 {count} 顿饭是站着吃的', p),
  stairsForAvoiderPerDay: (p: MessageParams) => fill('{resident}：不爱爬楼梯，却每天不得不走 {count} 次楼梯', p),
};
