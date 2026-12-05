import { describe, expect, it } from 'vitest';
import { careerClients as deClients } from './de/career-clients';
import { careerOffers as deOffers } from './de/career-offers';
import { careerClients as enClients } from './en/career-clients';
import { careerOffers as enOffers } from './en/career-offers';
import { careerClients as esClients } from './es/career-clients';
import { careerOffers as esOffers } from './es/career-offers';
import { careerClients as frClients } from './fr/career-clients';
import { careerOffers as frOffers } from './fr/career-offers';
import { careerClients as hiClients } from './hi/career-clients';
import { careerOffers as hiOffers } from './hi/career-offers';
import { careerClients as idClients } from './id/career-clients';
import { careerOffers as idOffers } from './id/career-offers';
import { careerClients as jaClients } from './ja/career-clients';
import { careerOffers as jaOffers } from './ja/career-offers';
import { careerClients as ptClients } from './pt/career-clients';
import { careerOffers as ptOffers } from './pt/career-offers';
import { careerClients as trClients } from './tr/career-clients';
import { careerOffers as trOffers } from './tr/career-offers';
import { careerClients as zhClients } from './zh/career-clients';
import { careerOffers as zhOffers } from './zh/career-offers';
import type { Namespace } from './core';

/** The clients' and offers' namespaces (#1022) in every language, beside English. */
const LANGS: Readonly<Record<string, readonly [Namespace, Namespace]>> = {
  de: [deClients, deOffers],
  tr: [trClients, trOffers],
  fr: [frClients, frOffers],
  zh: [zhClients, zhOffers],
  ja: [jaClients, jaOffers],
  id: [idClients, idOffers],
  es: [esClients, esOffers],
  pt: [ptClients, ptOffers],
  hi: [hiClients, hiOffers],
};
const ENGLISH: readonly [Namespace, Namespace] = [enClients, enOffers];

function slots(message: unknown): string[] {
  return typeof message === 'string' ? [...message.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort() : [];
}

const SAMPLES = [
  { count: 1, lot: 'L', size: '9 m × 7 m', floors: 1 },
  { count: 3, lot: 'L', size: '9 m × 7 m', floors: 2 },
];

describe('career clients and offers in ten languages (#1022)', () => {
  it('carry the English keys, message forms and {slots}', () => {
    for (const [lang, namespaces] of Object.entries(LANGS)) {
      namespaces.forEach((ns, i) => {
        const en = ENGLISH[i]!;
        expect(Object.keys(ns).sort(), lang).toEqual(Object.keys(en).sort());
        for (const key of Object.keys(en)) {
          expect(typeof ns[key], `${lang}.${key}`).toBe(typeof en[key]);
          expect(slots(ns[key]), `${lang}.${key}`).toEqual(slots(en[key]));
        }
      });
    }
  });

  it('build every function message without a leftover slot', () => {
    for (const [lang, namespaces] of [...Object.entries(LANGS), ['en', ENGLISH] as const]) {
      for (const ns of namespaces) {
        for (const [key, message] of Object.entries(ns)) {
          if (typeof message !== 'function') continue;
          for (const params of SAMPLES) expect(message(params), `${lang}.${key}`).not.toMatch(/\{\w+\}|undefined|NaN/);
        }
      }
    }
    expect((enClients.householdSingleParent as (p: object) => string)({ count: 1 })).toBe('A parent and a child');
    expect((enClients.lotLine as (p: object) => string)({ lot: 'Starter lot', size: '9 m × 7 m', floors: 2 })).toBe('Starter lot · 9 m × 7 m · 2 storeys');
  });

  it('set French high punctuation after a narrow no-break space, and Chinese and Japanese full-width', () => {
    for (const ns of LANGS.fr!) for (const [key, message] of Object.entries(ns)) if (typeof message === 'string') expect(message, key).not.toMatch(/ [:;!?»]|« /);
    for (const lang of ['zh', 'ja']) {
      for (const ns of LANGS[lang]!) for (const [key, message] of Object.entries(ns)) if (typeof message === 'string') expect(message, `${lang}.${key}`).not.toMatch(/[一-鿿ぁ-ヿ][,.:;!?]/);
    }
  });

  it('gives every resident a name of its own in each language', () => {
    for (const [lang, [clients]] of Object.entries(LANGS)) {
      const names = Object.entries(clients).filter(([key]) => key.startsWith('name')).map(([, name]) => name);
      expect(names.length, lang).toBe(24);
      expect(new Set(names).size, lang).toBe(24);
    }
  });
});
