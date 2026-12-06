import { fill, plural, type MessageParams, type Translation } from '../core';
import type { fixCareerA as en } from '../en/fix-career-a';

export const fixCareerA: Translation<typeof en> = {
  levelLost: 'Zurück auf Architekten-Stufe {level}. Erreiche wieder Stufe {next}, um freizuschalten: {list}.',
  otherClientsPrice: 'Andere Kundschaft ({amount})',
  otherClientsHelp: 'Eine neue Kundschaft ist frei; danach kostet jede {amount} deiner Karriere-Einnahmen.',
  rerollTooPoor: 'Andere Kundschaft kostet {amount}, deine Karriere-Einnahmen betragen {money}.',
  ateStandingPerDay: (p: MessageParams) =>
    fill(plural(Number(p.count), { one: '{count} Mahlzeit pro Tag im Stehen gegessen', other: '{count} Mahlzeiten pro Tag im Stehen gegessen' }, 'de'), p),
  stairsForAvoiderPerDay: (p: MessageParams) =>
    fill(
      plural(
        Number(p.count),
        { one: '{resident}: musste einmal am Tag die Treppe nehmen, obwohl Treppen gemieden werden', other: '{resident}: musste {count}-mal am Tag die Treppe nehmen, obwohl Treppen gemieden werden' },
        'de'
      ),
      p
    ),
};
