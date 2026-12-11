import type { Translation } from '../core';
import type { stairShapes as en } from '../en/stair-shapes';

export const stairShapes: Translation<typeof en> = {
  lShaped: 'L 形',
  uShaped: 'U 形',
  turn: '转向',
  turnLeft: '向左',
  turnRight: '向右',
};
