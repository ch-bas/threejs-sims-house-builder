import { plural, type Translation } from '../core';
import type { format as en } from '../en/format';

export const format: Translation<typeof en> = {
  justNow: '刚刚',
  secondsAgo: '{count} 秒前',
  minutesAgo: '{count} 分钟前',
  hoursAgo: '{count} 小时前',
  daysAgo: (p) => plural(Number(p.count), { other: '{count} 天前' }, 'zh'),
  // "1.25" million is 125 万: Chinese counts large amounts in ten-thousands.
  millions: (p) => `${Math.round(Number(p.amount) * 100)}万`,
  bytes: '{size} B',
  kilobytes: '{size} KB',
  megabytes: '{size} MB',
  unitNameMetric: '米',
  unitNameImperial: '英尺',
  lengthRefusalMetric: '此栏无法将“{text}”识别为长度：请输入 3.8 m、380 cm 或 12\' 6"。',
  lengthRefusalImperial: '此栏无法将“{text}”识别为长度：请输入 12\' 6"、12.5 ft 或 3.8 m。',
};
