import type { Translation } from '../core';
import type { stacking as en } from '../en/stacking';

export const stacking: Translation<typeof en> = {
  restsOn: 'इस पर रखा है: {surface}',
  restsOnShelf: 'इस पर रखा है: {surface}, खाना {number}',
  putOnFloor: 'फ़र्श पर रखें',
  floorHint: 'इसे फ़र्श पर रखने के लिए खींचते समय Alt दबाए रखें, या खींचने से पहले देर तक दबाएँ।',
  surfaceHint: 'इसे वहाँ रखने के लिए किसी मेज़, काउंटर, शेल्फ़ या खिड़की की चौखट पर खींचें।',
};
