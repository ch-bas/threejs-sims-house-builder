import type { Translation } from '../core';
import type { stacking as en } from '../en/stacking';

export const stacking: Translation<typeof en> = {
  restsOn: 'Sobre: {surface}',
  restsOnShelf: 'Sobre: {surface}, prateleira {number}',
  putOnFloor: 'Colocar no chão',
  floorHint: 'Segure Alt enquanto arrasta, ou mantenha pressionado antes de arrastar, para deixá-lo no chão.',
  surfaceHint: 'Arraste-o para uma mesa, bancada, prateleira ou parapeito de janela para colocá-lo lá.',
};
