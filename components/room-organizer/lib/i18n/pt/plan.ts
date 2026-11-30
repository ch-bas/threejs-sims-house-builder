import type { Translation } from '../core';
import type { plan as en } from '../en/plan';

export const plan: Translation<typeof en> = {
  nameThisRoom: 'Dê um nome a este cômodo',
  densityLegend: 'Densidade em {unit}',
  openBelow: 'vão aberto',
  printScaleFits: '1:{denominator} ({paper} {orientation})',
  printScaleShrunk: 'Fora de escala — excede {paper} em 1:{denominator}, reduzido para caber',
  orientationPortrait: 'retrato',
  orientationLandscape: 'paisagem',
  popupBlockedPlan: 'Os pop-ups estão bloqueados — permita pop-ups neste site para imprimir a planta.',
  popupBlockedBlueprint: 'Os pop-ups estão bloqueados — permita pop-ups neste site para imprimir o projeto.',
  printFailedPlan: 'Não foi possível imprimir a planta. Feche algumas abas e tente de novo.',
  printFailedBlueprint: 'Não foi possível imprimir o projeto. Feche algumas abas e tente de novo.',
  printLoadFailedPlan: 'Não foi possível carregar o necessário para imprimir a planta. Verifique sua conexão e tente de novo.',
  printLoadFailedBlueprint: 'Não foi possível carregar o necessário para imprimir o projeto. Verifique sua conexão e tente de novo.',
};
