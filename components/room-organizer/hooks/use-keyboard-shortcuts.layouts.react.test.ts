// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeItem } from '../lib/__testfixtures__/fixtures';
import { useKeyboardShortcuts, type KeyboardShortcutHandlers } from './use-keyboard-shortcuts';

// The editor's shortcuts on German QWERTZ and Turkish Q keyboards (#1043):
// letters by `event.key`, the clock's keys also by place.

function setup(walkthroughActive = false) {
  const handlers = new Proxy({} as Record<string, ReturnType<typeof vi.fn>>, {
    get: (target, name: string) => (target[name] ??= vi.fn(() => true)),
  });
  renderHook(() =>
    useKeyboardShortcuts({
      selectedItem: makeItem({ id: 'chair', position: { x: 0, z: 0 }, locked: false }),
      selectedWall: null,
      hasSignalItems: true,
      walkthroughActive,
      exploring: false,
      isDragActive: () => false,
      handlers: handlers as unknown as KeyboardShortcutHandlers,
    })
  );
  return handlers;
}

function press(key: string, code: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, code, cancelable: true, bubbles: true, ...init });
  window.dispatchEvent(event);
  return event;
}

afterEach(() => cleanup());

describe('on a German QWERTZ keyboard', () => {
  it('undoes with the key marked Z, which sits where a US Y is', () => {
    const handlers = setup();
    press('z', 'KeyY', { ctrlKey: true });
    press('y', 'KeyZ', { ctrlKey: true });
    expect(handlers.undo).toHaveBeenCalledTimes(1);
    expect(handlers.redo).toHaveBeenCalledTimes(1);
  });

  it('opens the shortcuts with ?, Shift+ß', () => {
    const handlers = setup();
    expect(press('?', 'Minus', { shiftKey: true }).defaultPrevented).toBe(true);
    expect(handlers.toggleShortcuts).toHaveBeenCalledTimes(1);
  });

  it('moves the clock with Ü and +, with AltGr+8 and ⌥5, also while walking', () => {
    const handlers = setup(true);
    press('ü', 'BracketLeft');
    press('+', 'BracketRight');
    press('[', 'Digit8', { ctrlKey: true, altKey: true, modifierAltGraph: true } as KeyboardEventInit);
    press('[', 'Digit5', { altKey: true });
    // Ctrl+Ü is the browser's, not the clock's.
    press('ü', 'BracketLeft', { ctrlKey: true });
    expect(handlers.advanceTime!.mock.calls).toEqual([[-1], [1], [-1], [-1]]);
  });
});

describe('on a Turkish Q keyboard', () => {
  it('matches the letter shortcuts by letter and the clock by place', () => {
    const handlers = setup();
    press('g', 'KeyG');
    press('w', 'KeyW');
    press('ğ', 'BracketLeft');
    press('ü', 'BracketRight');
    // ı sits on the US I key; nothing is bound to it.
    press('ı', 'KeyI');
    press('?', 'Minus', { shiftKey: true });
    expect(handlers.toggleSnap).toHaveBeenCalledTimes(1);
    expect(handlers.toggleSignals).toHaveBeenCalledTimes(1);
    expect(handlers.advanceTime!.mock.calls).toEqual([[-1], [1]]);
    expect(handlers.toggleShortcuts).toHaveBeenCalledTimes(1);
  });
});

// French AZERTY (#1048): Z and W, A and Q swap places; the digits take Shift.
describe('on a French AZERTY keyboard', () => {
  it('undoes and redoes with the keys marked Z and Y, wherever they sit', () => {
    const handlers = setup();
    press('z', 'KeyW', { ctrlKey: true });
    press('y', 'KeyY', { ctrlKey: true });
    press('Z', 'KeyW', { ctrlKey: true, shiftKey: true });
    expect(handlers.undo).toHaveBeenCalledTimes(1);
    expect(handlers.redo).toHaveBeenCalledTimes(2);
  });

  it('matches the letters by letter: W at Z’s place, Q never rotates', () => {
    const handlers = setup();
    press('w', 'KeyZ');
    press('g', 'KeyG');
    press('r', 'KeyR');
    press('a', 'KeyQ');
    expect(handlers.toggleSignals).toHaveBeenCalledTimes(1);
    expect(handlers.toggleSnap).toHaveBeenCalledTimes(1);
    expect(handlers.rotateItem).toHaveBeenCalledTimes(1);
  });

  it('opens the shortcuts with ?, Shift+,', () => {
    const handlers = setup();
    expect(press('?', 'KeyM', { shiftKey: true }).defaultPrevented).toBe(true);
    expect(handlers.toggleShortcuts).toHaveBeenCalledTimes(1);
  });

  it('toggles the 2D plan with the key marked 2, bare (é) or with Shift', () => {
    const handlers = setup();
    press('é', 'Digit2');
    press('2', 'Digit2', { shiftKey: true });
    // Ctrl+é is not the plan's.
    press('é', 'Digit2', { ctrlKey: true });
    expect(handlers.toggle2D).toHaveBeenCalledTimes(2);
  });

  it('moves the clock with ^ (a dead key) and $, right of P', () => {
    const handlers = setup(true);
    press('Dead', 'BracketLeft');
    press('$', 'BracketRight');
    expect(handlers.advanceTime!.mock.calls).toEqual([[-1], [1]]);
  });
});

