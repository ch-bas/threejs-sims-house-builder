import type { Translation } from '../core';
import type { stairShapes as en } from '../en/stair-shapes';

export const stairShapes: Translation<typeof en> = {
  lShaped: 'L字',
  uShaped: 'U字',
  turn: '曲がる向き',
  turnLeft: '左',
  turnRight: '右',
};
