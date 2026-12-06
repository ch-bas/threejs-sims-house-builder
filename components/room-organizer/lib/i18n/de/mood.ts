import { plural, type MessageParams, type Translation } from '../core';
import type { mood as en } from '../en/mood';

export const mood: Translation<typeof en> = {
  title: 'Gemütlichkeit',
  help: 'Wie sich jeder Raum anfühlt: warme Lampen, Pflanzen, Weiches, Tageslicht und passende Farben tragen bei; Unordnung und Farben, die sich beißen, ziehen ab.',
  badge: '{feel} {hearts}',
  badgeSpoken: '{feel} ({hearts})',
  heartsOf: '{count} von {total} Herzen',
  feelBare: 'Kahl',
  feelHomely: 'Wohnlich',
  feelCosy: 'Gemütlich',
  line: '{badge}: {reasons}',
  reasonUp: '{what} (+{points})',
  reasonDown: '{what} (−{points})',
  warmLamps: (p: MessageParams) => plural(Number(p.count), { one: '{count} Lampe mit warmem Licht', other: '{count} Lampen mit warmem Licht' }, 'de'),
  fire: 'ein Feuer oder Kerzen',
  plants: (p: MessageParams) => plural(Number(p.count), { one: '{count} Pflanze', other: '{count} Pflanzen' }, 'de'),
  soft: 'etwas Weiches zum Sitzen oder Schlafen',
  rug: 'ein Teppich',
  curtains: 'Vorhänge',
  window: 'Tageslicht durch ein Fenster',
  harmony: 'Farben, die zusammenpassen',
  clash: 'Farben, die sich beißen',
  clutter: (p: MessageParams) => plural(Number(p.count), { one: 'vollgestellt: {count} Teil', other: 'vollgestellt: {count} Teile' }, 'de'),
  nothingYet: 'noch trägt nichts dazu bei',
};
