// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeItem } from '../lib/__testfixtures__/fixtures';
import { KEYMAP } from '../lib/keymap';
import { enterPhotoMode, leavePhotoMode } from '../lib/photo-mode';
import { useKeyboardShortcuts, type KeyboardShortcutHandlers } from './use-keyboard-shortcuts';

function makeHandlers(): { [K in keyof KeyboardShortcutHandlers]: ReturnType<typeof vi.fn> } {
  return {
    removeItem: vi.fn(),
    removeRow: vi.fn(),
    removeInteriorWall: vi.fn(),
    toggleExteriorWall: vi.fn(),
    duplicateItem: vi.fn(),
    copySelection: vi.fn(() => true),
    pasteClipboard: vi.fn(() => true),
    rotateItem: vi.fn(),
    rotateItemBy: vi.fn(),
    moveItem: vi.fn(),
    toggleLock: vi.fn(),
    refuseLocked: vi.fn(),
    toggle2D: vi.fn(),
    toggleMeasurements: vi.fn(),
    toggleSnap: vi.fn(),
    toggleSignals: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    deselect: vi.fn(),
    focusOnSelection: vi.fn(),
    advanceTime: vi.fn(),
    changeFloor: vi.fn(),
    toggleSidebar: vi.fn(),
    toggleShortcuts: vi.fn(),
  };
}

function press(key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true, ...init });
  window.dispatchEvent(event);
  return event;
}

const setup = (
  dragging: boolean,
  placing = false,
  {
    walkthroughActive = false,
    exploring = false,
    hasSignalItems = false,
    selectedWall = null,
  }: {
    walkthroughActive?: boolean;
    exploring?: boolean;
    hasSignalItems?: boolean;
    selectedWall?: { id: string; kind: 'exterior' | 'interior' } | null;
  } = {}
) => {
  const handlers = {
    ...makeHandlers(),
    ...(placing ? { confirmPlacement: vi.fn(), cancelPlacement: vi.fn() } : {}),
  };
  renderHook(() =>
    useKeyboardShortcuts({
      selectedItem: makeItem({ id: 'chair', position: { x: 0, z: 0 }, locked: false }),
      selectedWall,
      hasSignalItems,
      walkthroughActive,
      exploring,
      isDragActive: () => dragging,
      handlers: handlers as unknown as KeyboardShortcutHandlers,
    })
  );
  const calls = () =>
    Object.entries(handlers)
      .filter(([, fn]) => fn.mock.calls.length > 0)
      .map(([name]) => name);
  return { handlers, calls };
};