describe('with a Chinese or Japanese input method (#1049)', () => {
  it('leaves every key of a composition alone, then answers the next plain key', () => {
    const handlers = setup();
    // Typing "gw" in pinyin, then Enter and Space to pick a candidate.
    press('g', 'KeyG', { isComposing: true });
    press('w', 'KeyW', { isComposing: true });
    press('Enter', 'Enter', { isComposing: true });
    // Safari and Android keyboards flag a composition's key only by keyCode 229.
    press('g', 'KeyG', { keyCode: 229 } as KeyboardEventInit);
    expect(handlers.toggleSnap).not.toHaveBeenCalled();
    expect(handlers.toggleSignals).not.toHaveBeenCalled();
    press('g', 'KeyG');
    expect(handlers.toggleSnap).toHaveBeenCalledTimes(1);
  });
});

// Layouts that write another script (#1161): the letters by their place.
describe('on a Mac with Option held', () => {
  it('⌘⌥Z (Ω) is not undo, and ⌥R (®) does not rotate', () => {
    const handlers = setup();
    press('Ω', 'KeyZ', { metaKey: true, altKey: true });
    press('®', 'KeyR', { altKey: true });
    expect(handlers.undo).not.toHaveBeenCalled();
    expect(handlers.rotateItem).not.toHaveBeenCalled();
  });
});

describe('on a Hindi InScript keyboard', () => {
  it('rotates, locks, focuses and undoes with the keys where R, U, F and Z are', () => {
    const handlers = setup();
    press('ी', 'KeyR');
    press('ह', 'KeyU');
    press('ि', 'KeyF');
    press('ॆ', 'KeyZ', { ctrlKey: true });
    press('ब', 'KeyY', { ctrlKey: true });
    expect(handlers.rotateItem).toHaveBeenCalledTimes(1);
    expect(handlers.toggleLock).toHaveBeenCalledTimes(1);
    expect(handlers.focusOnSelection).toHaveBeenCalledTimes(1);
    expect(handlers.undo).toHaveBeenCalledTimes(1);
    expect(handlers.redo).toHaveBeenCalledTimes(1);
  });

  it('still leaves a composition alone', () => {
    const handlers = setup();
    press('ी', 'KeyR', { isComposing: true });
    press('ी', 'KeyR', { keyCode: 229 } as KeyboardEventInit);
    expect(handlers.rotateItem).not.toHaveBeenCalled();
  });

  it('opens the shortcuts with Shift+/, which types य़', () => {
    const handlers = setup();
    expect(press('य़', 'Slash', { shiftKey: true }).defaultPrevented).toBe(true);
    press('य', 'Slash');
    expect(handlers.toggleShortcuts).toHaveBeenCalledTimes(1);
  });
});

describe('on a Russian keyboard', () => {
  it('matches the letter shortcuts by place, and х right of P stays the clock', () => {
    const handlers = setup();
    press('к', 'KeyR');
    press('п', 'KeyG');
    press('я', 'KeyZ', { ctrlKey: true });
    press('х', 'BracketLeft');
    expect(handlers.rotateItem).toHaveBeenCalledTimes(1);
    expect(handlers.toggleSnap).toHaveBeenCalledTimes(1);
    expect(handlers.undo).toHaveBeenCalledTimes(1);
    expect(handlers.advanceTime!.mock.calls).toEqual([[-1]]);
  });
});
