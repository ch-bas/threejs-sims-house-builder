import type { Translation } from '../core';
import type { aGame as en } from '../en/a-game';

export const aGame: Translation<typeof en> = {
  achievementUnlocked: 'Erfolg freigeschaltet',
  challengeComplete: 'Herausforderung geschafft',
  queuedMore: ' · {count} weitere',
  dismiss: 'Schließen',
  achievementsTitle: '🏆 Erfolge',
  achievementsUnlocked: 'Freigeschaltete Erfolge',
  challenges: 'Herausforderungen',
  challengesCompleted: 'Geschaffte Herausforderungen',
  progressOf: '{done} von {total}',
  unlocked: 'Freigeschaltet',
  locked: 'Gesperrt',
  foldChecklist: 'Checkliste einklappen',
  showChecklist: 'Checkliste anzeigen',
  goalsMet: '{met} von {total} Zielen erreicht',
  challengeDone: 'Geschafft!',
  goalsOf: 'Ziele: {name}',
  goalMet: ' (erreicht)',
  goalNotYet: ' (noch nicht)',
  outsideTerms: 'Außerhalb der Vorgaben: {terms}. Kein Abzeichen, bis du dich wieder daran hältst.',
  stepsProgress: '{count} von {total} erledigt',
  dismissGettingStarted: '„Erste Schritte“ schließen',
  gettingStarted: 'Erste Schritte',
  allDone: 'Alles erledigt. Viel Spaß mit dem Haus!',
  stepDone: ' (erledigt)',
};
