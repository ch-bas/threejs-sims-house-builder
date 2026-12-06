import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getLanguage, setLanguage } from './i18n';
import {
  LANGUAGE_KEY,
  chooseLanguage,
  initialLanguage,
  resetLanguageChoiceForTests,
  startLanguage,
  storedLanguage,
} from './language';
import { LANGUAGE_BOOT_SCRIPT } from './language-boot';
import { resetTourPhaseForTests, setTourPhase } from './tour-session';

// The language preference (#1038).

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  };
}

let storage: Storage;

beforeEach(() => {
  storage = memoryStorage();
  resetTourPhaseForTests();
  setTourPhase('none');
});

afterEach(async () => {
  resetLanguageChoiceForTests();
  resetTourPhaseForTests();
  vi.restoreAllMocks();
  await setLanguage('en');
});

describe('the opening language', () => {
  it('is the stored choice, validated, else the browser’s', () => {
    expect(initialLanguage(['de-AT'], storage)).toBe('de');
    expect(initialLanguage(['nl-NL', 'tr-TR'], storage)).toBe('tr');
    expect(initialLanguage(['nl-NL'], storage)).toBe('en');
    expect(initialLanguage(['fr-CA', 'de'], storage)).toBe('fr');
    storage.setItem(LANGUAGE_KEY, 'tr');
    expect(initialLanguage(['de'], storage)).toBe('tr');
    storage.setItem(LANGUAGE_KEY, 'klingon');
    expect(storedLanguage(storage)).toBeNull();
    expect(initialLanguage(['de'], storage)).toBe('de');
  });

  it('loads at boot and writes nothing', async () => {
    await startLanguage(['de-DE'], storage);
    expect(getLanguage()).toBe('de');
    expect(storage.length).toBe(0);
  });
});

describe('the picker’s choice', () => {
  it('shows and is remembered', async () => {
    expect(await chooseLanguage('tr', storage)).toBe(true);
    expect(getLanguage()).toBe('tr');
    expect(storage.getItem(LANGUAGE_KEY)).toBe('tr');
  });

  it('in a share-link tour shows at once and is written only when the tour ends', async () => {
    setTourPhase('touring');
    expect(await chooseLanguage('de', storage)).toBe(true);
    expect(getLanguage()).toBe('de');
    expect(storage.length).toBe(0);
    setTourPhase('kept');
    expect(storage.getItem(LANGUAGE_KEY)).toBe('de');
  });
});

