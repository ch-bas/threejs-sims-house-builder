import { describe, expect, it } from 'vitest';
import { EDIT_KEYS, GHOST_KEYS, shortcutKey } from './keymap';

// Letter shortcuts on layouts that write another script (#1161): the
// character wins when it is Latin, the key's place stands in when it isn't.

const press = (key: string, code: string) => ({ key, code });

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
    // R's place types र, F's ि (a vowel sign), U's ह, Z's ॆ, M's स.
    expect(shortcutKey(press('र', 'KeyR'))).toBe(EDIT_KEYS.rotate);
    expect(shortcutKey(press('ि', 'KeyF'))).toBe(EDIT_KEYS.focus);
    expect(shortcutKey(press('ह', 'KeyU'))).toBe(EDIT_KEYS.lock);
    expect(shortcutKey(press('ॆ', 'KeyZ'))).toBe(EDIT_KEYS.undo);
    expect(shortcutKey(press('स', 'KeyM'))).toBe(EDIT_KEYS.measurements);
    // Shift on R's place types a cluster of more than one code point.
    expect(shortcutKey(press('क्ष', 'KeyR'))).toBe(EDIT_KEYS.rotate);
    expect(shortcutKey(press('र', 'KeyR'))).toBe(GHOST_KEYS.turn);
  });

  it('Russian ЙЦУКЕН: the key by its place, any case', () => {
    expect(shortcutKey(press('к', 'KeyR'))).toBe(EDIT_KEYS.rotate);
    expect(shortcutKey(press('К', 'KeyR'))).toBe(EDIT_KEYS.rotate);
    expect(shortcutKey(press('я', 'KeyZ'))).toBe(EDIT_KEYS.undo);
    expect(shortcutKey(press('н', 'KeyY'))).toBe(EDIT_KEYS.redo);
    expect(shortcutKey(press('п', 'KeyG'))).toBe(EDIT_KEYS.snap);
  });

  it('other-script keys off the letter block keep their character', () => {
    // Russian х sits on BracketLeft: never the clock's `[` nor a letter.
    expect(shortcutKey(press('х', 'BracketLeft'))).toBe('х');
    expect(shortcutKey(press('ञ', 'Digit2'))).toBe('ञ');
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