describe('useKeyboardShortcuts — mid-drag gate (#207)', () => {
  afterEach(cleanup);

  it.each([
    ['Ctrl+Z (undo)', 'z', { ctrlKey: true }],
    ['Ctrl+Shift+Z (redo)', 'Z', { ctrlKey: true, shiftKey: true }],
    ['Cmd+Z (undo)', 'z', { metaKey: true }],
    ['Ctrl+Y (redo)', 'y', { ctrlKey: true }],
    ['Ctrl+D (duplicate)', 'd', { ctrlKey: true }],
    ['Ctrl+V (paste)', 'v', { ctrlKey: true }],
    ['Escape (deselect)', 'Escape', {}],
    ['Delete', 'Delete', {}],
    ['Backspace', 'Backspace', {}],
    ['R (rotate)', 'r', {}],
    ['Shift+R (fine rotate)', 'R', { shiftKey: true }],
    ['2 (2D view)', '2', {}],
    ['PageUp (floor)', 'PageUp', {}],
    ['PageDown (floor)', 'PageDown', {}],
    ['ArrowUp (nudge)', 'ArrowUp', {}],
    ['Shift+ArrowLeft (nudge)', 'ArrowLeft', { shiftKey: true }],
  ] as const)('holds %s until the drop', (_label, key, init) => {
    const { calls } = setup(true);
    const event = press(key, init);
    expect(calls()).toEqual([]);
    expect(event.defaultPrevented).toBe(true);
  });

  it.each([
    ['g (snap)', 'g', {}, 'toggleSnap'],
    ['m (measurements)', 'm', {}, 'toggleMeasurements'],
    [']' + ' (time)', ']', {}, 'advanceTime'],
    ['Ctrl+C (copy)', 'c', { ctrlKey: true }, 'copySelection'],
  ] as const)('still handles view-only %s mid-drag', (_label, key, init, handler) => {
    const { calls } = setup(true);
    press(key, init);
    expect(calls()).toEqual([handler]);
  });

  it('lets Escape through to drop a held wall (#718)', () => {
    const handlers = makeHandlers();
    renderHook(() =>
      useKeyboardShortcuts({
        selectedItem: null,
        selectedWall: { id: 'w1', kind: 'interior' },
        hasSignalItems: false,
        isDragActive: () => true,
        isHoldingWall: () => true,
        handlers: handlers as unknown as KeyboardShortcutHandlers,
      })
    );
    expect(press('Escape').defaultPrevented).toBe(true);
    expect(handlers.deselect).toHaveBeenCalledTimes(1);
    press('Escape', { repeat: true });
    expect(handlers.deselect).toHaveBeenCalledTimes(1);
  });

  it('never swallows browser chords like Ctrl+R mid-drag', () => {
    const { calls } = setup(true);
    const event = press('r', { ctrlKey: true });
    expect(calls()).toEqual([]);
    expect(event.defaultPrevented).toBe(false);
  });

  it.each([
    ['z', { ctrlKey: true }, 'undo'],
    ['Delete', {}, 'removeItem'],
    ['r', {}, 'rotateItem'],
    ['ArrowUp', {}, 'moveItem'],
    ['PageUp', {}, 'changeFloor'],
  ] as const)('handles %s normally when no drag is active', (key, init, handler) => {
    const { calls } = setup(false);
    press(key, init);
    expect(calls()).toEqual([handler]);
  });
});

describe('useKeyboardShortcuts — pending keyboard placement (#168)', () => {
  afterEach(cleanup);

  it('Enter confirms the placement', () => {
    const { calls } = setup(false, true);
    const event = press('Enter');
    expect(calls()).toEqual(['confirmPlacement']);
    expect(event.defaultPrevented).toBe(true);
  });

  it('a repeated Enter does not confirm the placement', () => {
    const { calls } = setup(false, true);
    const event = press('Enter', { repeat: true });
    expect(calls()).toEqual([]);
    expect(event.defaultPrevented).toBe(true);
  });

  it('Escape cancels the placement instead of deselecting', () => {
    const { calls } = setup(false, true);
    press('Escape');
    expect(calls()).toEqual(['cancelPlacement']);
  });

  it('a held Escape steps back only once, and another press works', () => {
    const { handlers } = setup(false);
    press('Escape');
    for (let i = 0; i < 5; i++) {
      expect(press('Escape', { repeat: true }).defaultPrevented).toBe(true);
    }
    expect(handlers.deselect).toHaveBeenCalledTimes(1);
    press('Escape');
    expect(handlers.deselect).toHaveBeenCalledTimes(2);
  });

  it('a repeat after a drop cannot clear the selection', () => {
    const { calls } = setup(false);
    expect(press('Escape', { repeat: true }).defaultPrevented).toBe(true);
    expect(calls()).toEqual([]);
    press('Escape');
    expect(calls()).toEqual(['deselect']);
  });

  it('arrows and R still nudge and rotate the pending item', () => {
    const { calls } = setup(false, true);
    press('ArrowRight');
    press('r');
    expect(calls()).toEqual(['rotateItem', 'moveItem']);
  });

  it('without a placement, Escape deselects and Enter is left alone', () => {
    const { calls } = setup(false);
    const enter = press('Enter');
    expect(enter.defaultPrevented).toBe(false);
    press('Escape');
    expect(calls()).toEqual(['deselect']);
  });
});

