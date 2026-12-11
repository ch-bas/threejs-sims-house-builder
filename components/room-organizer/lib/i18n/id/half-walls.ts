import type { Translation } from '../core';
import type { halfWalls as en } from '../en/half-walls';

export const halfWalls: Translation<typeof en> = {
  title: 'Tinggi dinding',
  full: 'Penuh',
  half: 'Setengah',
  top: 'Atas',
  itemTooTall: '{item} di dinding ini tidak muat di bawah tinggi itu. Pindahkan dulu.',
  decorAbove: 'Benda ini akan menjulang di atas dinding setengah tempatnya digantung.',
};
