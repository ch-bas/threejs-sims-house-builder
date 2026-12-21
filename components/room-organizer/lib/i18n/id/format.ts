import { plural, type Translation } from '../core';
import type { format as en } from '../en/format';

export const format: Translation<typeof en> = {
  justNow: 'baru saja',
  secondsAgo: '{count} detik yang lalu',
  minutesAgo: '{count} menit yang lalu',
  hoursAgo: '{count} jam yang lalu',
  daysAgo: (p) => plural(Number(p.count), { other: '{count} hari yang lalu' }, 'id'),
  millions: '{amount} jt',
  bytes: '{size} B',
  kilobytes: '{size} KB',
  megabytes: '{size} MB',
  unitNameMetric: 'meter',
  unitNameImperial: 'kaki',
  lengthRefusalMetric: '"{text}" bukan panjang yang dapat dibaca kolom ini: coba 3,8 m, 380 cm, atau 12\' 6".',
  lengthRefusalImperial: '"{text}" bukan panjang yang dapat dibaca kolom ini: coba 12\' 6", 12,5 ft, atau 3,8 m.',
};
