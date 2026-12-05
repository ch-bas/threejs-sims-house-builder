import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { iconForCategory, iconForItem } from '../plotcraft/icon';
import { CATEGORIES } from './constants';

// #438: the drawer panels draw the HUD's line icons, not emoji.
const PANELS = join(__dirname, '..', 'panels');
const I18N = join(__dirname, 'i18n');
const LANGS = ['en', 'de', 'tr', 'fr', 'zh', 'ja', 'id', 'es', 'pt', 'hi'] as const;
const PICTOGRAPH = /\p{Extended_Pictographic}/u;

/** The lines of TEMPLATE_LABELS: template names keep their emoji in data (`templateName` strips it). */
function templateLabelLines(source: string): Set<number> {
  const lines = source.split('\n');
  const start = lines.findIndex((line) => line.startsWith('export const TEMPLATE_LABELS'));
  const end = lines.findIndex((line, index) => index > start && line.startsWith('};'));
  return new Set(Array.from({ length: end - start + 1 }, (_, offset) => start + offset));
}

describe('drawer icons (#438)', () => {
  it('gives every catalogue category its own glyph', () => {
    const icons = CATEGORIES.map((category) => iconForCategory(category.key));
    expect(icons).not.toContain('box');
    expect(new Set(icons).size).toBe(icons.length);
  });

  it('falls back to the box for an unknown or inherited key', () => {
    expect(iconForCategory('nope')).toBe('box');
    expect(iconForCategory('constructor')).toBe('box');
    expect(iconForItem('nope', 'constructor')).toBe('box');
  });

  it('falls back on the same category glyph the rail shows', () => {
    for (const category of CATEGORIES) expect(iconForItem('no-such-type', category.key)).toBe(iconForCategory(category.key));
  });

  it('keeps pictographs out of the drawer panels, the template names aside', () => {
    const offenders = readdirSync(PANELS)
      .filter((name) => name.endsWith('.tsx') && !name.includes('.test.'))
      .flatMap((name) => {
        const source = readFileSync(join(PANELS, name), 'utf8');
        const exempt = name === 'templates-panel.tsx' ? templateLabelLines(source) : new Set<number>();
        return source
          .split('\n')
          .map((line, index) => ({ line, index }))
          // Comments may name a glyph; code may not draw one.
          .filter(({ line, index }) => !exempt.has(index) && PICTOGRAPH.test(line) && !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line))
          .map(({ index }) => `${name}:${index + 1}`);
      });
    expect(offenders).toEqual([]);
  });

  it('starts no label with a pictograph, in any language', () => {
    const offenders = LANGS.flatMap((lang) =>
      readdirSync(join(I18N, lang))
        .filter((name) => name.endsWith('.ts'))
        .flatMap((name) =>
          readFileSync(join(I18N, lang, name), 'utf8')
            .split('\n')
            .filter((line) => {
              const value = /^\s+\w+: ['`"](.)/u.exec(line);
              return value?.[1] !== undefined && PICTOGRAPH.test(value[1]);
            })
            .map((line) => `${lang}/${name}: ${line.trim()}`),
        ),
    );
    expect(offenders).toEqual([]);
  });
});
