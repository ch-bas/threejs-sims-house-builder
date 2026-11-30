import type { Translation } from '../core';
import type { aGame as en } from '../en/a-game';

export const aGame: Translation<typeof en> = {
  achievementUnlocked: 'Logro desbloqueado',
  challengeComplete: 'Desafío completado',
  queuedMore: ' · {count} más',
  dismiss: 'Descartar',
  achievementsTitle: '🏆 Logros',
  achievementsUnlocked: 'Logros desbloqueados',
  challenges: 'Desafíos',
  challengesCompleted: 'Desafíos completados',
  progressOf: '{done} de {total}',
  unlocked: 'Desbloqueado',
  locked: 'Bloqueado',
  foldChecklist: 'Plegar la lista',
  showChecklist: 'Mostrar la lista',
  goalsMet: '{met} de {total} objetivos cumplidos',
  challengeDone: '¡Hecho!',
  goalsOf: 'Objetivos de «{name}»',
  goalMet: ' (cumplido)',
  goalNotYet: ' (aún no)',
  outsideTerms: 'Fuera de las condiciones del encargo: {terms}. No habrá insignia hasta que las cumplas.',
  stepsProgress: '{count} de {total} hechos',
  dismissGettingStarted: 'Descartar Primeros pasos',
  gettingStarted: 'Primeros pasos',
  allDone: 'Todo listo. ¡Disfruta de la casa!',
  stepDone: ' (hecho)',
};
