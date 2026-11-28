import { describe, expect, it } from 'vitest';
import { WALK_MAX_FRAME_SECONDS, ignoresKey, interacts, isComposingKey, isTypingTarget, readStick, releasesHeldKeys, startsWalking, walkFrameSeconds } from './walk-input';

const key = (code: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) => ({
  code,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
});

describe('walkFrameSeconds (#421)', () => {
  it('integrates whole frames down to 10 fps, so 1 s of walking covers the full distance', () => {
    for (const fps of [60, 30, 15, 10]) {
      let seconds = 0;
      for (let frame = 0; frame < fps; frame += 1) seconds += walkFrameSeconds(1000 / fps);
      expect(seconds).toBeCloseTo(1);
    }
  });

  it('caps a long gap (a backgrounded tab) instead of teleporting', () => {
    expect(walkFrameSeconds(5000)).toBe(WALK_MAX_FRAME_SECONDS);
  });

  it('never runs backwards on a clock hiccup', () => {
    expect(walkFrameSeconds(-16)).toBe(0);
  });
});

describe('startsWalking (#421)', () => {
  it('takes WASD, the arrows and Shift', () => {
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ShiftLeft', 'ShiftRight']) {
      expect(startsWalking(key(code))).toBe(true);
    }
    expect(startsWalking(key('KeyE'))).toBe(false);
  });

  it('ignores Ctrl, Cmd and Alt chords: Ctrl+D duplicates, it does not side-step', () => {
    expect(startsWalking(key('KeyD', { ctrlKey: true }))).toBe(false);
    expect(startsWalking(key('KeyS', { metaKey: true }))).toBe(false);
    expect(startsWalking(key('KeyW', { altKey: true }))).toBe(false);
    expect(startsWalking(key('ShiftLeft', { ctrlKey: true }))).toBe(false);
  });
});

describe('releasesHeldKeys (#421)', () => {
  it('drops held keys on either Cmd edge', () => {
    expect(releasesHeldKeys({ key: 'Meta' })).toBe(true);
    expect(releasesHeldKeys({ key: 'Control' })).toBe(false);
    expect(releasesHeldKeys({ key: 'w' })).toBe(false);
  });

  it('hold W, tap Cmd+Z, let W go under Cmd, release Cmd: W is no longer held', () => {
    // The walkthrough hook's keydown / keyup rules, replayed on the events
    // macOS delivers: no keyup for W, which was released while Cmd was down.
    const pressed = new Set<string>();
    const down = (code: string, key: string, metaKey = false) => {
      const event = { code, key, metaKey, ctrlKey: false, altKey: false };
      if (releasesHeldKeys(event)) pressed.clear();
      else if (startsWalking(event)) pressed.add(code);
    };
    const up = (code: string, key: string) => {
      if (releasesHeldKeys({ key })) pressed.clear();
      else pressed.delete(code);
    };
    down('KeyW', 'w');
    down('MetaLeft', 'Meta', true);
    down('KeyZ', 'z', true);
    up('KeyZ', 'z');
    up('MetaLeft', 'Meta');
    expect(pressed.has('KeyW')).toBe(false);
  });
});

describe('interacts (#463b)', () => {
  it('E sits down or stands up', () => {
    expect(interacts({ ...key('KeyE'), repeat: false })).toBe(true);
  });

  it('ignores the auto-repeat of a held E, chords and other keys', () => {
    expect(interacts({ ...key('KeyE'), repeat: true })).toBe(false);
    expect(interacts({ ...key('KeyE', { ctrlKey: true }), repeat: false })).toBe(false);
    expect(interacts({ ...key('KeyE', { metaKey: true }), repeat: false })).toBe(false);
    expect(interacts({ ...key('KeyW'), repeat: false })).toBe(false);
  });
});

describe('isTypingTarget (#558)', () => {
  const element = (tagName: string, isContentEditable = false) => ({ tagName, isContentEditable }) as unknown as EventTarget;

  it('is true for fields that take typing', () => {
    for (const tag of ['INPUT', 'TEXTAREA', 'SELECT']) expect(isTypingTarget(element(tag))).toBe(true);
    expect(isTypingTarget(element('DIV', true))).toBe(true);
  });

  it('is false for the canvas, buttons, the window and nothing', () => {
    expect(isTypingTarget(element('CANVAS'))).toBe(false);
    expect(isTypingTarget(element('BUTTON'))).toBe(false);
    expect(isTypingTarget({} as EventTarget)).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe('readStick (#688)', () => {
  const reach = 100;
  it('rests inside the dead zone', () => {
    expect(readStick(2, -2, reach)).toEqual({ x: 0, y: 0, knobX: 2, knobY: -2, sprint: false });
  });

  it('walks in proportion to the push, reaching full speed at 0.8 of the throw', () => {
    expect(readStick(0, -40, reach).y).toBeCloseTo(0.5);
    expect(readStick(0, -80, reach).y).toBeCloseTo(1);
    expect(readStick(0, -79, reach).y).toBeCloseTo(79 / 80);
    const between = readStick(60, -60, reach);
    expect(Math.hypot(between.x, between.y)).toBeCloseTo(1);
    expect(readStick(0, -90, reach)).toMatchObject({ y: 1, sprint: false });
  });

  it('switches the sprint on only at the rim', () => {
    expect(readStick(96, 0, reach).sprint).toBe(false);
    expect(readStick(97, 0, reach).sprint).toBe(true);
    const past = readStick(0, 300, reach);
    expect(past).toMatchObject({ sprint: true, knobX: 0, knobY: reach });
    expect(past.y).toBeCloseTo(-1);
  });

  it('holds the sprint until the thumb eases back under 0.88', () => {
    expect(readStick(90, 0, reach, true).sprint).toBe(true);
    expect(readStick(88, 0, reach, true).sprint).toBe(true);
    expect(readStick(87, 0, reach, true).sprint).toBe(false);
    expect(readStick(90, 0, reach, false).sprint).toBe(false);
  });
});

describe('ignoresKey: input method composition (#1049)', () => {
  const canvas = { tagName: 'CANVAS', isContentEditable: false } as unknown as EventTarget;
  const input = { tagName: 'INPUT', isContentEditable: false } as unknown as EventTarget;

  it('ignores a key that composes pinyin or kana, wherever focus is', () => {
    expect(isComposingKey({ isComposing: true, keyCode: 13 })).toBe(true);
    // Safari and Android keyboards send only the composition keyCode.
    expect(isComposingKey({ isComposing: false, keyCode: 229 })).toBe(true);
    expect(ignoresKey({ target: canvas, isComposing: true, keyCode: 32 })).toBe(true);
    expect(ignoresKey({ target: canvas, isComposing: false, keyCode: 229 })).toBe(true);
  });

  it('lets a plain key on the scene through and still ignores a field', () => {
    expect(isComposingKey({ isComposing: false, keyCode: 82 })).toBe(false);
    expect(isComposingKey({})).toBe(false);
    expect(ignoresKey({ target: canvas, isComposing: false, keyCode: 82 })).toBe(false);
    expect(ignoresKey({ target: input, isComposing: false, keyCode: 82 })).toBe(true);
    expect(ignoresKey({ target: null })).toBe(false);
  });

  it('reads a React key event through its native event (#1050)', () => {
    expect(isComposingKey({ keyCode: 13, nativeEvent: { isComposing: true } })).toBe(true);
    expect(isComposingKey({ isComposing: false, keyCode: 13 })).toBe(false);
  });
});
