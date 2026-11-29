import type { Translation } from '../core';
import type { plan as en } from '../en/plan';

export const plan: Translation<typeof en> = {
  nameThisRoom: 'Nommer cette pièce',
  densityLegend: 'Densité en {unit}',
  openBelow: 'trémie',
  printScaleFits: '1:{denominator} ({paper} {orientation})',
  printScaleShrunk: 'Pas à l’échelle — dépasse le format {paper} au 1:{denominator}, réduit pour tenir',
  orientationPortrait: 'portrait',
  orientationLandscape: 'paysage',
  popupBlockedPlan: 'Les fenêtres pop-up sont bloquées — autorisez-les pour ce site afin d’imprimer le plan.',
  popupBlockedBlueprint: 'Les fenêtres pop-up sont bloquées — autorisez-les pour ce site afin d’imprimer le plan technique.',
  printFailedPlan: 'Impossible d’imprimer le plan. Fermez quelques onglets et réessayez.',
  printFailedBlueprint: 'Impossible d’imprimer le plan technique. Fermez quelques onglets et réessayez.',
  printLoadFailedPlan: 'Impossible de charger ce dont l’impression du plan a besoin. Vérifiez votre connexion et réessayez.',
  printLoadFailedBlueprint: 'Impossible de charger ce dont l’impression du plan technique a besoin. Vérifiez votre connexion et réessayez.',
};
