import type { Translation } from '../core';
import type { electrical as en } from '../en/electrical';

export const electrical: Translation<typeof en> = {
  viewLabel: 'बिजली का नक्शा',
  viewHint: 'नक्शे पर सॉकेट, स्विच और लाइट पॉइंट, लेजेंड के साथ',
  legendTitle: 'बिजली',
  legendSocket: 'सॉकेट',
  legendDoubleSocket: 'डबल सॉकेट',
  legendSwitch: 'लाइट स्विच',
  legendLight: 'लाइट पॉइंट',
  legendLink: 'स्विच से लाइट',
  linksTitle: 'ये लाइटें चलाता है',
  linksNone: 'इस मंज़िल पर अभी कोई लाइट नहीं है।',
  linksHint: 'घूमें मोड में यह स्विच टिक की गई लाइटें जलाता और बुझाता है।',
  lampNumbered: '{name} {number}',
  switchOffLights: 'लाइटें बुझाएँ',
  switchOnLights: 'लाइटें जलाएँ',
};
