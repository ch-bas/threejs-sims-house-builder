import { describe, expect, it } from 'vitest';
import { editor as enEditor } from './en/editor';
import { game as enGame } from './en/game';
import { notices as enNotices } from './en/notices';
import { plan as enPlan } from './en/plan';
import { refusals as enRefusals } from './en/refusals';
import { storage as enStorage } from './en/storage';
import { editor } from './zh/editor';
import { game } from './zh/game';
import { notices } from './zh/notices';
import { plan } from './zh/plan';
import { refusals } from './zh/refusals';
import { storage } from './zh/storage';

const PAIRS = {
  editor: [enEditor, editor],
  game: [enGame, game],
  notices: [enNotices, notices],
  plan: [enPlan, plan],
  refusals: [enRefusals, refusals],
  storage: [enStorage, storage],
} as const;

/** The `{name}` slots a string message uses. */
function slots(message: unknown): string[] {
  return typeof message === 'string' ? [...message.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort() : [];
}

describe('Chinese messages (#1049)', () => {
  it('has exactly the English keys in each namespace', () => {
    for (const [ns, [english, chinese]] of Object.entries(PAIRS)) {
      expect(Object.keys(chinese).sort(), ns).toEqual(Object.keys(english).sort());
    }
  });

  it('keeps the English {slots} in string messages and the same message form', () => {
    for (const [ns, [english, chinese]] of Object.entries(PAIRS)) {
      const en = english as Record<string, unknown>;
      const zh = chinese as Record<string, unknown>;
      for (const key of Object.keys(en)) {
        if (typeof en[key] !== 'string') continue;
        expect(typeof zh[key], `${ns}.${key}`).toBe('string');
        expect(slots(zh[key]), `${ns}.${key}`).toEqual(slots(en[key]));
      }
    }
  });

  it('renders the function messages without leftover slots or English', () => {
    const params = { count: 3, item: '沙发', floor: '一楼', side: 'east', inner: 1, distance: '0.5 m', degrees: 90, locked: 1, names: '门', how: 'swing', hung: 0, held: '一栋房屋', items: 2, walls: 1, zones: 1, room: 'bedroom', stars: 4, kept: 1, layouts: 1, image: 1 };
    for (const [ns, [, chinese]] of Object.entries(PAIRS)) {
      for (const [key, message] of Object.entries(chinese as Record<string, unknown>)) {
        if (typeof message !== 'function') continue;
        const text = (message as (p: typeof params) => string)(params);
        expect(text, `${ns}.${key}`).not.toMatch(/\{\w+\}|undefined|NaN/);
        expect(text, `${ns}.${key}`).not.toMatch(/\b(the|and|or|items?|walls?)\b/);
      }
    }
    expect(editor.placeFromWall).toBeTypeOf('function');
    expect((editor.stepMove as (p: object) => string)({ item: '沙发', floor: '一楼' })).toBe('移动“沙发”（一楼）');
  });

  it('uses full-width punctuation in sentences', () => {
    for (const [ns, [, chinese]] of Object.entries(PAIRS)) {
      for (const [key, message] of Object.entries(chinese as Record<string, unknown>)) {
        if (typeof message !== 'string') continue;
        // An ASCII comma, full stop, colon or semicolon after a Chinese character.
        expect(message, `${ns}.${key}`).not.toMatch(/[一-鿿][,.:;!?]/);
      }
    }
  });
});
