import type { Translation } from '../core';
import type { stairShapes as en } from '../en/stair-shapes';

export const stairShapes: Translation<typeof en> = {
  lShaped: 'L-förmig',
  uShaped: 'U-förmig',
  turn: 'Wendung',
  turnLeft: 'Links',
  turnRight: 'Rechts',
};
