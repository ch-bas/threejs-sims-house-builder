import type { Translation } from '../core';
import type { stairShapes as en } from '../en/stair-shapes';

export const stairShapes: Translation<typeof en> = {
  lShaped: 'L şeklinde',
  uShaped: 'U şeklinde',
  turn: 'Dönüş',
  turnLeft: 'Sola',
  turnRight: 'Sağa',
};