describe('useKeyboardShortcuts — IME composition (#1050)', () => {
  afterEach(cleanup);

  it('a press the IME takes is no shortcut: not Enter, Space, Delete or a letter', () => {
    const { calls } = setup(false, true);
    const enter = press('Enter', { isComposing: true });
    press(' ', { isComposing: true });
    press('Delete', { isComposing: true });
    press('r', { isComposing: true });
    // Safari's last Enter of a composition: key code 229, no longer composing.
    press('Enter', { keyCode: 229 });
    expect(calls()).toEqual([]);
    expect(enter.defaultPrevented).toBe(false);
  });

  it('the same keys work again once the composition is over', () => {
    const { calls } = setup(false, true);
    press('Enter');
    expect(calls()).toEqual(['confirmPlacement']);
  });
});

describe('useKeyboardShortcuts — letter shortcuts ignore case (#294)', () => {
  afterEach(cleanup);

  it.each([
    ['F', 'focusOnSelection'],
    ['M', 'toggleMeasurements'],
    ['G', 'toggleSnap'],
    ['W', 'toggleSignals'],
    ['P', 'toggleSidebar'],
    ['R', 'rotateItem'],
  ] as const)('Caps Lock %s still fires %s', (key, handler) => {
    const { calls } = setup(false, false, { hasSignalItems: true });
    const event = press(key);
    expect(calls()).toEqual([handler]);
    expect(event.defaultPrevented).toBe(true);
  });

  it.each([
    ['D', 'duplicateItem'],
    ['C', 'copySelection'],
    ['V', 'pasteClipboard'],
    ['Z', 'undo'],
    ['Y', 'redo'],
  ] as const)('Caps Lock Ctrl+%s still fires %s', (key, handler) => {
    const { calls } = setup(false);
    press(key, { ctrlKey: true });
    expect(calls()).toEqual([handler]);
  });
});

describe('useKeyboardShortcuts — walkthrough gate (#339)', () => {
  afterEach(cleanup);

  it.each([
    ['Ctrl+D (duplicate)', 'd'],
    ['Ctrl+C (copy)', 'c'],
    ['Ctrl+V (paste)', 'v'],
  ] as const)('ignores %s while the walkthrough owns the keyboard', (_label, key) => {
    const { calls } = setup(false, false, { walkthroughActive: true });
    press(key, { ctrlKey: true });
    expect(calls()).toEqual([]);
  });

  it('keeps undo and redo available in the walkthrough', () => {
    const { calls } = setup(false, false, { walkthroughActive: true });
    press('z', { ctrlKey: true });
    press('y', { ctrlKey: true });
    expect(calls()).toEqual(['undo', 'redo']);
  });

  it('changes the time of day with [ and ] while walking (#463c)', () => {
    const { handlers } = setup(false, false, { walkthroughActive: true });
    expect(press(']').defaultPrevented).toBe(true);
    press('[');
    expect(handlers.advanceTime.mock.calls).toEqual([[1], [-1]]);
  });

  it('changes floor with PageUp and PageDown while walking (#446)', () => {
    const { handlers } = setup(false, false, { walkthroughActive: true });
    press('PageUp');
    press('PageDown');
    expect(handlers.changeFloor.mock.calls).toEqual([[1], [-1]]);
  });

  it.each([
    ['w (WiFi)', 'w'],
    ['2 (2D view)', '2'],
    ['m (measurements)', 'm'],
    ['r (rotate)', 'r'],
    ['Delete', 'Delete'],
    ['ArrowUp (nudge)', 'ArrowUp'],
  ] as const)('still ignores %s while walking', (_label, key) => {
    const { calls } = setup(false, false, { walkthroughActive: true, hasSignalItems: true });
    press(key);
    expect(calls()).toEqual([]);
  });
});