describe('the tab title (#1154)', () => {
  it('follows the shown language, and English keeps the page\'s own', async () => {
    const root = { lang: 'en', setAttribute: () => undefined, removeAttribute: () => undefined };
    const doc = { title: 'Three.js Sims-like House Builder', documentElement: root, getElementsByTagName: () => [] };
    vi.stubGlobal('document', doc);
    try {
      expect(await chooseLanguage('de', storage)).toBe(true);
      expect(doc.title).toBe('Three.js Hausplaner');
      expect(await chooseLanguage('hi', storage)).toBe(true);
      expect(doc.title).toBe('Three.js घर निर्माता');
      expect(await chooseLanguage('en', storage)).toBe(true);
      expect(doc.title).toBe('Three.js Sims-like House Builder');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('the boot script', () => {
  it('names the key and the languages, and sets <html lang> without throwing', () => {
    expect(LANGUAGE_BOOT_SCRIPT).toContain(JSON.stringify(LANGUAGE_KEY));
    const doc = { documentElement: { lang: 'en' } };
    const run = new Function('localStorage', 'navigator', 'document', LANGUAGE_BOOT_SCRIPT) as (
      s: Pick<Storage, 'getItem'>,
      n: { languages: string[]; language: string },
      d: typeof doc
    ) => void;
    run({ getItem: () => null }, { languages: ['tr-TR'], language: 'tr-TR' }, doc);
    expect(doc.documentElement.lang).toBe('tr');
    run({ getItem: () => 'de' }, { languages: ['tr-TR'], language: 'tr-TR' }, doc);
    expect(doc.documentElement.lang).toBe('de');
    run({ getItem: () => 'xx' }, { languages: [], language: 'nl' }, doc);
    expect(doc.documentElement.lang).toBe('en');
    run({ getItem: () => null }, { languages: ['fr-BE', 'de'], language: 'fr-BE' }, doc);
    expect(doc.documentElement.lang).toBe('fr');
    run({ getItem: () => 'fr' }, { languages: ['de'], language: 'de' }, doc);
    expect(doc.documentElement.lang).toBe('fr');
    run(
      {
        getItem: () => {
          throw new Error('blocked');
        },
      },
      { languages: ['de'], language: 'de' },
      doc
    );
    expect(doc.documentElement.lang).toBe('de');
  });

  it('marks Chinese as Simplified, so the browser picks Simplified glyph forms (#1049)', () => {
    const doc = { documentElement: { lang: 'en' } };
    const run = new Function('localStorage', 'navigator', 'document', LANGUAGE_BOOT_SCRIPT) as (
      s: Pick<Storage, 'getItem'>,
      n: { languages: string[]; language: string },
      d: typeof doc
    ) => void;
    run({ getItem: () => null }, { languages: ['zh-TW', 'en'], language: 'zh-TW' }, doc);
    expect(doc.documentElement.lang).toBe('zh-Hans');
    run({ getItem: () => 'zh' }, { languages: ['de'], language: 'de' }, doc);
    expect(doc.documentElement.lang).toBe('zh-Hans');
  });

  it('opens Indonesian for the legacy code `in`, and Portuguese as pt-BR', () => {
    const doc = { documentElement: { lang: 'en' } };
    const run = new Function('localStorage', 'navigator', 'document', LANGUAGE_BOOT_SCRIPT) as (
      s: Pick<Storage, 'getItem'>,
      n: { languages: string[]; language: string },
      d: typeof doc
    ) => void;
    run({ getItem: () => null }, { languages: ['in-ID', 'en'], language: 'in-ID' }, doc);
    expect(doc.documentElement.lang).toBe('id');
    run({ getItem: () => null }, { languages: ['id-ID'], language: 'id-ID' }, doc);
    expect(doc.documentElement.lang).toBe('id');
    run({ getItem: () => null }, { languages: ['constructor'], language: 'constructor' }, doc);
    expect(doc.documentElement.lang).toBe('en');
    run({ getItem: () => null }, { languages: ['es-MX'], language: 'es-MX' }, doc);
    expect(doc.documentElement.lang).toBe('es');
    run({ getItem: () => null }, { languages: ['pt-PT'], language: 'pt-PT' }, doc);
    expect(doc.documentElement.lang).toBe('pt-BR');
    run({ getItem: () => 'pt' }, { languages: ['de'], language: 'de' }, doc);
    expect(doc.documentElement.lang).toBe('pt-BR');
  });

  it('opens Hindi for a Hindi browser, and English for an English one in India', () => {
    const doc = { documentElement: { lang: 'en' } };
    const run = new Function('localStorage', 'navigator', 'document', LANGUAGE_BOOT_SCRIPT) as (
      s: Pick<Storage, 'getItem'>,
      n: { languages: string[]; language: string },
      d: typeof doc
    ) => void;
    run({ getItem: () => null }, { languages: ['hi-IN', 'en-IN'], language: 'hi-IN' }, doc);
    expect(doc.documentElement.lang).toBe('hi');
    run({ getItem: () => null }, { languages: ['en-IN', 'hi'], language: 'en-IN' }, doc);
    expect(doc.documentElement.lang).toBe('en');
    run({ getItem: () => 'hi' }, { languages: ['de'], language: 'de' }, doc);
    expect(doc.documentElement.lang).toBe('hi');
  });
});
