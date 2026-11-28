import type { Translation } from '../core';
import type { plan as en } from '../en/plan';

export const plan: Translation<typeof en> = {
  nameThisRoom: 'Bu odaya ad ver',
  densityLegend: '{unit} yoğunluğu',
  openBelow: 'altı açık',
  printScaleFits: '1:{denominator} ({paper} {orientation})',
  printScaleShrunk: 'Ölçekli değil — 1:{denominator} ölçekte {paper} boyutunu aşıyor, sığacak kadar küçültüldü',
  orientationPortrait: 'dikey',
  orientationLandscape: 'yatay',
};
