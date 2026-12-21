import { plural, type Translation } from '../core';
import type { format as en } from '../en/format';

export const format: Translation<typeof en> = {
  justNow: 'अभी-अभी',
  secondsAgo: '{count} सेकंड पहले',
  minutesAgo: '{count} मिनट पहले',
  hoursAgo: '{count} घंटे पहले',
  daysAgo: (p) => plural(Number(p.count), { one: '{count} दिन पहले', other: '{count} दिन पहले' }),
  millions: '{amount}M',
  bytes: '{size} B',
  kilobytes: '{size} KB',
  megabytes: '{size} MB',
  unitNameMetric: 'मीटर',
  unitNameImperial: 'फ़ुट',
  lengthRefusalMetric: '"{text}" ऐसी लंबाई नहीं है जिसे यह फ़ील्ड पढ़ सके: 3.8 m, 380 cm या 12\' 6" आज़माएँ।',
  lengthRefusalImperial: '"{text}" ऐसी लंबाई नहीं है जिसे यह फ़ील्ड पढ़ सके: 12\' 6", 12.5 ft या 3.8 m आज़माएँ।',
};
