import { plural, type Translation } from '../core';
import type { format as en } from '../en/format';

export const format: Translation<typeof en> = {
  justNow: 'à l’instant',
  secondsAgo: 'il y a {count} s',
  minutesAgo: 'il y a {count} min',
  hoursAgo: 'il y a {count} h',
  daysAgo: (p) => plural(Number(p.count), { one: 'il y a {count} jour', other: 'il y a {count} jours' }, 'fr'),
  millions: '{amount} M',
  bytes: '{size} o',
  kilobytes: '{size} Ko',
  megabytes: '{size} Mo',
  unitNameMetric: 'mètres',
  unitNameImperial: 'pieds',
  lengthRefusalMetric: '« {text} » n’est pas une longueur lisible par ce champ : essayez 3,8 m, 380 cm ou 12\' 6".',
  lengthRefusalImperial: '« {text} » n’est pas une longueur lisible par ce champ : essayez 12\' 6", 12,5 ft ou 3,8 m.',
};
