import type { Translation } from '../core';
import type { stairShapes as en } from '../en/stair-shapes';

export const stairShapes: Translation<typeof en> = {
  lShaped: 'Bentuk L',
  uShaped: 'Bentuk U',
  turn: 'Belokan',
  turnLeft: 'Kiri',
  turnRight: 'Kanan',
};
