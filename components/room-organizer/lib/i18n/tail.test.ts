import { describe, expect, it } from 'vitest';
import { fill, type Message, type MessageParams } from './core';
import { tail as en } from './en/tail';
import { tail as fr } from './fr/tail';
import { tail as ja } from './ja/tail';
import { tail as zh } from './zh/tail';

// French, Chinese and Japanese aren't registered on this branch yet, so the
// catalogue test doesn't see them: hold their `tail` files to English here.
const LANGUAGES = { fr, zh, ja } as const;

const render = (message: Message, params: MessageParams): string =>
  typeof message === 'function' ? message(params) : fill(message, params);

/** Every slot name English uses (a function message shows its unfilled ones when called bare). */
const NAMES = [
  ...new Set(
    Object.values(en)
      .flatMap((message) => [...render(message, {}).matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))
      .concat('count')
  ),
];

/** Which slots a message fills: each value is a marker (the count a number the plural can read). */
function slots(message: Message): string[] {
  const params: Record<string, string | number> = {};
  for (const name of NAMES) params[name] = name === 'count' ? 7531 : `⟦${name}⟧`;
  const text = render(message, params);
  return NAMES.filter((name) => text.includes(name === 'count' ? '7531' : `⟦${name}⟧`)).sort();
}

describe('tail namespace in fr, zh and ja (#1039)', () => {
  it('has exactly the English keys', () => {
    for (const [lang, messages] of Object.entries(LANGUAGES)) {
      expect(Object.keys(messages).sort(), lang).toEqual(Object.keys(en).sort());
    }
  });

  it('fills the same {slots} as English', () => {
    for (const [lang, messages] of Object.entries(LANGUAGES)) {
      for (const key of Object.keys(en) as (keyof typeof en)[]) {
        expect(slots(messages[key]), `${lang}.tail.${key}`).toEqual(slots(en[key]));
      }
    }
  });

  it('uses no slot English doesn’t give', () => {
    const params = Object.fromEntries(NAMES.map((name) => [name, 1]));
    for (const [lang, messages] of Object.entries(LANGUAGES)) {
      for (const [key, message] of Object.entries(messages)) {
        expect(render(message, params), `${lang}.tail.${key}`).not.toMatch(/\{\w+\}/);
      }
    }
  });
});
