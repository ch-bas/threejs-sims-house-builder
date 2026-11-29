import { describe, expect, it } from 'vitest';
import { editor as enEditor } from './en/editor';
import { game as enGame } from './en/game';
import { notices as enNotices } from './en/notices';
import { plan as enPlan } from './en/plan';
import { refusals as enRefusals } from './en/refusals';
import { storage as enStorage } from './en/storage';
import { editor } from './ja/editor';
import { game } from './ja/game';
import { notices } from './ja/notices';
import { plan } from './ja/plan';
import { refusals } from './ja/refusals';
import { storage } from './ja/storage';

const PAIRS: Readonly<Record<string, readonly [Record<string, unknown>, Record<string, unknown>]>> = {
  editor: [enEditor, editor],
  game: [enGame, game],
  notices: [enNotices, notices],
  plan: [enPlan, plan],
  refusals: [enRefusals, refusals],
  storage: [enStorage, storage],
};

/** The `{name}` slots a string message uses. */
function slots(message: string): string[] {
  return [...message.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();
}

describe('Japanese message namespaces (#1050)', () => {
  it('carry exactly the English keys', () => {
    for (const [ns, [english, japanese]] of Object.entries(PAIRS)) {
      expect(Object.keys(japanese).sort(), ns).toEqual(Object.keys(english).sort());
    }
  });

  it('keep the English {slots} and message form', () => {
    for (const [ns, [english, japanese]] of Object.entries(PAIRS)) {
      for (const [key, message] of Object.entries(english)) {
        const other = japanese[key];
        if (typeof message !== 'string') {
          expect(typeof other, `${ns}.${key}`).toBe('function');
          continue;
        }
        expect(typeof other, `${ns}.${key}`).toBe('string');
        expect(slots(other as string), `${ns}.${key}`).toEqual(slots(message));
      }
    }
  });

  it('renders the function messages without leftover slots or English', () => {
    const params = { count: 3, item: 'ソファ', floor: '1 階', side: 'east', inner: 1, distance: '0.5 m', degrees: 90, locked: 1, names: 'ソファ', how: 'slide', hung: 1, held: '家 1 軒', kept: 1, layouts: 1, image: 1, items: 2, walls: 1, zones: 1, room: 'bedroom', stars: 3 };
    for (const [ns, [, japanese]] of Object.entries(PAIRS)) {
      for (const [key, message] of Object.entries(japanese)) {
        if (typeof message !== 'function') continue;
        const text = (message as (p: typeof params) => string)(params);
        expect(text, `${ns}.${key}`).not.toMatch(/\{\w+\}|\b(the|items?|wall|was|were)\b/);
      }
    }
    expect((editor.placeFromWall as (p: typeof params) => string)(params)).toBe('内側の東の壁から 0.5 m');
    expect((game.goalRoom as (p: typeof params) => string)(params)).toBe('★3 以上の寝室を 3 つ');
  });
});
