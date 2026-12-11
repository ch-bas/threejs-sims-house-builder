import type { Translation } from '../core';
import type { halfWalls as en } from '../en/half-walls';

export const halfWalls: Translation<typeof en> = {
  title: 'Altura de la pared',
  full: 'Completa',
  half: 'Media',
  top: 'Arriba',
  itemTooTall: 'El objeto «{item}» de esta pared no cabría bajo esa altura. Muévelo primero.',
  openingTooTall: 'El objeto «{item}» sobresaldría por encima del murete en el que está.',
  decorAbove: 'Sobresaldría por encima del murete en el que cuelga.',
};
