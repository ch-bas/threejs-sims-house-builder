import type { Translation } from '../core';
import type { plan as en } from '../en/plan';

export const plan: Translation<typeof en> = {
  nameThisRoom: 'Bu odaya ad ver',
  densityLegend: '{unit} yoğunluğu',
  openBelow: 'altı açık',
};
