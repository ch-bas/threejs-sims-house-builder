import type { Translation } from '../core';
import type { stairShapes as en } from '../en/stair-shapes';

export const stairShapes: Translation<typeof en> = {
  lShaped: 'Em L',
  uShaped: 'Em U',
  turn: 'Giro',
  turnLeft: 'Esquerda',
  turnRight: 'Direita',
};
