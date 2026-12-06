import { describe, expect, it } from 'vitest';
import { editor as enEditor } from './en/editor';
import { game as enGame } from './en/game';
import { notices as enNotices } from './en/notices';
import { plan as enPlan } from './en/plan';
import { refusals as enRefusals } from './en/refusals';
import { storage as enStorage } from './en/storage';
import { editor } from './fr/editor';
import { game } from './fr/game';
import { notices } from './fr/notices';
import { plan } from './fr/plan';
import { refusals } from './fr/refusals';
import { storage } from './fr/storage';
import type { Namespace } from './core';

/** The French message namespaces (#1048) beside their English originals. */
const PAIRS: Readonly<Record<string, readonly [Namespace, Namespace]>> = {
  refusals: [enRefusals, refusals],
  notices: [enNotices, notices],
  storage: [enStorage, storage],
  editor: [enEditor, editor],
  game: [enGame, game],
  plan: [enPlan, plan],
};

/** The `{name}` slots a string message uses. */
function slots(message: unknown): string[] {
  return typeof message === 'string' ? [...message.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort() : [];
}

/** Parameters every function message in these namespaces may read. */
const SAMPLE = {
  count: 3,
  items: 2,
  walls: 1,
  zones: 0,
  locked: 1,
  degrees: 90,
  stars: 4,
  room: 'kitchen',
  item: 'Canapé',
  floor: 'Étage 1',
  side: 'east',
  inner: 1,
  distance: '1,2 m',
  names: 'Canapé et Lampe',
  how: 'swing',
  hung: 1,
  held: 'une maison',
  kept: 1,
  layouts: 1,
  image: 1,
};

describe('French messages (#1048)', () => {
  it('has exactly the English keys in each namespace', () => {
    for (const [ns, [english, french]] of Object.entries(PAIRS)) {
      expect(Object.keys(french).sort(), ns).toEqual(Object.keys(english).sort());
    }
  });

  it('keeps the same {parameters} as English in string messages', () => {
    for (const [ns, [english, french]] of Object.entries(PAIRS)) {
      for (const key of Object.keys(english)) {
        if (typeof english[key] !== 'string' || typeof french[key] !== 'string') continue;
        expect(slots(french[key]), `${ns}.${key}`).toEqual(slots(english[key]));
      }
    }
  });

  it('builds every function message without a leftover slot or undefined', () => {
    for (const [ns, [, french]] of Object.entries(PAIRS)) {
      for (const [key, message] of Object.entries(french)) {
        if (typeof message !== 'function') continue;
        for (const params of [SAMPLE, { ...SAMPLE, count: 1, locked: 0, inner: 0, hung: 0 }]) {
          const text = message(params);
          expect(text, `${ns}.${key}`).not.toMatch(/undefined|NaN|\{\w+\}/);
          expect(text.length, `${ns}.${key}`).toBeGreaterThan(0);
        }
      }
    }
  });

  // A no-break space (U+00A0), not the narrow one: the display font draws
  // U+202F at almost nothing (#1152).
  it('sets a no-break space before high punctuation and inside guillemets', () => {
    for (const [ns, [, french]] of Object.entries(PAIRS)) {
      for (const [key, message] of Object.entries(french)) {
        if (typeof message !== 'string') continue;
        expect(message, `${ns}.${key}`).not.toMatch(/[ \u202f][:;!?»]|«[ \u202f]/);
        expect(message, `${ns}.${key}`).not.toMatch(/«(?!\u00a0)|(?<!\u00a0)»/);
        expect(message, `${ns}.${key}`).not.toContain('\u202f');
      }
    }
  });
});
