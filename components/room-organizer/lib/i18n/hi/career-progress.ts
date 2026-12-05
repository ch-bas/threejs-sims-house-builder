import { type MessageParams, plural, type Translation } from '../core';
import type { careerProgress as en } from '../en/career-progress';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);
const signed = (p: MessageParams): string => {
  const delta = n(p, 'delta');
  return delta < 0 ? `−${Math.abs(delta)}` : `+${delta}`;
};

export const careerProgress: Translation<typeof en> = {
  itemLocked: 'आर्किटेक्ट स्तर {level} पर खुलता है। प्रतिष्ठा पाने के लिए प्रोजेक्ट पूरे करें।',
  lockedBadge: 'स्तर {level}',
  floorsLocked: 'आर्किटेक्ट स्तर {level} पर और मंज़िलें मिलेंगी।',
  alreadyHandedOver: 'यह घर पहले ही सौंपा जा चुका है: यह आपके करियर इतिहास में है।',
  notWhileTouring: 'जब आप किसी शेयर किए गए घर को देख रहे होते हैं, तब आपका करियर सहेजा नहीं जाता।',
  newerCareer: 'आपका करियर ऐप के नए संस्करण ने सहेजा था, इसलिए यह संस्करण उसे नहीं बदलेगा। अपडेट करने के लिए पेज फिर से लोड करें।',
  noRoom: 'आपका करियर सहेजा नहीं जा सका: इस ब्राउज़र का स्टोरेज भरा है। कोई सहेजा गया लेआउट या पुराना पुनर्स्थापना बिंदु हटाएँ और फिर से कोशिश करें।',
  invalidCareer: 'यह सौंपना दर्ज नहीं हो सका: इसका नतीजा हिसाब से मेल नहीं खाता। न कुछ भुगतान हुआ, न कुछ सहेजा गया।',
  storageBlocked: 'आपका करियर सहेजा नहीं जा सका: यह ब्राउज़र इस साइट के लिए स्टोरेज रोकता है।',
  backupHoldsCareer: (p: MessageParams) =>
    plural(n(p), { one: 'आपका आर्किटेक्ट करियर ({count} पूरा घर)', other: 'आपका आर्किटेक्ट करियर ({count} पूरे घर)' }),
  restoredCareer: (p: MessageParams) =>
    plural(n(p), { one: 'आपके करियर के लिए {count} पूरा घर', other: 'आपके करियर के लिए {count} पूरे घर' }),
  failedCareer: 'आपका करियर',
  title: 'आर्किटेक्ट करियर',
  level: 'स्तर {level}',
  earnings: 'कमाई',
  reputation: 'प्रतिष्ठा',
  towardsNext: 'अगले स्तर तक प्रगति',
  progressText: 'स्तर {level} के लिए {span} में से {into} प्रतिष्ठा',
  topLevel: 'सबसे ऊँचा स्तर मिल गया',
  nextOpens: 'स्तर {level} पर खुलेगा: {list}',
  lotStarter: 'शुरुआती प्लॉट',
  lotNarrow: 'पतले कतारबद्ध प्लॉट',
  lotCorner: 'कोने के प्लॉट',
  lotSloped: 'ढलान वाले प्लॉट',
  lotWideGarden: 'चौड़े बगीचे वाले प्लॉट',
  unlockTier2: 'कैटलॉग का और हिस्सा',
  unlockTier3: 'प्रीमियम सामान',
  unlockFloors: (p: MessageParams) => plural(n(p), { one: '{count} मंज़िल तक', other: '{count} मंज़िलों तक' }),
  unlockWishes: (p: MessageParams) => plural(n(p), { one: '{count} इच्छा वाले ग्राहक', other: '{count} इच्छाओं वाले ग्राहक' }),
  levelReached: 'आर्किटेक्ट स्तर {level}! नया: {list}।',
  history: 'पूरे हुए घर',
  historyEmpty: 'अभी तक कोई घर नहीं सौंपा गया। हर घर अपनी फ़ीस देता है और आपकी प्रतिष्ठा बढ़ाता है।',
  starsLabel: (p: MessageParams) => plural(n(p), { one: '3 में से {count} सितारा', other: '3 में से {count} सितारे' }),
  paid: '{amount} मिले',
  reputationChange: (p: MessageParams) => `${signed(p)} प्रतिष्ठा`,
  dailyTag: 'आज का प्रोजेक्ट',
  quickTag: 'छोटा काम',
  commissionFallback: 'प्रोजेक्ट',
  houseGone: 'इसका सहेजा गया घर हटा दिया गया था।',
  noNewTab: 'ब्राउज़र ने नया टैब नहीं खोला। इस साइट के लिए पॉप-अप की अनुमति दें और फिर से कोशिश करें।',
  tooBigToView: 'यह घर लिंक के रूप में खोलने के लिए बहुत बड़ा है।',
  view: 'देखें',
  viewHint: 'इसे नए टैब में केवल देखने के लिए खोलें',
  viewNamed: '“{name}” देखें',
  copy: 'कॉपी खोलें',
  copyHint: 'अपनी लाइब्रेरी में एक कॉपी सहेजें और बनाना जारी रखने के लिए उसे खोलें',
  copyNamed: '“{name}” की कॉपी खोलें',
  copyQuestion: '“{name}” की कॉपी खोलें?',
  copyName: '{name} (कॉपी)',
  openedCopy: '“{name}” की कॉपी खोली गई। पूर्ववत करने पर आपका पिछला घर वापस आ जाता है।',
};
