import type { Translation } from '../core';
import type { panelsB as en } from '../en/panels-b';

export const panelsB: Translation<typeof en> = {
  runRoundLotTaken: 'प्लॉट के किनारे पर पहले से एक {item} है। प्लॉट के चारों ओर नई कतार बिछाने के लिए उसे हटाएँ।',
  runRoundLotBlocked: 'प्लॉट के किनारे पर, जहाँ चारों ओर की कतार बिछेगी, वहाँ {item} है। पहले उसे खिसकाएँ या हटाएँ।',
  runBlocked: 'कतार {item} के ऊपर आ जाएगी। इसे उससे हटकर बनाएँ।',
  fileInPhotoMode: 'पहले फ़ोटो मोड से बाहर निकलें, फिर फ़ाइल दोबारा आज़माएँ।',
};
