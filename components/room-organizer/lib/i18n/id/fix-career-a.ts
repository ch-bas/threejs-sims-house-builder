import { fill, plural, type MessageParams, type Translation } from '../core';
import type { fixCareerA as en } from '../en/fix-career-a';

export const fixCareerA: Translation<typeof en> = {
  levelLost: 'Kembali ke arsitek level {level}. Capai level {next} lagi untuk membuka: {list}.',
  otherClientsPrice: 'Klien lain ({amount})',
  otherClientsHelp: 'Satu kelompok klien baru gratis; setelah itu masing-masing memakai {amount} dari penghasilan kariermu.',
  rerollTooPoor: 'Klien lain memerlukan {amount}, sedangkan penghasilan kariermu {money}.',
  ateStandingPerDay: (p: MessageParams) => fill(plural(Number(p.count), { other: '{count} kali makan sambil berdiri per hari' }, 'id'), p),
  stairsForAvoiderPerDay: (p: MessageParams) =>
    fill(plural(Number(p.count), { other: '{resident} terpaksa naik tangga {count} kali sehari, padahal tidak suka' }, 'id'), p),
};
