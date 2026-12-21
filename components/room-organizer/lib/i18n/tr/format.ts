import { plural, type Translation } from '../core';
import type { format as en } from '../en/format';

export const format: Translation<typeof en> = {
  justNow: 'az önce',
  secondsAgo: '{count} sn önce',
  minutesAgo: '{count} dk önce',
  hoursAgo: '{count} sa önce',
  daysAgo: (p) => plural(Number(p.count), { other: '{count} gün önce' }, 'tr'),
  millions: '{amount} Mn',
  bytes: '{size} B',
  kilobytes: '{size} KB',
  megabytes: '{size} MB',
  unitNameMetric: 'metre',
  unitNameImperial: 'fit',
  lengthRefusalMetric: '“{text}” bu alanda bir uzunluk olarak okunamıyor: 3,8 m, 380 cm ya da 12\' 6" gibi yazın.',
  lengthRefusalImperial: '“{text}” bu alanda bir uzunluk olarak okunamıyor: 12\' 6", 12,5 ft ya da 3,8 m gibi yazın.',
};