describe('useKeyboardShortcuts — EXPLORE never edits, in 2D too (#699)', () => {
  afterEach(cleanup);

  it.each([
    ['Ctrl+D (duplicate)', 'd', { ctrlKey: true }],
    ['Ctrl+C (copy)', 'c', { ctrlKey: true }],
    ['Ctrl+V (paste)', 'v', { ctrlKey: true }],
    ['Cmd+V (paste)', 'v', { metaKey: true }],
    ['Delete', 'Delete', {}],
    ['Backspace', 'Backspace', {}],
    ['R (rotate)', 'r', {}],
    ['Shift+R (fine rotate)', 'R', { shiftKey: true }],
    ['ArrowUp (nudge)', 'ArrowUp', {}],
    ['ArrowDown (nudge)', 'ArrowDown', {}],
    ['ArrowLeft (nudge)', 'ArrowLeft', {}],
    ['Shift+ArrowRight (big nudge)', 'ArrowRight', { shiftKey: true }],
  ] as const)('ignores %s on the 2D plan while exploring', (_label, key, init) => {
    const { calls } = setup(false, false, { exploring: true });
    const event = press(key, init);
    expect(calls()).toEqual([]);
    expect(event.defaultPrevented).toBe(false);
  });

  it.each(['interior', 'exterior'] as const)('ignores Delete on a selected %s wall while exploring', (kind) => {
    const { calls } = setup(false, false, { exploring: true, selectedWall: { id: 'w', kind } });
    press('Delete');
    press('Backspace');
    expect(calls()).toEqual([]);
  });

  it('keeps undo and redo while exploring (#339)', () => {
    const { calls } = setup(false, false, { exploring: true });
    press('z', { ctrlKey: true });
    press('y', { ctrlKey: true });
    expect(calls()).toEqual(['undo', 'redo']);
  });

  it.each([
    ['f (focus)', 'f', 'focusOnSelection'],
    ['2 (2D view)', '2', 'toggle2D'],
    ['m (measurements)', 'm', 'toggleMeasurements'],
    ['g (snap)', 'g', 'toggleSnap'],
    ['w (WiFi)', 'w', 'toggleSignals'],
    ['p (panel)', 'p', 'toggleSidebar'],
    ['] (time)', ']', 'advanceTime'],
    ['PageUp (floor)', 'PageUp', 'changeFloor'],
    ['Escape (deselect)', 'Escape', 'deselect'],
  ] as const)('keeps the view key %s while exploring', (_label, key, handler) => {
    const { calls } = setup(false, false, { exploring: true, hasSignalItems: true });
    press(key);
    expect(calls()).toEqual([handler]);
  });

  it('edits again outside EXPLORE', () => {
    const { calls } = setup(false, false, { exploring: false });
    press('d', { ctrlKey: true });
    press('r');
    press('ArrowUp');
    press('Delete');
    expect(calls()).toEqual(['removeItem', 'duplicateItem', 'rotateItem', 'moveItem']);
  });
});

describe('useKeyboardShortcuts — focused form controls (#415)', () => {
  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
  });

  function pressOn(el: HTMLElement, key: string, init: KeyboardEventInit = {}): void {
    el.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true, ...init }));
  }

  function focused(tag: 'select' | 'input'): HTMLElement {
    const el = document.createElement(tag);
    document.body.appendChild(el);
    el.focus();
    return el;
  }

  it('a select left focused after a pick still passes undo and redo through', () => {
    const { calls } = setup(false);
    const select = focused('select');
    pressOn(select, 'z', { ctrlKey: true });
    pressOn(select, 'Z', { metaKey: true, shiftKey: true });
    pressOn(select, 'y', { ctrlKey: true });
    expect(calls()).toEqual(['undo', 'redo']);
  });

  it.each([
    ['ArrowDown', {}],
    ['ArrowLeft', {}],
    ['r', {}],
    ['2', {}],
    ['Delete', {}],
    ['d', { ctrlKey: true }],
  ] as const)('a focused select keeps %s for itself', (key, init) => {
    const { calls } = setup(false);
    pressOn(focused('select'), key, init);
    expect(calls()).toEqual([]);
  });

  it('a text input keeps Ctrl+Z for its own text undo', () => {
    const { calls } = setup(false);
    pressOn(focused('input'), 'z', { ctrlKey: true });
    expect(calls()).toEqual([]);
  });
});

