import type { Translation } from '../core';
import type { stacking as en } from '../en/stacking';

export const stacking: Translation<typeof en> = {
  restsOn: 'Diletakkan di: {surface}',
  restsOnShelf: 'Diletakkan di: {surface}, rak {number}',
  putOnFloor: 'Letakkan di lantai',
  floorHint: 'Tahan Alt saat menyeret, atau tekan lama sebelum menyeret, agar barang tetap di lantai.',
  surfaceHint: 'Seret ke meja, meja dapur, rak, atau ambang jendela untuk meletakkannya di sana.',
};
