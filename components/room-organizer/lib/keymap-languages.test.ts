import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage } from './i18n';
import { KEY_CONTEXT_TITLES, KEYMAP, formatBinding, formatChord, keyBinding, timeKeyStep, withShortcut } from './keymap';
import { startsWalking } from './walk-input';

// Shortcuts on German QWERTZ and Turkish Q keyboards, and key names per
// language (#1043).

afterEach(async () => {
  await setLanguage('en');
});

const bare = { ctrlKey: false, metaKey: false, altKey: false };

describe('key names and labels follow the language', () => {
  it('says Strg in German off a Mac, and keeps ⌘ on one', async () => {
    await setLanguage('de');
    expect(formatChord(['Mod', 'Shift', 'Z'], false)).toBe('Strg+Umschalt+Z');
    expect(formatChord(['Mod', 'Shift', 'Z'], true)).toBe('⇧⌘Z');
    expect(formatChord(['Mod', 'click'], true)).toBe('⌘+Klick');
    expect(formatBinding(keyBinding('floor')!, false)).toBe('Bild↑ / Bild↓');
    expect(formatBinding(keyBinding('delete')!, false)).toBe('Entf / Rücktaste');
    expect(formatBinding(keyBinding('nudge')!, false)).toBe('Pfeiltasten / Umschalt+Pfeiltasten');
    expect(withShortcut('Am Raster einrasten', 'snap', false)).toBe('Am Raster einrasten (G)');
  });

  it('keeps Ctrl in Turkish and names the words', async () => {
    await setLanguage('tr');
    expect(formatChord(['Mod', 'Y'], false)).toBe('Ctrl+Y');
    expect(formatBinding(keyBinding('place-ghost')!, false)).toBe('Enter / Boşluk');
    expect(formatBinding(keyBinding('walk')!, false)).toBe('WASD / Ok tuşları');
  });

  it('reads the sheet’s labels and headings when shown', async () => {
    expect(keyBinding('undo')!.label).toBe('Undo');
    expect(KEY_CONTEXT_TITLES.walk).toBe('Walking through');
    await setLanguage('de');
    expect(keyBinding('undo')!.label).toBe('Rückgängig');
    expect(KEY_CONTEXT_TITLES.plan).toBe('Wände zeichnen');
    await setLanguage('tr');
    expect(keyBinding('undo')!.label).toBe('Geri al');
    expect(KEY_CONTEXT_TITLES.edit).toBe('Düzenleme');
    for (const binding of KEYMAP) expect(binding.label).not.toMatch(/^keys\./);
    // A spread copy still has its label (the sheet's tests spread rows).
    expect({ ...keyBinding('redo')! }.label).toBe('Yinele');
  });
});

describe('keys by place', () => {
  it('moves the clock with the two keys right of P on any layout', () => {
    // US [ ], German Ü +, Turkish Ğ Ü.
    expect(timeKeyStep({ ...bare, key: '[', code: 'BracketLeft' })).toBe(-1);
    expect(timeKeyStep({ ...bare, key: ']', code: 'BracketRight' })).toBe(1);
    expect(timeKeyStep({ ...bare, key: 'ü', code: 'BracketLeft' })).toBe(-1);
    expect(timeKeyStep({ ...bare, key: '+', code: 'BracketRight' })).toBe(1);
    expect(timeKeyStep({ ...bare, key: 'ğ', code: 'BracketLeft' })).toBe(-1);
    expect(timeKeyStep({ ...bare, key: 'ü', code: 'BracketRight' })).toBe(1);
  });

  it('takes [ and ] however they are typed, never with Ctrl or ⌘ alone', () => {
    // AltGr+8 / AltGr+9 on Windows QWERTZ (Ctrl+Alt), ⌥5 / ⌥6 on a German Mac.
    expect(timeKeyStep({ key: '[', code: 'Digit8', ctrlKey: true, metaKey: false, altKey: true, altGraph: true })).toBe(-1);
    expect(timeKeyStep({ ...bare, key: ']', code: 'Digit6', altKey: true })).toBe(1);
    expect(timeKeyStep({ ...bare, key: '[', code: 'BracketLeft', ctrlKey: true })).toBe(0);
    expect(timeKeyStep({ ...bare, key: 'ü', code: 'BracketLeft', metaKey: true })).toBe(0);
    expect(timeKeyStep({ ...bare, key: 'Ü', code: 'BracketLeft', shiftKey: true })).toBe(0);
    expect(timeKeyStep({ ...bare, key: 'p', code: 'KeyP' })).toBe(0);
  });

  it('gives way to a bound letter on that place (Turkish F) and leaves US Alt+[ alone', () => {
    // Turkish F: the key right of Ğ (BracketRight) types W, the signals key.
    expect(timeKeyStep({ ...bare, key: 'w', code: 'BracketRight' })).toBe(0);
    expect(timeKeyStep({ ...bare, key: 'W', code: 'BracketRight' })).toBe(0);
    // An unbound character on that place still moves it.
    expect(timeKeyStep({ ...bare, key: 'ğ', code: 'BracketLeft' })).toBe(-1);
    // US/UK: Alt+[ and Alt+] are not the clock; bare [ ] are.
    expect(timeKeyStep({ ...bare, key: '[', code: 'BracketLeft', altKey: true })).toBe(0);
    expect(timeKeyStep({ ...bare, key: ']', code: 'BracketRight', altKey: true })).toBe(0);
    expect(timeKeyStep({ ...bare, key: '[', code: 'BracketLeft' })).toBe(-1);
    // German Mac: ⌥5 / ⌥6 type [ ] and move it.
    expect(timeKeyStep({ ...bare, key: '[', code: 'Digit5', altKey: true })).toBe(-1);
    expect(timeKeyStep({ ...bare, key: ']', code: 'Digit6', altKey: true })).toBe(1);
  });

  it('walks by place: WASD wherever the letters are', () => {
    const chord = { ...bare, repeat: false };
    // Turkish Q and QWERTZ keep W A S D in place; only `code` counts.
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) expect(startsWalking({ ...chord, code })).toBe(true);
    // QWERTZ's Z sits where a US Y is: never a walk key.
    expect(startsWalking({ ...chord, code: 'KeyY' })).toBe(false);
  });
});
