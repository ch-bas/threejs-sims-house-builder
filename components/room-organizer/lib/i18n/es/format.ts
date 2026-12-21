import { plural, type Translation } from '../core';
import type { format as en } from '../en/format';

export const format: Translation<typeof en> = {
  justNow: 'justo ahora',
  secondsAgo: 'hace {count} s',
  minutesAgo: 'hace {count} min',
  hoursAgo: 'hace {count} h',
  daysAgo: (p) => plural(Number(p.count), { one: 'hace {count} día', other: 'hace {count} días' }, 'es'),
  millions: '{amount} M',
  bytes: '{size} B',
  kilobytes: '{size} KB',
  megabytes: '{size} MB',
  unitNameMetric: 'metros',
  unitNameImperial: 'pies',
  lengthRefusalMetric: '«{text}» no es una longitud que este campo pueda leer: prueba 3,8 m, 380 cm o 12\' 6".',
  lengthRefusalImperial: '«{text}» no es una longitud que este campo pueda leer: prueba 12\' 6", 12,5 ft o 3,8 m.',
};
