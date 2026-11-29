import { describe, expect, it } from 'vitest';
import { wallPaint as en } from './en/wall-paint';
import { wallPaint as fr } from './fr/wall-paint';
import { wallPaint as ja } from './ja/wall-paint';
import { wallPaint as zh } from './zh/wall-paint';
import type { Namespace } from './core';

/** The wall paint panel's French, Chinese and Japanese (#1039), not yet registered. */
const LANGS: Readonly<Record<string, Namespace>> = { fr, zh, ja };

/** The `{name}` slots a string message uses. */
function slots(message: unknown): string[] {
  return typeof message === 'string' ? [...message.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort() : [];
}

describe('wall paint translations (#1039)', () => {
  it('has exactly the English keys in fr, zh and ja', () => {
    for (const [lang, messages] of Object.entries(LANGS)) {
      expect(Object.keys(messages).sort(), lang).toEqual(Object.keys(en).sort());
    }
  });

  it('keeps the same {slots} as English', () => {
    const english: Namespace = en;
    for (const [lang, messages] of Object.entries(LANGS)) {
      for (const key of Object.keys(english)) {
        expect(typeof messages[key], `${lang}.${key}`).toBe('string');
        expect(slots(messages[key]), `${lang}.${key}`).toEqual(slots(english[key]));
      }
    }
  });

  it('sets a narrow no-break space before high punctuation in French', () => {
    for (const [key, message] of Object.entries(fr)) {
      expect(message, key).not.toMatch(/ [:;!?»]|« /);
    }
  });
});
