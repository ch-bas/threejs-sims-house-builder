import { afterEach, describe, expect, it } from 'vitest';
import { fill } from './core';
import DE from './de';
import { EN } from './en';
import FR from './fr';
import TR from './tr';
import { LANGS, type Lang, asLang, pickLanguage, plural, setLanguage, t } from './index';

const CATALOGUES = { de: DE, tr: TR, fr: FR } as const;

/** The `{name}` slots a string message uses. */
function slots(message: unknown): string[] {
  return typeof message === 'string' ? [...message.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort() : [];
}

describe('translations (#1038)', () => {
  afterEach(async () => {
    await setLanguage('en');
  });

  it('gives every language every English namespace and key, and no others', () => {
    for (const [lang, catalogue] of Object.entries(CATALOGUES)) {
      expect(Object.keys(catalogue).sort(), lang).toEqual(Object.keys(EN).sort());
      for (const ns of Object.keys(EN) as (keyof typeof EN)[]) {
        expect(Object.keys(catalogue[ns]).sort(), `${lang}.${ns}`).toEqual(Object.keys(EN[ns]).sort());
      }
    }
  });

  it('keeps the same {parameters} in every language for string messages', () => {
    for (const [lang, catalogue] of Object.entries(CATALOGUES)) {
      for (const ns of Object.keys(EN) as (keyof typeof EN)[]) {
        const english = EN[ns] as Record<string, unknown>;
        const other = catalogue[ns] as Record<string, unknown>;
        for (const key of Object.keys(english)) {
          if (typeof english[key] !== 'string' || typeof other[key] !== 'string') continue;
          expect(slots(other[key]), `${lang}.${ns}.${key}`).toEqual(slots(english[key]));
        }
      }
    }
  });

  it('switches language and falls back to English', async () => {
    expect(t('common.close')).toBe('Close');
    await setLanguage('de');
    expect(t('common.close')).toBe('Schließen');
    await setLanguage('tr');
    expect(t('common.close')).toBe('Kapat');
    await setLanguage('fr');
    expect(t('common.close')).toBe('Fermer');
  });

  it('picks the browser language, else English', () => {
    expect(pickLanguage(['de-AT', 'en'])).toBe('de');
    expect(pickLanguage(['tr'])).toBe('tr');
    expect(pickLanguage(['fr-FR'])).toBe('fr');
    expect(pickLanguage(['fr-CA', 'en'])).toBe('fr');
    expect(pickLanguage(['FR-be'])).toBe('fr');
    expect(pickLanguage(['pt-BR'])).toBe('en');
    expect(pickLanguage(undefined)).toBe('en');
    expect(asLang('xx')).toBeNull();
    expect(LANGS).toEqual(['en', 'de', 'tr', 'fr'] satisfies Lang[]);
  });

  it('fills parameters and plurals', () => {
    expect(fill('{a} and {b}', { a: 1 })).toBe('1 and {b}');
    expect(plural(1, { one: '{count} item', other: '{count} items' }, 'en')).toBe('1 item');
    expect(plural(3, { one: '{count} item', other: '{count} items' }, 'en')).toBe('3 items');
    expect(plural(3, { other: '{count} öğe' }, 'tr')).toBe('3 öğe');
    // French counts 0 and 1 as singular (#1048).
    const objets = { one: '{count} objet', other: '{count} objets' };
    expect(plural(0, objets, 'fr')).toBe('0 objet');
    expect(plural(1, objets, 'fr')).toBe('1 objet');
    expect(plural(2, objets, 'fr')).toBe('2 objets');
    expect(plural(0, { one: '{count} item', other: '{count} items' }, 'en')).toBe('0 items');
  });
});
