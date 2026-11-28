import type { Translation } from '../core';
import type { aGame as en } from '../en/a-game';

export const aGame: Translation<typeof en> = {
  achievementUnlocked: '実績を解除しました',
  challengeComplete: 'チャレンジ達成',
  queuedMore: ' · あと {count} 件',
  dismiss: '閉じる',
  achievementsTitle: '🏆 実績',
  achievementsUnlocked: '解除した実績',
  challenges: 'チャレンジ',
  challengesCompleted: '達成したチャレンジ',
  progressOf: '{done} / {total}',
  unlocked: '解除済み',
  locked: '未解除',
  foldChecklist: 'チェックリストを畳む',
  showChecklist: 'チェックリストを表示',
  goalsMet: '目標 {total} 個中 {met} 個を達成',
  challengeDone: '達成！',
  goalsOf: '「{name}」の目標',
  goalMet: '（達成）',
  goalNotYet: '（未達成）',
  outsideTerms: 'お題の条件から外れています：{terms}。条件を守るまでバッジはもらえません。',
  stepsProgress: '{total} 個中 {count} 個完了',
  dismissGettingStarted: '「はじめに」を閉じる',
  gettingStarted: 'はじめに',
  allDone: 'すべて完了しました。家を楽しんでください！',
  stepDone: '（完了）',
};