describe('useKeyboardShortcuts — Delete on a Placed Items row (#634)', () => {
  afterEach(() => {
    cleanup();
    document.body.innerHTML = '';
  });

  const rowButton = (id: string): HTMLElement => {
    const row = document.createElement('div');
    row.dataset.placedItemId = id;
    const button = document.createElement('button');
    row.appendChild(button);
    document.body.appendChild(row);
    button.focus();
    return button;
  };
  const press = (el: HTMLElement, key: string) => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true, bubbles: true }));
  };

  it.each(['Delete', 'Backspace'])('%s removes the focused row, not the selection', (key) => {
    const { handlers } = setup(false);
    press(rowButton('sofa'), key);
    expect(handlers.removeRow).toHaveBeenCalledTimes(1);
    expect(handlers.removeRow).toHaveBeenCalledWith('sofa');
    // Never the selection-wide path.
    expect(handlers.removeItem).not.toHaveBeenCalled();
  });

  it('a held Delete takes one row, and its repeats touch nothing else', () => {
    const { handlers } = setup(false);
    const row = rowButton('sofa');
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', cancelable: true, bubbles: true }));
    const repeat = new KeyboardEvent('keydown', { key: 'Delete', repeat: true, cancelable: true, bubbles: true });
    rowButton('tv').dispatchEvent(repeat);
    expect(handlers.removeRow).toHaveBeenCalledTimes(1);
    expect(handlers.removeItem).not.toHaveBeenCalled();
    expect(repeat.defaultPrevented).toBe(true);
  });

  it('a held Delete that runs out of rows leaves the selection alone', () => {
    const { handlers } = setup(false);
    const repeat = new KeyboardEvent('keydown', { key: 'Delete', repeat: true, cancelable: true, bubbles: true });
    document.body.dispatchEvent(repeat);
    expect(handlers.removeItem).not.toHaveBeenCalled();
    expect(repeat.defaultPrevented).toBe(true);
    // A fresh press still acts on the selection.
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', cancelable: true, bubbles: true }));
    expect(handlers.removeItem).toHaveBeenCalledTimes(1);
  });

  it('another key on a row still acts on the selection', () => {
    const { handlers } = setup(false);
    press(rowButton('sofa'), 'r');
    expect(handlers.rotateItem).toHaveBeenCalledWith('chair');
  });

  it('is off in EXPLORE, like any other removal', () => {
    const { handlers } = setup(false, false, { exploring: true });
    press(rowButton('sofa'), 'Delete');
    expect(handlers.removeRow).not.toHaveBeenCalled();
    expect(handlers.removeItem).not.toHaveBeenCalled();
  });
});

describe('useKeyboardShortcuts — locked items (#635)', () => {
  afterEach(cleanup);

  const renderWith = (locked: boolean, options: { exploring?: boolean; dragging?: boolean } = {}) => {
    const handlers = makeHandlers();
    const selectedItem = makeItem({ id: 'a', locked, position: { x: 1, z: 1 } });
    renderHook(() =>
      useKeyboardShortcuts({
        selectedItem,
        selectedWall: null,
        hasSignalItems: false,
        exploring: options.exploring ?? false,
        isDragActive: () => options.dragging ?? false,
        handlers: handlers as unknown as KeyboardShortcutHandlers,
      })
    );
    return handlers;
  };

  it('says why an arrow nudge did nothing, once per press', () => {
    const handlers = renderWith(true);
    const first = press('ArrowLeft');
    press('ArrowLeft', { repeat: true });
    expect(first.defaultPrevented).toBe(true);
    expect(handlers.refuseLocked).toHaveBeenCalledTimes(1);
    expect(handlers.refuseLocked).toHaveBeenCalledWith('a');
    expect(handlers.moveItem).not.toHaveBeenCalled();
  });

  it('nudges an unlocked item with no refusal', () => {
    const handlers = renderWith(false);
    press('ArrowLeft');
    expect(handlers.moveItem).toHaveBeenCalledTimes(1);
    expect(handlers.refuseLocked).not.toHaveBeenCalled();
  });

  it('U toggles the lock, in either case', () => {
    const handlers = renderWith(true);
    press('u');
    press('U');
    expect(handlers.toggleLock).toHaveBeenCalledTimes(2);
  });

  it('holding U toggles once', () => {
    const handlers = renderWith(true);
    press('u');
    press('u', { repeat: true });
    press('u', { repeat: true });
    expect(handlers.toggleLock).toHaveBeenCalledTimes(1);
  });

  it('U does nothing in EXPLORE or mid-drag', () => {
    const exploring = renderWith(true, { exploring: true });
    press('u');
    press('ArrowLeft');
    expect(exploring.toggleLock).not.toHaveBeenCalled();
    expect(exploring.refuseLocked).not.toHaveBeenCalled();
    cleanup();
    const dragging = renderWith(false, { dragging: true });
    press('u');
    expect(dragging.toggleLock).not.toHaveBeenCalled();
  });
});

