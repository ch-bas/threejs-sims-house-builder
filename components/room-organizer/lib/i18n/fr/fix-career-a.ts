import { fill, plural, type MessageParams, type Translation } from '../core';
import type { fixCareerA as en } from '../en/fix-career-a';

export const fixCareerA: Translation<typeof en> = {
  levelLost: 'Retour au niveau d’architecte {level} : {list} de nouveau verrouillé.',
  otherClientsPrice: 'Autres clients ({amount})',
  otherClientsHelp: 'Un nouveau groupe de clients est gratuit ; ensuite, chacun coûte {amount} sur vos gains de carrière.',
  rerollTooPoor: 'D’autres clients coûtent {amount}, et vos gains de carrière sont de {money}.',
  ateStandingPerDay: (p: MessageParams) => fill(plural(Number(p.count), { one: '{count} repas par jour pris debout', other: '{count} repas par jour pris debout' }, 'fr'), p),
  stairsForAvoiderPerDay: (p: MessageParams) =>
    fill(
      plural(Number(p.count), { one: '{resident} : a dû prendre l’escalier une fois par jour malgré tout', other: '{resident} : a dû prendre l’escalier {count} fois par jour malgré tout' }, 'fr'),
      p
    ),
};
