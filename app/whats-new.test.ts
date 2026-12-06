import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  MAX_ITEMS,
  MAX_LINE,
  bulletHints,
  changelogLanguage,
  pickBullets,
  pickIndices,
  shortLine,
  translatedWhatsNew,
  translatedWhatsNewFor,
  whatsNewFor,
  whatsNewFromFile,
} from '../scripts/whats-new.mjs';

// The build-time lines of the "What's new" card (#931).

const CHANGELOG = `# Changelog

## [Unreleased]

### Added
- Something not released yet

## [1.3.1] - 2026-01-03

### Fixed
- A fix only

## [1.3.0] - 2026-01-02

Intro paragraph.

### Added
- Measure on the plan: points snap to corners ([#921](https://example.org/921))
- In EXPLORE, \`E\` switches a TV on

### Changed
- A change, not an addition

## [1.2.0] - 2026-01-01

### Added — Living house
- Older
`;

describe('whatsNewFor', () => {
  it('takes the Added lines of the section for the version', () => {
    expect(whatsNewFor(CHANGELOG, '1.3.0')).toEqual({
      version: '1.3.0',
      items: ['Measure on the plan: points snap to corners', 'In EXPLORE, E switches a TV on'],
      hints: [['#921'], []],
    });
  });

  it('skips Unreleased and a release without Added lines, reads a heading with a suffix, never looks ahead', () => {
    expect(whatsNewFor(CHANGELOG, '1.3.1')?.version).toBe('1.3.0');
    expect(whatsNewFor(CHANGELOG, '1.2.5')).toEqual({ version: '1.2.0', items: ['Older'] });
    expect(whatsNewFor(CHANGELOG, '1.1.0')).toBeNull();
    expect(whatsNewFor(CHANGELOG, 'soon')).toBeNull();
    expect(whatsNewFor('', '1.0.0')).toBeNull();
  });

  it('a missing changelog means no card, not a failed build', () => {
    const missing = () => {
      throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
    };
    expect(whatsNewFromFile(missing, '1.3.0')).toBeNull();
    expect(whatsNewFromFile(() => CHANGELOG, '1.3.0')?.version).toBe('1.3.0');
  });

  it('reads the real changelog: lines from both halves of a two-milestone release, short, plain text', () => {
    const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
    const found = whatsNewFor(changelog, '1.38.0');
    expect(found?.items).toHaveLength(MAX_ITEMS);
    expect(found?.items.some((item) => item.startsWith('Measure on the 2D plan'))).toBe(true);
    expect(found?.items.some((item) => /walker|EXPLORE/i.test(item))).toBe(true);
    for (const item of found?.items ?? []) {
      expect(item.length).toBeLessThanOrEqual(MAX_LINE);
      expect(item).not.toMatch(/[[\]()`#*]/);
    }
  });
});

describe('pickBullets', () => {
  it('spreads five picks across a long section, in order, first and last included', () => {
    const bullets = Array.from({ length: 10 }, (_, i) => `b${i}`);
    expect(pickBullets(bullets)).toEqual(['b0', 'b1', 'b3', 'b6', 'b9']);
    expect(pickBullets(['a', 'b'])).toEqual(['a', 'b']);
  });

  it('keeps the first line, then the lines with a Show me marker, then spreads the rest (#1153)', () => {
    const marked = (i: number) => `b${i} <!-- show-me: language -->`;
    const one = Array.from({ length: 10 }, (_, i) => (i === 5 ? marked(i) : `b${i}`));
    expect(pickIndices(one)).toEqual([0, 1, 4, 5, 9]);
    // More marked than fit: after the first, the picks spread across the marked ones alone.
    const many = Array.from({ length: 9 }, (_, i) => (i === 4 ? `b${i}` : marked(i)));
    expect(pickIndices(many)).toEqual([0, 1, 3, 6, 8]);
  });

  const realChangelog = () => readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');

  it("keeps each release's new language on its card (#1153)", () => {
    const changelog = realChangelog();
    const lines = (version: string) => whatsNewFor(changelog, version)?.items ?? [];
    // 2.2.0: eight of nine lines are marked; the spread over them keeps the last, Hindi.
    expect(lines('2.2.0')).toContain('The app in Hindi: ten languages in all');
    expect(lines('2.2.0').some((item) => item.startsWith("What's new has a Show me link"))).toBe(true);
    expect(whatsNewFor(changelog, '2.2.0')?.hints?.[MAX_ITEMS - 1]).toEqual(['language']);
    // 2.1.0: its one marked line, the new languages, is picked first.
    expect(lines('2.1.0').some((item) => item.startsWith('The app in Indonesian, Spanish and Brazilian Portuguese'))).toBe(true);
    // 2.0.0 has no markers: the plain spread still reaches its seventh line.
    expect(lines('2.0.0').some((item) => item.startsWith('The app in English, German, Turkish'))).toBe(true);
    for (const version of ['2.0.0', '2.1.0', '2.2.0', '2.3.0']) expect(lines(version)).toHaveLength(MAX_ITEMS);
  });

  it('shows 2.3.0 from its lead, the materials estimate, then four of its nine Show me lines', () => {
    expect(whatsNewFor(realChangelog(), '2.3.0')?.items.map((item) => item.split(' ').slice(0, 3).join(' '))).toEqual([
      'A materials estimate',
      "Set the site's",
      'A wall bed,',
      'Record a walk',
      "Each room's mood",
    ]);
  });

  it('counts bullets under one bold lead as one area', () => {
    const bullets = ['**Walkers:** sit', '**Walkers:** dance', '**Photo mode:** presets', 'Plain one'];
    expect(pickBullets(bullets)).toEqual(['**Walkers:** sit', '**Photo mode:** presets', 'Plain one']);
  });
});

describe('shortLine', () => {
  it('drops links, asides, code and bold marks; keeps a short line whole', () => {
    expect(shortLine('**Photo mode** (View options): save a PNG; and more ([#626](u))')).toBe('Photo mode: save a PNG; and more');
  });

  it('cuts a long line at a word with an ellipsis, never at a clause', () => {
    const clauses = `${'a'.repeat(60)}, ${'b'.repeat(20)}, ${'c'.repeat(40)}`;
    expect(shortLine(clauses).endsWith('…')).toBe(true);
    const words = Array.from({ length: 30 }, () => 'word').join(' ');
    const cut = shortLine(words);
    expect(cut.endsWith('…')).toBe(true);
    expect(cut.length).toBeLessThanOrEqual(MAX_LINE);
  });
});

// The card in other languages (#1047): docs/changelog/<lang>.md.
const GERMAN = `# Neuerungen

## [1.3.0] - 2026-01-02

### Added
- Messen im Grundriss: Punkte rasten an Ecken ein ([#921](https://example.org/921))
- Beim Erkunden schaltet \`E\` einen Fernseher ein

## [1.2.0] - 2026-01-01

### Added
- Älter
- Zu viel
`;

describe('translatedWhatsNewFor', () => {
  it('shows the English picks in the translation, shortened the same way', () => {
    expect(translatedWhatsNewFor(CHANGELOG, GERMAN, '1.3.1')).toEqual({
      version: '1.3.0',
      items: ['Messen im Grundriss: Punkte rasten an Ecken ein', 'Beim Erkunden schaltet E einen Fernseher ein'],
      // Its own bullets' hints (#931), so they stay with their lines.
      hints: [['#921'], []],
    });
  });

  it('is null for a version not translated, or not bullet for bullet', () => {
    expect(translatedWhatsNewFor(CHANGELOG, GERMAN.replace('## [1.3.0]', '## [1.2.9]'), '1.3.0')).toBeNull();
    // 1.2.0 has one English bullet and two German ones: English it is.
    expect(translatedWhatsNewFor(CHANGELOG, GERMAN, '1.2.0')).toBeNull();
    expect(translatedWhatsNewFor(CHANGELOG, GERMAN, '1.1.0')).toBeNull();
  });

  it('picks by the English bold leads', () => {
    const bullets = ['**Walkers:** sit', '**Walkers:** dance', '**Photo mode:** presets', 'Plain one'];
    expect(pickIndices(bullets)).toEqual([0, 2, 3]);
  });

  it('names a language by its file, and a missing folder means English only', () => {
    expect(changelogLanguage('de.md')).toBe('de');
    expect(changelogLanguage('zh-Hans.md')).toBe('zh-Hans');
    expect(changelogLanguage('README.md')).toBeNull();
    expect(changelogLanguage('de.txt')).toBeNull();
    const missing = () => {
      throw new Error('ENOENT');
    };
    expect(translatedWhatsNew(() => CHANGELOG, missing, missing, '1.3.0')).toEqual({});
    const files: Record<string, string> = { 'de.md': GERMAN, 'en.md': GERMAN, 'notes.txt': GERMAN, 'tr.md': '' };
    expect(translatedWhatsNew(() => CHANGELOG, () => Object.keys(files), (name) => files[name] ?? '', '1.3.0')).toEqual({
      de: translatedWhatsNewFor(CHANGELOG, GERMAN, '1.3.0'),
    });
  });

  it('has every shipped translation bullet for bullet with the real changelog, for its versions', () => {
    const changelog = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
    const folder = new URL('../docs/changelog/', import.meta.url);
    const names = readdirSync(folder).filter((name) => changelogLanguage(name) !== null);
    expect(names).toEqual(expect.arrayContaining(['de.md', 'tr.md']));
    for (const name of names) {
      const text = readFileSync(new URL(name, folder), 'utf8');
      const versions = [...text.matchAll(/^## \[([^\]]+)\]/gm)].map((match) => match[1] ?? '');
      expect(versions.length, name).toBeGreaterThan(0);
      for (const version of versions) {
        const card = translatedWhatsNewFor(changelog, text, version);
        expect(card?.version, `${name} ${version}`).toBe(version);
        for (const item of card?.items ?? []) {
          expect(item.length).toBeLessThanOrEqual(MAX_LINE);
          expect(item).not.toMatch(/[[\]`#*]/);
        }
      }
    }
  });
});

describe('bulletHints (#931)', () => {
  it('reads a bullet’s show-me markers, then its issues, each once', () => {
    expect(bulletHints('Roofs ([#785](https://x/issues/785), [#1](https://x/issues/1)) and [#785](https://x/issues/785)')).toEqual(['#785', '#1']);
    expect(bulletHints('Nine languages <!-- show-me: language --> ([#7](u))')).toEqual(['language', '#7']);
    expect(bulletHints('Plain')).toEqual([]);
  });

  it('keeps the marker off the card’s line, and lines without hints have no hints field', () => {
    expect(shortLine('Nine languages <!-- show-me: language -->')).toBe('Nine languages');
    // An unclosed comment never reaches the card.
    expect(shortLine('Nine languages <!-- show-me: lang')).toBe('Nine languages');
    const log = '## [1.0.0]\n\n### Added\n- Plain\n- Marked <!-- show-me: roof -->\n';
    expect(whatsNewFor(log, '1.0.0')).toEqual({ version: '1.0.0', items: ['Plain', 'Marked'], hints: [[], ['roof']] });
    expect(whatsNewFor('## [1.0.0]\n\n### Added\n- Plain\n', '1.0.0')).toEqual({ version: '1.0.0', items: ['Plain'] });
  });
});
