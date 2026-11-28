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
  progressOf: '{total} içinden {done}',
  unlocked: 'Açıldı',
  locked: 'Kilitli',
  foldChecklist: 'Kontrol listesini daralt',
  showChecklist: 'Kontrol listesini göster',
  goalsMet: '{total} hedefin {met} tanesi tamam',
  challengeDone: 'Bitti!',
  goalsOf: '{name}: hedefler',
  goalMet: ' (tamam)',
  goalNotYet: ' (henüz değil)',
  outsideTerms: 'Görevin koşulları dışında: {terms}. Koşullara uyana kadar rozet yok.',
  stepsProgress: '{total} adımın {count} tanesi bitti',
  dismissGettingStarted: 'İlk adımlar kartını kapat',
  gettingStarted: 'İlk adımlar',
  allDone: 'Hepsi tamam. Evin tadını çıkar!',
  stepDone: ' (bitti)',
};
