import type { Translation } from '../core';
import type { stairShapes as en } from '../en/stair-shapes';

export const stairShapes: Translation<typeof en> = {
  lShaped: 'En L',
  uShaped: 'En U',
  turn: 'Giro',
  turnLeft: 'Izquierda',
  turnRight: 'Derecha',
};
