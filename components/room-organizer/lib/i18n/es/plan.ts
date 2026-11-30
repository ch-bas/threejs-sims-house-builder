import type { Translation } from '../core';
import type { plan as en } from '../en/plan';

export const plan: Translation<typeof en> = {
  nameThisRoom: 'Ponle nombre a esta habitación',
  densityLegend: 'Densidad en {unit}',
  openBelow: 'hueco abajo',
  printScaleFits: '1:{denominator} ({paper} {orientation})',
  printScaleShrunk: 'Sin escala: no cabe en {paper} a 1:{denominator}, reducido para que quepa',
  orientationPortrait: 'vertical',
  orientationLandscape: 'horizontal',
  popupBlockedPlan: 'Las ventanas emergentes están bloqueadas: permítelas para este sitio para imprimir el plano.',
  popupBlockedBlueprint: 'Las ventanas emergentes están bloqueadas: permítelas para este sitio para imprimir el plano técnico.',
  printFailedPlan: 'No se pudo imprimir el plano. Cierra algunas pestañas y vuelve a intentarlo.',
  printFailedBlueprint: 'No se pudo imprimir el plano técnico. Cierra algunas pestañas y vuelve a intentarlo.',
  printLoadFailedPlan: 'No se pudo cargar lo necesario para imprimir el plano. Comprueba tu conexión y vuelve a intentarlo.',
  printLoadFailedBlueprint: 'No se pudo cargar lo necesario para imprimir el plano técnico. Comprueba tu conexión y vuelve a intentarlo.',
};
