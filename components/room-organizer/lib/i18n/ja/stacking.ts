import type { Translation } from '../core';
import type { stacking as en } from '../en/stacking';

export const stacking: Translation<typeof en> = {
  restsOn: '置き場所：{surface}',
  restsOnShelf: '置き場所：{surface}、{number} 段目',
  putOnFloor: '床に置く',
  floorHint: '床に置いたままにするには、ドラッグ中に Alt を押し続けるか、ドラッグの前に長押ししてください。',
  surfaceHint: 'テーブル、カウンター、棚、窓台にドラッグすると、そこに置けます。',
};
