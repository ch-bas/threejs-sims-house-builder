import { afterEach, describe, expect, it } from 'vitest';
import { fill } from './core';
import DE from './de';
import { EN } from './en';
import ES from './es';
import FR from './fr';
import HI from './hi';
import ID from './id';
import JA from './ja';
import PT from './pt';
import TR from './tr';
import ZH from './zh';
import { LANGS, type Lang, asLang, htmlLang, pickLanguage, plural, setLanguage, t } from './index';

const CATALOGUES = { de: DE, tr: TR, fr: FR, zh: ZH, ja: JA, id: ID, es: ES, pt: PT, hi: HI } as const;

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

  it('keeps the slots of the plural English count messages (#1237)', () => {
    // English is a function for these three, so the test above skips them.
    const expected = {
      'aCatalogue.itemCount': ['count'],
      'exports.blueprintSubtitle': ['cost', 'count', 'size'],
      'exports.zoneLine': ['area', 'cost', 'count', 'zone'],
    } as const;
    for (const [lang, catalogue] of Object.entries(CATALOGUES)) {
      for (const [id, want] of Object.entries(expected)) {
        const [ns, key] = id.split('.') as [keyof typeof EN, string];
        const message = (catalogue[ns] as Record<string, unknown>)[key];
        if (typeof message === 'string') expect(slots(message), `${lang}.${id}`).toEqual(want);
      }
    }
  });

  it('pluralises English catalogue counts and blueprint lines (#1237)', () => {
    expect(t('aCatalogue.itemCount', { count: 0 })).toBe('0 items');
    expect(t('aCatalogue.itemCount', { count: 1 })).toBe('1 item');
    expect(t('aCatalogue.itemCount', { count: 2 })).toBe('2 items');
    const blueprint = { size: '10 × 8 m', cost: '$90', zone: 'Kitchen', area: '9.0 m²' };
    expect(t('exports.blueprintSubtitle', { ...blueprint, count: 0 })).toBe('10 × 8 m · 0 items · $90');
    expect(t('exports.blueprintSubtitle', { ...blueprint, count: 1 })).toBe('10 × 8 m · 1 item · $90');
    expect(t('exports.blueprintSubtitle', { ...blueprint, count: 2 })).toBe('10 × 8 m · 2 items · $90');
    expect(t('exports.zoneLine', { ...blueprint, count: 0 })).toBe('Kitchen: 0 items · $90 · 9.0 m²');
    expect(t('exports.zoneLine', { ...blueprint, count: 1 })).toBe('Kitchen: 1 item · $90 · 9.0 m²');
    expect(t('exports.zoneLine', { ...blueprint, count: 2 })).toBe('Kitchen: 2 items · $90 · 9.0 m²');
  });

  it('switches language and falls back to English', async () => {
    expect(t('common.close')).toBe('Close');
    await setLanguage('de');
    expect(t('common.close')).toBe('Schließen');
    await setLanguage('tr');
    expect(t('common.close')).toBe('Kapat');
    await setLanguage('fr');
    expect(t('common.close')).toBe('Fermer');
    await setLanguage('zh');
    expect(t('common.close')).toBe('关闭');
    await setLanguage('ja');
    expect(t('common.close')).toBe('閉じる');
    expect(t('format.minutesAgo', { count: 3 })).toBe('3 分前');
  });

  it('opens every Chinese browser tag in Simplified Chinese (#1049)', () => {
    for (const tag of ['zh', 'zh-CN', 'zh-Hans', 'zh-Hans-CN', 'zh-TW', 'zh-HK', 'ZH-hant']) {
      expect(pickLanguage([tag, 'en']), tag).toBe('zh');
    }
    expect(htmlLang('zh')).toBe('zh-Hans');
    expect(htmlLang('de')).toBe('de');
    expect(htmlLang('fr')).toBe('fr');
    expect(htmlLang('ja')).toBe('ja');
    expect(htmlLang('id')).toBe('id');
    expect(htmlLang('es')).toBe('es');
    expect(htmlLang('pt')).toBe('pt-BR');
    expect(htmlLang('hi')).toBe('hi');
  });

  it('writes Chinese without plurals and with full-width punctuation (#1049)', async () => {
    await setLanguage('zh');
    expect(t('panelsBEdit.floorCount', { count: 1 })).toBe('1 层');
    expect(t('panelsBEdit.floorCount', { count: 3 })).toBe('3 层');
    expect(t('aHeader.removeFloorQuestion', { name: '二楼', count: 2 })).toBe('要移除“二楼”及其中的 2 件物品吗？');
    expect(plural(1, { one: 'x', other: '{count} 张' }, 'zh')).toBe('1 张');
    // No ASCII sentence punctuation after a Chinese character.
    for (const [ns, space] of Object.entries(ZH)) {
      for (const [key, message] of Object.entries(space as Record<string, unknown>)) {
        if (typeof message !== 'string') continue;
        expect(/[\u4e00-\u9fff][,.;!?:]/.test(message), `zh.${ns}.${key}: ${message}`).toBe(false);
      }
    }
  });

  it('uses the same Portuguese label for decor across the editor', async () => {
    await setLanguage('pt');
    expect(t('catalogue.category:decor')).toBe('Decoração');
    expect(t('editor.toolDecor')).toBe('Decoração');
    expect(t('aTools.toolDecor')).toBe('Decoração');
  });

  it('picks the browser language, else English', () => {
    expect(pickLanguage(['de-AT', 'en'])).toBe('de');
    expect(pickLanguage(['tr'])).toBe('tr');
    expect(pickLanguage(['fr-FR'])).toBe('fr');
    expect(pickLanguage(['fr-CA', 'en'])).toBe('fr');
    expect(pickLanguage(['FR-be'])).toBe('fr');
    expect(pickLanguage(['ja-JP', 'en-US'])).toBe('ja');
    expect(pickLanguage(['id-ID', 'en'])).toBe('id');
    expect(pickLanguage(['id'])).toBe('id');
    // Indonesian's old code, still sent by some Android and Java browsers.
    expect(pickLanguage(['in-ID'])).toBe('id');
    expect(pickLanguage(['in'])).toBe('id');
    expect(pickLanguage(['es-ES'])).toBe('es');
    expect(pickLanguage(['es-MX', 'en'])).toBe('es');
    expect(pickLanguage(['es-419'])).toBe('es');
    expect(pickLanguage(['pt-BR'])).toBe('pt');
    expect(pickLanguage(['pt-PT'])).toBe('pt');
    expect(pickLanguage(['hi-IN', 'en-IN'])).toBe('hi');
    expect(pickLanguage(['hi'])).toBe('hi');
    // English first in India stays English.
    expect(pickLanguage(['en-IN', 'hi-IN'])).toBe('en');
    expect(pickLanguage(['nl-NL', 'en'])).toBe('en');
    expect(pickLanguage(['constructor'])).toBe('en');
    expect(pickLanguage(undefined)).toBe('en');
    expect(asLang('xx')).toBeNull();
    expect(LANGS).toEqual(['en', 'de', 'tr', 'fr', 'zh', 'ja', 'id', 'es', 'pt', 'hi'] satisfies Lang[]);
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
    expect(plural(1, { other: '{count} 個' }, 'ja')).toBe('1 個');
  });
});
