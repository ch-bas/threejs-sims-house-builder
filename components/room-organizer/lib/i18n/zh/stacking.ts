import type { Translation } from '../core';
import type { stacking as en } from '../en/stacking';

export const stacking: Translation<typeof en> = {
  restsOn: '放在：{surface}',
  restsOnShelf: '放在：{surface}，第 {number} 层',
  putOnFloor: '放到地上',
  floorHint: '拖动时按住 Alt，或在拖动前长按，即可让它留在地上。',
  surfaceHint: '把它拖到桌子、台面、架子或窗台上，就能放在那里。',
};
