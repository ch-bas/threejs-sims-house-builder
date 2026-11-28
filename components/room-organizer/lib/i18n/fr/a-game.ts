import type { Translation } from '../core';
import type { aGame as en } from '../en/a-game';

export const aGame: Translation<typeof en> = {
  achievementUnlocked: 'Succès débloqué',
  challengeComplete: 'Défi réussi',
  queuedMore: ' · {count} de plus',
  dismiss: 'Fermer',
  achievementsTitle: '🏆 Succès',
  achievementsUnlocked: 'Succès débloqués',
  challenges: 'Défis',
  challengesCompleted: 'Défis réussis',
  progressOf: '{done} sur {total}',
  unlocked: 'Débloqué',
  locked: 'Verrouillé',
  foldChecklist: 'Replier la liste',
  showChecklist: 'Afficher la liste',
  goalsMet: '{met} objectifs atteints sur {total}',
  challengeDone: 'Terminé !',
  goalsOf: 'Objectifs : {name}',
  goalMet: ' (atteint)',
  goalNotYet: ' (pas encore)',
  outsideTerms: 'Hors des conditions du défi : {terms}. Pas de badge tant qu’elles ne sont pas respectées.',
  stepsProgress: '{count} sur {total} terminées',
  dismissGettingStarted: 'Fermer Bien démarrer',
  gettingStarted: 'Bien démarrer',
  allDone: 'Tout est fait. Profitez de la maison !',
  stepDone: ' (fait)',
};
