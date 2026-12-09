import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { LANG_NAMES, LANG_TAGS, LANGS } from './i18n/core';
import DE from './i18n/de';
import ES from './i18n/es';
import FR from './i18n/fr';
import HI from './i18n/hi';
import ID from './i18n/id';
import JA from './i18n/ja';
import PT from './i18n/pt';
import TR from './i18n/tr';
import ZH from './i18n/zh';
import type { Lang } from './i18n/core';

// The README in every language the app speaks (#1166). The translations are
// short and follow one outline, so a test can keep them in step with each
// other and with the app: the same switcher, sections, pictures, commands and
// links everywhere, and the app's own words for its title and settings.

const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const SITE = 'https://ch-bas.github.io/threejs-sims-house-builder/';
const WIKI = 'https://github.com/ch-bas/threejs-sims-house-builder/wiki';
const SECTIONS = ['title', 'note', 'intro', 'features', 'run', 'docs', 'privacy', 'license'] as const;
const CODE = ['npm install\nnpm run dev', 'npm run build\nnpm start'];
const FEATURES = 8;

type Dictionary = typeof DE;
const DICTIONARIES: Readonly<Record<Exclude<Lang, 'en'>, Dictionary>> = { de: DE, tr: TR, fr: FR, zh: ZH, ja: JA, id: ID, es: ES, pt: PT, hi: HI };

function fileOf(lang: Lang): string {
  return lang === 'en' ? 'README.md' : `README.${LANG_TAGS[lang]}.md`;
}

/** The centred language line: this language in bold, the others linked. */
function switcher(current: Lang): string {
  const parts = LANGS.map((lang) => (lang === current ? `<b>${LANG_NAMES[lang]}</b>` : `<a href="${fileOf(lang)}">${LANG_NAMES[lang]}</a>`));
  return `<p align="center">${parts.join(' · ')}</p>`;
}

function read(file: string): string {
  return readFileSync(join(REPO, file), 'utf8');
}

const english = read('README.md');
const badges = english.split('\n').filter((line) => line.startsWith('[![')).join('\n');
const images = [...english.matchAll(/!\[[^\]]*\]\((docs\/images\/[^)]+)\)/g)].map((match) => match[1]);

/** Each `<!-- readme:x -->` section's text, in file order. */
function sections(text: string): { name: string; body: string }[] {
  const parts = text.split(/^<!-- readme:([a-z]+) -->$/m);
  const found: { name: string; body: string }[] = [];
  for (let i = 1; i < parts.length; i += 2) found.push({ name: parts[i]!, body: parts[i + 1]!.trim() });
  return found;
}

function codeBlocks(text: string): string[] {
  return [...text.matchAll(/```bash\n([\s\S]*?)\n```/g)].map((match) => match[1]!);
}

/** Relative link and image targets, without their #anchor. */
function localTargets(text: string): string[] {
  const markdown = [...text.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1]!);
  const html = [...text.matchAll(/href="([^"]+)"/g)].map((match) => match[1]!);
  return [...markdown, ...html].filter((target) => !/^[a-z]+:/i.test(target)).map((target) => target.split('#')[0]!);
}

describe('README languages', () => {
  it('opens the English README with the language line', () => {
    expect(english.split('\n')[0]).toBe(switcher('en'));
  });

  it('has a README for each language the app speaks, and no other', () => {
    const translated = readdirSync(REPO).filter((name) => /^README\..+\.md$/.test(name));
    expect(translated.sort()).toEqual(LANGS.filter((lang) => lang !== 'en').map(fileOf).sort());
  });

  describe.each(LANGS.filter((lang): lang is Exclude<Lang, 'en'> => lang !== 'en'))('%s', (lang) => {
    const file = fileOf(lang);
    const text = existsSync(join(REPO, file)) ? read(file) : '';
    const parts = sections(text);
    const part = (name: (typeof SECTIONS)[number]) => parts.find((section) => section.name === name)?.body ?? '';
    const dictionary = DICTIONARIES[lang];

    it('opens with the language line, its own language in bold', () => {
      expect(text.split('\n')[0]).toBe(switcher(lang));
    });

    it('follows the outline: every section, in order, each under its heading', () => {
      expect(parts.map((section) => section.name)).toEqual([...SECTIONS]);
      for (const name of ['features', 'run', 'docs', 'privacy', 'license'] as const) {
        expect(part(name), name).toMatch(/^## \S/);
      }
    });

    it("carries the app's own title and the English badges", () => {
      expect(part('title')).toMatch(new RegExp(`^# ${String(dictionary.common.documentTitle).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\n\n`));
      expect(part('title')).toContain(badges);
    });

    it('says the English README prevails, linking it', () => {
      expect(part('note')).toMatch(/^> .*\]\(README\.md\)/);
      expect(part('note').split('\n')).toHaveLength(1);
    });

    it('shows the same pictures and opens the app', () => {
      const shown = [...part('intro').matchAll(/!\[([^\]]+)\]\((docs\/images\/[^)]+)\)/g)];
      expect(shown.map((match) => match[2])).toEqual(images);
      expect(part('intro')).toContain(`](${SITE})**`);
    });

    it('lists the same number of features', () => {
      expect(part('features').split('\n').filter((line) => line.startsWith('- **'))).toHaveLength(FEATURES);
    });

    it('runs the same commands', () => {
      expect(codeBlocks(part('run'))).toEqual(CODE);
    });

    it('links the docs, the privacy counter and the licences', () => {
      for (const target of [`](${WIKI})`, '](CHANGELOG.md)', '](docs/architecture.md)', '](CONTRIBUTING.md)']) expect(part('docs')).toContain(target);
      expect(part('privacy')).toContain('](https://www.goatcounter.com/)');
      expect(part('license')).toContain('](LICENSE)');
      expect(part('license')).toContain(`](${SITE}third-party-licenses.txt)`);
    });

    it("names the privacy switch as the app does", () => {
      expect(part('privacy')).toContain(`**${String(dictionary.panelsBHouse.usageCount)}**`);
      expect(part('privacy')).toContain(`**${String(dictionary.panelsBHouse.storageTitle)}**`);
    });

    it('links only files that exist', () => {
      const missing = localTargets(text).filter((target) => !existsSync(join(REPO, target)));
      expect(missing).toEqual([]);
    });

    it('names no game and keeps the house rules for text', () => {
      expect(text.replace(/https?:\/\/[^\s)"]+/g, '')).not.toMatch(/\bsims\b/i);
      if (lang === 'fr') expect(text).not.toContain('\u202f');
    });
  });
});
