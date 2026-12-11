import type { Translation } from '../core';
import type { halfWalls as en } from '../en/half-walls';

export const halfWalls: Translation<typeof en> = {
  title: 'Altura da parede',
  full: 'Inteira',
  half: 'Meia',
  top: 'Topo',
  itemTooTall: 'O item “{item}” desta parede não caberia abaixo dessa altura. Mova-o primeiro.',
  openingTooTall: 'O item “{item}” passaria do topo da meia parede onde está.',
  decorAbove: 'Ele passaria do topo da meia parede onde está pendurado.',
};
