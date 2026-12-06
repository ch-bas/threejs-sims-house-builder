// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOOT_LINE, BOOT_TEXT_META, bootLine, bootTextMetaScript, bootTextScript } from './boot-text';
import { LANG_TAGS, LANGS } from './i18n/core';
import { common as deCommon } from './i18n/de/common';
import { panelsBWalk as deWalk } from './i18n/de/panels-b-walk';
import { common as enCommon } from './i18n/en/common';
import { panelsBWalk as enWalk } from './i18n/en/panels-b-walk';
import { common as esCommon } from './i18n/es/common';
import { panelsBWalk as esWalk } from './i18n/es/panels-b-walk';
import { common as frCommon } from './i18n/fr/common';
import { panelsBWalk as frWalk } from './i18n/fr/panels-b-walk';
import { common as hiCommon } from './i18n/hi/common';
import { panelsBWalk as hiWalk } from './i18n/hi/panels-b-walk';
import { common as idCommon } from './i18n/id/common';
import { panelsBWalk as idWalk } from './i18n/id/panels-b-walk';
import { common as jaCommon } from './i18n/ja/common';
import { panelsBWalk as jaWalk } from './i18n/ja/panels-b-walk';
import { common as ptCommon } from './i18n/pt/common';
import { panelsBWalk as ptWalk } from './i18n/pt/panels-b-walk';
import { common as trCommon } from './i18n/tr/common';
import { panelsBWalk as trWalk } from './i18n/tr/panels-b-walk';
import { common as zhCommon } from './i18n/zh/common';
import { panelsBWalk as zhWalk } from './i18n/zh/panels-b-walk';
import { NOT_FOUND_TEXT, NOT_FOUND_TITLE_AT } from './not-found-text';

const DICTIONARIES = {
  en: { loading: enWalk.loadingTitle, title: enCommon.documentTitle },
  de: { loading: deWalk.loadingTitle, title: deCommon.documentTitle },
  tr: { loading: trWalk.loadingTitle, title: trCommon.documentTitle },
  fr: { loading: frWalk.loadingTitle, title: frCommon.documentTitle },
  zh: { loading: zhWalk.loadingTitle, title: zhCommon.documentTitle },
  ja: { loading: jaWalk.loadingTitle, title: jaCommon.documentTitle },
  id: { loading: idWalk.loadingTitle, title: idCommon.documentTitle },
  es: { loading: esWalk.loadingTitle, title: esCommon.documentTitle },
  pt: { loading: ptWalk.loadingTitle, title: ptCommon.documentTitle },
  hi: { loading: hiWalk.loadingTitle, title: hiCommon.documentTitle },
};
const OTHER_TAGS = LANGS.filter((lang) => lang !== 'en').map((lang) => LANG_TAGS[lang]);

/** Runs a box's script as the parser would: right after the box, with currentScript set. */
function runAfterBox(markup: string, script: string): HTMLElement {
  document.body.innerHTML = markup;
  const box = document.body.firstElementChild as HTMLElement;
  const element = document.createElement('script');
  box.after(element);
  Object.defineProperty(document, 'currentScript', { value: element, configurable: true });
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the inline script under test
  new Function(script)();
  Object.defineProperty(document, 'currentScript', { value: null, configurable: true });
  return box;
}

const NOT_FOUND_BOX =
  '<div lang="en"><h1 data-boot="0">Nothing built here</h1><p data-boot="1">This page doesn’t exist.</p><a data-boot="2">Back</a></div>';

// Each script's title watch ends with its test (a page runs one).
const watches: MutationObserver[] = [];
beforeEach(() => {
  const Native = MutationObserver;
  vi.stubGlobal(
    'MutationObserver',
    class extends Native {
      constructor(callback: MutationCallback) {
        super(callback);
        watches.push(this);
      }
    }
  );
});

afterEach(() => {
  for (const watch of watches.splice(0)) watch.disconnect();
  vi.unstubAllGlobals();
  document.documentElement.lang = 'en';
  document.head.innerHTML = '';
  document.title = '';
  document.body.innerHTML = '';
});

