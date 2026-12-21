import { plural, type Translation } from '../core';
import type { format as en } from '../en/format';

export const format: Translation<typeof en> = {
  justNow: 'gerade eben',
  secondsAgo: 'vor {count} s',
  minutesAgo: 'vor {count} Min.',
  hoursAgo: 'vor {count} Std.',
  daysAgo: (p) => plural(Number(p.count), { one: 'vor {count} Tag', other: 'vor {count} Tagen' }, 'de'),
  millions: '{amount} Mio.',
  bytes: '{size} B',
  kilobytes: '{size} KB',
  megabytes: '{size} MB',
  unitNameMetric: 'Meter',
  unitNameImperial: 'Fuß',
  lengthRefusalMetric: '„{text}“ kann dieses Feld nicht als Länge lesen: versuch 3,8 m, 380 cm oder 12\' 6".',
  lengthRefusalImperial: '„{text}“ kann dieses Feld nicht als Länge lesen: versuch 12\' 6", 12,5 ft oder 3,8 m.',
};
