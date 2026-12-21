import type { Translation } from '../core';
import type { format as en } from '../en/format';

export const format: Translation<typeof en> = {
  justNow: 'たった今',
  secondsAgo: '{count} 秒前',
  minutesAgo: '{count} 分前',
  hoursAgo: '{count} 時間前',
  daysAgo: '{count} 日前',
  millions: '{amount}M',
  bytes: '{size} B',
  kilobytes: '{size} KB',
  megabytes: '{size} MB',
  unitNameMetric: 'メートル',
  unitNameImperial: 'フィート',
  lengthRefusalMetric: '「{text}」はこの欄で長さとして読み取れません。3.8 m、380 cm、12\' 6" のように入力してください。',
  lengthRefusalImperial: '「{text}」はこの欄で長さとして読み取れません。12\' 6"、12.5 ft、3.8 m のように入力してください。',
};
