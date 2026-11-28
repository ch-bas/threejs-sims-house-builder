import type { Translation } from '../core';
import type { plan as en } from '../en/plan';

export const plan: Translation<typeof en> = {
  nameThisRoom: 'Raum benennen',
  densityLegend: 'Dichte in {unit}',
  openBelow: 'offen nach unten',
  printScaleFits: '1:{denominator} ({paper} {orientation})',
  printScaleShrunk: 'Nicht maßstäblich – größer als {paper} bei 1:{denominator}, passend verkleinert',
  orientationPortrait: 'Hochformat',
  orientationLandscape: 'Querformat',
};
