import { plural, type MessageParams, type Translation } from '../core';
import type { mood as en } from '../en/mood';

export const mood: Translation<typeof en> = {
  title: 'सुकून',
  help: 'हर कमरे का एहसास: गर्म रोशनी वाले लैंप, पौधे, मुलायम चीज़ें, दिन की रोशनी और मेल खाते रंग अंक जोड़ते हैं; बिखराव और बेमेल रंग अंक घटाते हैं।',
  badge: '{feel} {hearts}',
  badgeSpoken: '{feel} ({hearts})',
  heartsOf: '{total} में से {count} दिल',
  feelBare: 'सूना',
  feelHomely: 'घरेलू',
  feelCosy: 'आरामदेह',
  line: '{badge}: {reasons}',
  reasonUp: '{what} (+{points})',
  reasonDown: '{what} (−{points})',
  warmLamps: (p: MessageParams) => plural(Number(p.count), { one: '{count} गर्म रोशनी वाला लैंप', other: '{count} गर्म रोशनी वाले लैंप' }, 'hi'),
  fire: 'आग या मोमबत्तियाँ',
  plants: (p: MessageParams) => plural(Number(p.count), { one: '{count} पौधा', other: '{count} पौधे' }, 'hi'),
  soft: 'बैठने या सोने के लिए कोई मुलायम जगह',
  rug: 'एक कालीन',
  curtains: 'पर्दे',
  window: 'खिड़की से दिन की रोशनी',
  harmony: 'मेल खाते रंग',
  clash: 'बेमेल रंग',
  clutter: (p: MessageParams) => plural(Number(p.count), { one: 'भीड़-भाड़: {count} चीज़', other: 'भीड़-भाड़: {count} चीज़ें' }, 'hi'),
  nothingYet: 'अभी कुछ भी नहीं जुड़ता',
};
