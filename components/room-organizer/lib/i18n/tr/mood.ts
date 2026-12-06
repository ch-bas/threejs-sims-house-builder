import { plural, type MessageParams, type Translation } from '../core';
import type { mood as en } from '../en/mood';

export const mood: Translation<typeof en> = {
  title: 'Rahatlık',
  help: 'Her odanın havası: sıcak ışıklı lambalar, bitkiler, yumuşak eşyalar, gün ışığı ve uyumlu renkler puan katar; dağınıklık ve uyumsuz renkler puan düşürür.',
  badge: '{feel} {hearts}',
  badgeSpoken: '{feel} ({hearts})',
  heartsOf: '{total} kalpten {count}',
  feelBare: 'Boş',
  feelHomely: 'Ev gibi',
  feelCosy: 'Rahat',
  line: '{badge}: {reasons}',
  reasonUp: '{what} (+{points})',
  reasonDown: '{what} (−{points})',
  warmLamps: (p: MessageParams) => plural(Number(p.count), { other: '{count} sıcak ışıklı lamba' }, 'tr'),
  fire: 'bir ateş ya da mumlar',
  plants: (p: MessageParams) => plural(Number(p.count), { other: '{count} bitki' }, 'tr'),
  soft: 'oturacak ya da uyuyacak yumuşak bir yer',
  rug: 'bir halı',
  curtains: 'perdeler',
  window: 'pencereden gün ışığı',
  harmony: 'birbirine uyan renkler',
  clash: 'uyumsuz renkler',
  clutter: (p: MessageParams) => plural(Number(p.count), { other: 'kalabalık: {count} parça' }, 'tr'),
  nothingYet: 'henüz puan katan bir şey yok',
};
