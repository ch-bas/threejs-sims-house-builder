import type { Translation } from '../core';
import type { stacking as en } from '../en/stacking';

export const stacking: Translation<typeof en> = {
  restsOn: 'Üzerinde durduğu yer: {surface}',
  restsOnShelf: 'Üzerinde durduğu yer: {surface}, raf {number}',
  putOnFloor: 'Yere koy',
  floorHint: 'Yerde kalması için sürüklerken Alt tuşunu basılı tutun veya sürüklemeden önce basılı tutun.',
  surfaceHint: 'Oraya koymak için bir masaya, tezgâha, rafa veya pencere pervazına sürükleyin.',
};