describe('every key the shortcuts bind is in the key table (#932)', () => {
  afterEach(cleanup);

  /** A chord as the table writes it: Mod for Ctrl or ⌘, letters upper case, arrows as one. */
  function chordOf(key: string, mod: boolean, shift: boolean): string {
    const name = key.startsWith('Arrow') ? 'Arrows' : key.length === 1 ? key.toUpperCase() : key;
    return [...(mod ? ['Mod'] : []), ...(shift ? ['Shift'] : []), name].join('+');
  }

  it('presses every key, with and without Ctrl, ⌘ and Shift: each that does something is listed', () => {
    const listed = new Set(KEYMAP.filter((binding) => binding.context === 'edit').flatMap((binding) => binding.keys.map((chord) => chord.join('+'))));
    const named = ['Enter', 'Escape', 'Delete', 'Backspace', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', ' ', 'Home', 'End', 'F1'];
    const printable = [...'abcdefghijklmnopqrstuvwxyz0123456789[]-=;\',./`?'];
    const bound: string[] = [];
    for (const placing of [false, true]) {
      for (const key of [...printable, ...named]) {
        for (const modifier of [{}, { ctrlKey: true }, { metaKey: true }]) {
          for (const shiftKey of [false, true]) {
            cleanup();
            const { calls } = setup(false, placing, { hasSignalItems: true });
            press(key, { ...modifier, shiftKey });
            const fired = calls().length > 0;
            if (!fired) continue;
            const mod = Object.keys(modifier).length > 0;
            const chord = chordOf(key, mod, shiftKey);
            // Shift on a bare letter is the same key (Caps Lock, #294) unless
            // the table says otherwise; Escape and Enter take any modifiers.
            if (listed.has(chord) || (shiftKey && listed.has(chordOf(key, mod, false)))) continue;
            if ((key === 'Escape' || key === 'Enter') && listed.has(chordOf(key, false, false))) continue;
            bound.push(chord);
          }
        }
      }
    }
    expect(bound).toEqual([]);
  });

  it('every editing key in the table that the shortcuts own does something', () => {
    const owned = ['Z', 'Y', 'D', 'C', 'V', 'R', 'U', 'F', '2', 'M', 'G', 'W', 'P', '[', ']', '?', 'PageUp', 'PageDown', 'Delete', 'Backspace', 'Escape', 'Arrows'];
    for (const name of owned) {
      const binding = KEYMAP.find((entry) => entry.context === 'edit' && entry.keys.some((chord) => chord[chord.length - 1] === name));
      expect(binding, name).toBeDefined();
      const chord = binding!.keys.find((keys) => keys[keys.length - 1] === name)!;
      cleanup();
      const { calls } = setup(false, false, { hasSignalItems: true });
      const key = name === 'Arrows' ? 'ArrowUp' : name.length === 1 ? name.toLowerCase() : name;
      press(key, { ctrlKey: chord.includes('Mod'), shiftKey: chord.includes('Shift') });
      expect(calls().length, name).toBeGreaterThan(0);
    }
  });
});

describe('? opens the shortcut overlay (#932)', () => {
  afterEach(() => {
    cleanup();
    leavePhotoMode();
    document.body.innerHTML = '';
  });

  it('once per press, with or without Shift (layouts differ), never with Ctrl or ⌘', () => {
    const { handlers } = setup(false);
    const first = press('?', { shiftKey: true });
    press('?', { shiftKey: true, repeat: true });
    press('?');
    press('?', { ctrlKey: true });
    press('?', { metaKey: true });
    expect(handlers.toggleShortcuts).toHaveBeenCalledTimes(2);
    expect(first.defaultPrevented).toBe(true);
  });

  it('works in EXPLORE, but not while walking, typing or in photo mode', () => {
    const exploring = setup(false, false, { exploring: true });
    press('?');
    expect(exploring.handlers.toggleShortcuts).toHaveBeenCalledTimes(1);
    cleanup();

    const walking = setup(false, false, { walkthroughActive: true });
    press('?');
    expect(walking.handlers.toggleShortcuts).not.toHaveBeenCalled();
    cleanup();

    const typing = setup(false);
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true, cancelable: true }));
    expect(typing.handlers.toggleShortcuts).not.toHaveBeenCalled();
    cleanup();

    const photo = setup(false);
    enterPhotoMode();
    press('?');
    expect(photo.handlers.toggleShortcuts).not.toHaveBeenCalled();
  });
});

