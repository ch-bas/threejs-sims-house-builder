import { plural, type Translation } from '../core';
import type { format as en } from '../en/format';

export const format: Translation<typeof en> = {
  justNow: 'agora mesmo',
  secondsAgo: 'há {count} s',
  minutesAgo: 'há {count} min',
  hoursAgo: 'há {count} h',
  daysAgo: (p) => plural(Number(p.count), { one: 'há {count} dia', other: 'há {count} dias' }, 'pt'),
  millions: '{amount} mi',
  bytes: '{size} B',
  kilobytes: '{size} KB',
  megabytes: '{size} MB',
  unitNameMetric: 'metros',
  unitNameImperial: 'pés',
  lengthRefusalMetric: '“{text}” não é um comprimento que este campo consiga ler: tente 3,8 m, 380 cm ou 12\' 6".',
  lengthRefusalImperial: '“{text}” não é um comprimento que este campo consiga ler: tente 12\' 6", 12,5 ft ou 3,8 m.',
};
