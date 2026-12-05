import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { iconForCategory } from '../plotcraft/icon';
import { CATEGORIES } from './constants';

// #438: the drawer panels draw the HUD's line icons, not emoji.
const PANELS = join(__dirname, '..', 'panels');
const EN = join(__dirname, 'i18n', 'en');
/** Emoji-presentation pictographs (the colour glyphs the panels used to show). */
const PICTOGRAPH = /[\u{1F300}-\u{1FAFF}]|️/u;

describe('drawer icons (#438)', () => {
  it('gives every catalogue category its own glyph', () => {
    const icons = CATEGORIES.map((category) => iconForCategory(category.key));
    expect(icons).not.toContain('box');
    expect(new Set(icons).size).toBe(icons.length);
  });

  it('falls back to the box for an unknown or inherited key', () => {
    expect(iconForCategory('nope')).toBe('box');
    expect(iconForCategory('constructor')).toBe('box');
  });

  it('keeps colour emoji out of the drawer panels (the achievement art aside)', () => {
    const offenders = readdirSync(PANELS)
      .filter((name) => name.endsWith('.tsx') && !name.includes('.test.'))
      .flatMap((name) =>
        readFileSync(join(PANELS, name), 'utf8')
          .split('\n')
          .map((line, index) => ({ line, at: `${name}:${index + 1}` }))
          // Comments may name a glyph; code may not draw one.
          .filter(({ line }) => PICTOGRAPH.test(line) && !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line)),
      )
      .map(({ at }) => at);
    // Template names keep theirs in data (templateName strips it); the select shows the name only.
    expect(offenders.filter((at) => !at.startsWith('templates-panel.tsx:'))).toEqual([]);
  });

  it('starts no English label with an emoji glyph', () => {
    const offenders = readdirSync(EN)
      .filter((name) => name.endsWith('.ts'))
      .flatMap((name) =>
        readFileSync(join(EN, name), 'utf8')
          .split('\n')
          .filter((line) => /^\s+\w+: ['`]/.test(line) && PICTOGRAPH.test(line.replace(/^\s+\w+: ['`]/, '').slice(0, 3)))
          .map((line) => `${name}: ${line.trim()}`),
      );
    expect(offenders).toEqual([]);
  });
});
