import { describe, expect, it } from 'vitest';
import { EDIT_KEYS, GHOST_KEYS, isShortcutsKey, shortcutKey } from './keymap';

// Letter shortcuts on layouts that write another script (#1161): the
// character wins when it is Latin, the key's place stands in when it isn't.

const press = (key: string, code: string, altKey = false) => ({ key, code, altKey });
const shifted = (key: string, code: string, mods: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {}) => ({
  key,
  code,
  shiftKey: true,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
});

describe('shortcutKey', () => {
  it('QWERTY: the character, lowered (Caps Lock, #294)', () => {
    expect(shortcutKey(press('r', 'KeyR'))).toBe(EDIT_KEYS.rotate);
    expect(shortcutKey(press('R', 'KeyR'))).toBe(EDIT_KEYS.rotate);
    expect(shortcutKey(press('z', 'KeyZ'))).toBe(EDIT_KEYS.undo);
    expect(shortcutKey(press('Escape', 'Escape'))).toBe('escape');
    expect(shortcutKey(press('?', 'Slash'))).toBe(EDIT_KEYS.shortcuts);
  });

  it('AZERTY: the Latin character wins over the place', () => {
    // The key marked Z sits where QWERTY has W, and A where Q is.
    expect(shortcutKey(press('z', 'KeyW'))).toBe(EDIT_KEYS.undo);
    expect(shortcutKey(press('a', 'KeyQ'))).toBe('a');
    expect(shortcutKey(press('w', 'KeyZ'))).toBe(EDIT_KEYS.signals);
    // The key marked 2 types é unshifted: a Latin letter, never a fallback.
    expect(shortcutKey(press('é', 'Digit2'))).toBe('é');
    // `,` and `?` sit where QWERTY has M: punctuation stays itself.
    expect(shortcutKey(press(',', 'KeyM'))).toBe(',');
    expect(shortcutKey(press('?', 'KeyM'))).toBe(EDIT_KEYS.shortcuts);
  });

  it('QWERTZ: Z and Y by their marks, umlauts stay themselves', () => {
    expect(shortcutKey(press('z', 'KeyY'))).toBe(EDIT_KEYS.undo);
    expect(shortcutKey(press('y', 'KeyZ'))).toBe(EDIT_KEYS.redo);
    expect(shortcutKey(press('ü', 'BracketLeft'))).toBe('ü');
    expect(shortcutKey(press('ö', 'Semicolon'))).toBe('ö');
  });

  it('Turkish Q: dotless i is Latin and stays', () => {
    expect(shortcutKey(press('ı', 'KeyI'))).toBe('ı');
  });

  it('InScript (Hindi): the key by its place', () => {
    // R's place types ी (Shift: ई), F's ि, U's ह, Z's ॆ, M's स, Y's ब.
    expect(shortcutKey(press('ी', 'KeyR'))).toBe(EDIT_KEYS.rotate);
    expect(shortcutKey(press('ई', 'KeyR'))).toBe(EDIT_KEYS.rotate);
    expect(shortcutKey(press('ी', 'KeyR'))).toBe(GHOST_KEYS.turn);
    expect(shortcutKey(press('ि', 'KeyF'))).toBe(EDIT_KEYS.focus);
    expect(shortcutKey(press('ह', 'KeyU'))).toBe(EDIT_KEYS.lock);
    expect(shortcutKey(press('ॆ', 'KeyZ'))).toBe(EDIT_KEYS.undo);
    expect(shortcutKey(press('ब', 'KeyY'))).toBe(EDIT_KEYS.redo);
    expect(shortcutKey(press('स', 'KeyM'))).toBe(EDIT_KEYS.measurements);
    // र is on J, which binds nothing.
    expect(shortcutKey(press('र', 'KeyJ'))).toBe('j');
  });

  it('Russian ЙЦУКЕН: the key by its place, any case', () => {
    expect(shortcutKey(press('к', 'KeyR'))).toBe(EDIT_KEYS.rotate);
    expect(shortcutKey(press('К', 'KeyR'))).toBe(EDIT_KEYS.rotate);
    expect(shortcutKey(press('я', 'KeyZ'))).toBe(EDIT_KEYS.undo);
    expect(shortcutKey(press('н', 'KeyY'))).toBe(EDIT_KEYS.redo);
    expect(shortcutKey(press('п', 'KeyG'))).toBe(EDIT_KEYS.snap);
  });

  it('Arabic: a combining mark or a joiner alone counts as the other script', () => {
    // Shift+R types the tanween ٌ (Inherited); ZWNJ is Inherited too.
    expect(shortcutKey(press('ٌ', 'KeyR'))).toBe(EDIT_KEYS.rotate);
    expect(shortcutKey(press('‌', 'KeyU'))).toBe(EDIT_KEYS.lock);
    expect(shortcutKey(press('ق', 'KeyF'))).toBe(EDIT_KEYS.focus);
  });

  it('Option or AltGr symbols are never a letter by place', () => {
    // ⌘⌥Z types Ω on a Mac, ⌥P π: neither is undo or the panels key.
    expect(shortcutKey(press('Ω', 'KeyZ', true))).toBe('ω');
    expect(shortcutKey(press('π', 'KeyP', true))).toBe('π');
  });

  it('other-script keys off the letter block keep their character', () => {
    // Russian х sits on BracketLeft: never the clock's `[` nor a letter.
    expect(shortcutKey(press('х', 'BracketLeft'))).toBe('х');
    // InScript Shift+7 types the cluster क्ष.
    expect(shortcutKey(press('क्ष', 'Digit7'))).toBe('क्ष');
    expect(shortcutKey(press('य', 'Slash'))).toBe('य');
  });

  it('digits, punctuation and named keys are never replaced', () => {
    expect(shortcutKey(press('2', 'KeyR'))).toBe('2');
    expect(shortcutKey(press('[', 'KeyR'))).toBe('[');
    expect(shortcutKey(press('Process', 'KeyR'))).toBe('process');
    expect(shortcutKey(press('Unidentified', 'KeyR'))).toBe('unidentified');
    expect(shortcutKey(press('Dead', 'KeyR'))).toBe('dead');
    expect(shortcutKey(press('', 'KeyR'))).toBe('');
  });
});

describe('isShortcutsKey', () => {
  it('the character ? wherever it is typed', () => {
    expect(isShortcutsKey(shifted('?', 'Slash'))).toBe(true);
    expect(isShortcutsKey(shifted('?', 'KeyM'))).toBe(true);
    expect(isShortcutsKey(shifted('?', 'Minus'))).toBe(true);
  });

  it('InScript Shift+/ (य़) opens it; bare य and modified presses do not', () => {
    expect(isShortcutsKey(shifted('य़', 'Slash'))).toBe(true);
    expect(isShortcutsKey({ ...shifted('य', 'Slash'), shiftKey: false })).toBe(false);
    expect(isShortcutsKey(shifted('य़', 'Slash', { ctrlKey: true }))).toBe(false);
    expect(isShortcutsKey(shifted('य़', 'Slash', { altKey: true }))).toBe(false);
    // Another script's letter on another key is not the sheet.
    expect(isShortcutsKey(shifted('ई', 'KeyR'))).toBe(false);
    // A Latin `/` layout's Shift+Slash that types something else stays itself.
    expect(isShortcutsKey(shifted('_', 'Slash'))).toBe(false);
  });
});
