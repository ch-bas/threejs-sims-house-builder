import type { Translation } from '../core';
import type { stacking as en } from '../en/stacking';

export const stacking: Translation<typeof en> = {
  restsOn: 'Sobre: {surface}',
  restsOnShelf: 'Sobre: {surface}, estante {number}',
  putOnFloor: 'Poner en el suelo',
  floorHint: 'Mantén Alt mientras arrastras, o mantén pulsado antes de arrastrar, para dejarlo en el suelo.',
  surfaceHint: 'Arrástralo a una mesa, una encimera, un estante o un alféizar para ponerlo ahí.',
};
