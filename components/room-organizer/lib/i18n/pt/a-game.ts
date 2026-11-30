import type { Translation } from '../core';
import type { aGame as en } from '../en/a-game';

export const aGame: Translation<typeof en> = {
  achievementUnlocked: 'Conquista desbloqueada',
  challengeComplete: 'Desafio concluído',
  queuedMore: ' · mais {count}',
  dismiss: 'Fechar',
  achievementsTitle: '🏆 Conquistas',
  achievementsUnlocked: 'Conquistas desbloqueadas',
  challenges: 'Desafios',
  challengesCompleted: 'Desafios concluídos',
  progressOf: '{done} de {total}',
  unlocked: 'Desbloqueada',
  locked: 'Bloqueada',
  foldChecklist: 'Recolher a lista',
  showChecklist: 'Mostrar a lista',
  goalsMet: '{met} de {total} metas cumpridas',
  challengeDone: 'Concluído!',
  goalsOf: 'Metas: {name}',
  goalMet: ' (cumprida)',
  goalNotYet: ' (ainda não)',
  outsideTerms: 'Fora das condições do desafio: {terms}. Sem medalha enquanto elas não forem respeitadas.',
  stepsProgress: '{count} de {total} concluídas',
  dismissGettingStarted: 'Fechar Primeiros passos',
  gettingStarted: 'Primeiros passos',
  allDone: 'Tudo pronto. Aproveite a casa!',
  stepDone: ' (feito)',
};
