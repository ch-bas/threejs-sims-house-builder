import type { Translation } from '../core';
import type { electrical as en } from '../en/electrical';

export const electrical: Translation<typeof en> = {
  viewLabel: 'Denah listrik',
  viewHint: 'Stopkontak, sakelar, dan titik lampu di denah, dengan keterangan',
  legendTitle: 'Listrik',
  legendSocket: 'Stopkontak',
  legendDoubleSocket: 'Stopkontak ganda',
  legendSwitch: 'Sakelar lampu',
  legendLight: 'Titik lampu',
  legendLink: 'Sakelar ke lampu',
  linksTitle: 'Mengontrol lampu ini',
  linksNone: 'Belum ada lampu di lantai ini.',
  linksHint: 'Di mode Jelajahi, sakelar ini menyalakan dan mematikan lampu yang dicentang.',
  lampNumbered: '{name} {number}',
  switchOffLights: 'Matikan lampu',
  switchOnLights: 'Nyalakan lampu',
};
