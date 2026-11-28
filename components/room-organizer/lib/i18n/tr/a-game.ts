import type { Translation } from '../core';
import type { aGame as en } from '../en/a-game';

export const aGame: Translation<typeof en> = {
  achievementUnlocked: 'Başarı açıldı',
  challengeComplete: 'Görev tamamlandı',
  queuedMore: ' · {count} tane daha',
  dismiss: 'Kapat',
  achievementsTitle: '🏆 Başarılar',
  achievementsUnlocked: 'Açılan başarılar',
  challenges: 'Görevler',
  challengesCompleted: 'Tamamlanan görevler',
  progressOf: '{done}/{total}',
  unlocked: 'Açıldı',
  locked: 'Kilitli',
  foldChecklist: 'Kontrol listesini katla',
  showChecklist: 'Kontrol listesini göster',
  goalsMet: '{met}/{total} hedef tamamlandı',
  challengeDone: 'Tamamlandı!',
  goalsOf: '{name}: hedefler',
  goalMet: ' (tamam)',
  goalNotYet: ' (henüz değil)',
  outsideTerms: 'Görevin koşulları dışında: {terms}. Koşullara uyulana kadar rozet yok.',
  stepsProgress: '{count}/{total} tamamlandı',
  dismissGettingStarted: 'Başlangıç rehberini kapat',
  gettingStarted: 'Başlarken',
  allDone: 'Hepsi tamam. Evin tadını çıkarın!',
  stepDone: ' (tamam)',
};