describe('boot texts (#1159)', () => {
  it('covers every language but English, keyed by its <html lang> tag', () => {
    expect(Object.keys(BOOT_LINE).sort()).toEqual([...OTHER_TAGS].sort());
    expect(Object.keys(NOT_FOUND_TEXT).sort()).toEqual([...OTHER_TAGS].sort());
    for (const texts of Object.values(NOT_FOUND_TEXT)) {
      expect(texts).toHaveLength(NOT_FOUND_TITLE_AT + 1);
      for (const text of texts) expect(text.trim()).not.toBe('');
    }
  });

  it('says the loading line as the dictionaries do', () => {
    expect(enWalk.loadingTitle).toBe('Loading the lot…');
    for (const lang of LANGS) {
      if (lang === 'en') continue;
      expect(BOOT_LINE[LANG_TAGS[lang]]).toEqual([DICTIONARIES[lang].loading]);
    }
  });

  it('ends each 404 title with the dictionary’s tab title', () => {
    for (const lang of LANGS) {
      if (lang === 'en') continue;
      expect(NOT_FOUND_TEXT[LANG_TAGS[lang]]?.[NOT_FOUND_TITLE_AT]).toMatch(
        new RegExp(` · ${DICTIONARIES[lang].title}$`)
      );
    }
  });

  it('keeps French punctuation on a no-break space', () => {
    for (const text of [...(BOOT_LINE.fr ?? []), ...(NOT_FOUND_TEXT.fr ?? [])]) {
      expect(text).not.toMatch(/[  ][:;!?»]|«[  ]/);
    }
  });

  it('swaps the box’s texts, its lang and the tab title before the first paint', () => {
    document.documentElement.lang = 'tr';
    const box = runAfterBox(NOT_FOUND_BOX, bootTextScript(NOT_FOUND_TEXT, NOT_FOUND_TITLE_AT));
    expect(box.lang).toBe('tr');
    expect(box.querySelector('h1')?.textContent).toBe(NOT_FOUND_TEXT.tr?.[0]);
    expect(box.querySelector('a')?.textContent).toBe(NOT_FOUND_TEXT.tr?.[2]);
    expect(document.title).toBe(NOT_FOUND_TEXT.tr?.[3]);
  });

  it('reads the table from the page’s meta tag', () => {
    const meta = document.createElement('meta');
    meta.name = BOOT_TEXT_META;
    meta.content = JSON.stringify(NOT_FOUND_TEXT);
    document.head.append(meta);
    document.documentElement.lang = 'pt-BR';
    const script = bootTextMetaScript(NOT_FOUND_TITLE_AT);
    expect(script).not.toContain('Página');
    const box = runAfterBox(NOT_FOUND_BOX, script);
    expect(box.lang).toBe('pt-BR');
    expect(box.querySelector('p')?.textContent).toBe(NOT_FOUND_TEXT['pt-BR']?.[1]);
    expect(document.title).toBe('Página não encontrada · Construtor de casas Three.js');
  });

  it('keeps the tab title when React writes the page’s own back', async () => {
    document.head.innerHTML = '<title>Page not found · Three.js Sims-like House Builder</title>';
    document.documentElement.lang = 'hi';
    runAfterBox(NOT_FOUND_BOX, bootTextScript(NOT_FOUND_TEXT, NOT_FOUND_TITLE_AT));
    expect(document.title).toBe(NOT_FOUND_TEXT.hi?.[3]);
    (document.querySelector('title')?.firstChild as Text).data = 'Page not found · Three.js Sims-like House Builder';
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.title).toBe(NOT_FOUND_TEXT.hi?.[3]);
  });

  it('leaves an English page, or an unknown tag, as it is', () => {
    for (const tag of ['en', 'xx', 'constructor']) {
      document.documentElement.lang = tag;
      document.title = 'Page not found';
      const box = runAfterBox(NOT_FOUND_BOX, bootTextScript(NOT_FOUND_TEXT, NOT_FOUND_TITLE_AT));
      expect(box.lang).toBe('en');
      expect(box.querySelector('h1')?.textContent).toBe('Nothing built here');
      expect(document.title).toBe('Page not found');
    }
  });

  it('gives the client render the same line', () => {
    expect(bootLine()).toEqual({ lang: 'en', text: 'Loading the lot…' });
    document.documentElement.lang = 'zh-Hans';
    expect(bootLine()).toEqual({ lang: 'zh-Hans', text: '正在加载地块…' });
    document.documentElement.lang = 'constructor';
    expect(bootLine()).toEqual({ lang: 'en', text: 'Loading the lot…' });
  });
});