describe('view shortcuts toggle once per press (#1283)', () => {
  afterEach(cleanup);

  it.each([
    ['2', 'toggle2D'],
    ['m', 'toggleMeasurements'],
    ['g', 'toggleSnap'],
    ['w', 'toggleSignals'],
    ['p', 'toggleSidebar'],
  ] as const)('consumes repeats of %s without toggling again', (key, action) => {
    const { handlers } = setup(false, false, { hasSignalItems: true });
    expect(press(key).defaultPrevented).toBe(true);
    expect(press(key, { repeat: true }).defaultPrevented).toBe(true);
    expect(handlers[action]).toHaveBeenCalledTimes(1);
    press(key);
    expect(handlers[action]).toHaveBeenCalledTimes(2);
  });
});

describe('camera keys move the camera once per press (#930)', () => {
  afterEach(cleanup);

  it.each([
    ['F', 'f', 'focusOnSelection'],
    ['PageUp', 'PageUp', 'changeFloor'],
    ['PageDown', 'PageDown', 'changeFloor'],
  ])('a held %s acts once', (_name, key, handler) => {
    const { handlers } = setup(false);
    press(key);
    const repeat = press(key, { repeat: true });
    press(key, { repeat: true });
    expect(handlers[handler as keyof typeof handlers]).toHaveBeenCalledTimes(1);
    expect(repeat.defaultPrevented).toBe(true);
  });
});

describe('duplicate and paste act once per press, while undo and redo repeat (#1284)', () => {
  afterEach(cleanup);

  it.each([
    ['Ctrl+D', 'd', { ctrlKey: true }, 'duplicateItem'],
    ['Cmd+D', 'd', { metaKey: true }, 'duplicateItem'],
    ['Ctrl+V', 'v', { ctrlKey: true }, 'pasteClipboard'],
    ['Cmd+V', 'v', { metaKey: true }, 'pasteClipboard'],
  ] as const)('a held %s makes one copy and suppresses browser defaults on repeat', (_name, key, mod, handler) => {
    const { handlers } = setup(false);
    const first = press(key, mod);
    const repeats = Array.from({ length: 5 }, () => press(key, { ...mod, repeat: true }));
    expect(handlers[handler]).toHaveBeenCalledTimes(1);
    expect(first.defaultPrevented).toBe(true);
    for (const repeat of repeats) {
      expect(repeat.defaultPrevented).toBe(true);
    }
    // A fresh press after release still makes another copy.
    press(key, mod);
    expect(handlers[handler]).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['Ctrl+Z', 'z', { ctrlKey: true }, 'undo'],
    ['Cmd+Z', 'z', { metaKey: true }, 'undo'],
    ['Ctrl+Y', 'y', { ctrlKey: true }, 'redo'],
    ['Ctrl+Shift+Z', 'Z', { ctrlKey: true, shiftKey: true }, 'redo'],
  ] as const)('a held %s still repeats', (_name, key, mod, handler) => {
    const { handlers } = setup(false);
    press(key, mod);
    press(key, { ...mod, repeat: true });
    press(key, { ...mod, repeat: true });
    expect(handlers[handler]).toHaveBeenCalledTimes(3);
  });
});

