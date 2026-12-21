import { plural } from '../core';

/** Ages, unit names and the length refusal written by `lib/format.ts` (#1042). */
export const format = {
  justNow: 'just now',
  secondsAgo: '{count} s ago',
  minutesAgo: '{count} min ago',
  hoursAgo: '{count} h ago',
  daysAgo: (p) => plural(Number(p.count), { one: '{count} day ago', other: '{count} days ago' }, 'en'),
  /** A million and up in a narrow readout: "1.25M". */
  millions: '{amount}M',
  /** A stored size (Storage & backup). */
  bytes: '{size} B',
  kilobytes: '{size} KB',
  megabytes: '{size} MB',
  unitNameMetric: 'metres',
  unitNameImperial: 'feet',
  lengthRefusalMetric: '"{text}" isn\'t a length this field can read: try 3.8 m, 380 cm or 12\' 6".',
  lengthRefusalImperial: '"{text}" isn\'t a length this field can read: try 12\' 6", 12.5 ft or 3.8 m.',
} as const satisfies Record<string, string | ((p: Readonly<Record<string, string | number>>) => string)>;
