import { fill, plural, type MessageParams, type Translation } from '../core';
import type { fixCareerA as en } from '../en/fix-career-a';

export const fixCareerA: Translation<typeof en> = {
  levelLost: 'Yeniden mimar seviyesi {level}. Şunlar seviye {next} ile tekrar açılır: {list}.',
  otherClientsPrice: 'Diğer müşteriler ({amount})',
  otherClientsHelp: 'Yeni bir müşteri grubu ücretsiz; sonrakilerin her biri kariyer kazancından {amount} tutar.',
  rerollTooPoor: 'Diğer müşteriler {amount} tutuyor, kariyer kazancın {money}.',
  ateStandingPerDay: (p: MessageParams) => fill(plural(Number(p.count), { other: 'Günde {count} öğün ayakta yendi' }, 'tr'), p),
  stairsForAvoiderPerDay: (p: MessageParams) =>
    fill(plural(Number(p.count), { other: '{resident}: merdivenden kaçınmasına rağmen günde {count} kez merdiven kullanmak zorunda kaldı' }, 'tr'), p),
};
