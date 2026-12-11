import type { Translation } from '../core';
import type { stairShapes as en } from '../en/stair-shapes';

export const stairShapes: Translation<typeof en> = {
  lShaped: 'En L',
  uShaped: 'En U',
  turn: 'Virage',
  turnLeft: 'À gauche',
  turnRight: 'À droite',
};
