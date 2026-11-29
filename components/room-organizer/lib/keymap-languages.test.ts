import { afterEach, describe, expect, it, vi } from 'vitest';
import { setLanguage } from './i18n';
import {
  KEY_CONTEXT_TITLES,
  KEYMAP,
  formatBinding,
  formatChord,
  isPlanKey,
  keyBinding,
  learnKeyboardLayout,
  resetKeyboardLayout,
  timeKeyStep,
  walkKeysName,
  withShortcut,
} from './keymap';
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

// French key names and the AZERTY keyboard (#1048).
describe('in French, on AZERTY', () => {
  it('says Maj, Suppr, Entrée and Espace off a Mac, and keeps ⌘ on one', async () => {
    await setLanguage('fr');
    expect(formatChord(['Mod', 'Shift', 'Z'], false)).toBe('Ctrl+Maj+Z');
    expect(formatChord(['Mod', 'Shift', 'Z'], true)).toBe('⇧⌘Z');
    expect(formatChord(['Mod', 'click'], false)).toBe('Ctrl+clic');
    expect(formatBinding(keyBinding('delete')!, false)).toBe('Suppr / Retour arrière');
    expect(formatBinding(keyBinding('place-ghost')!, false)).toBe('Entrée / Espace');
    expect(formatBinding(keyBinding('nudge')!, false)).toBe('Flèches / Maj+Flèches');
    expect(keyBinding('undo')!.label).toBe('Annuler');
    expect(KEY_CONTEXT_TITLES.walk).toBe('Visite à pied');
  });

  it('names the walk keys by place, Z Q S D on AZERTY beside WASD', async () => {
    expect(formatBinding(keyBinding('walk')!, false)).toBe('WASD / Arrows');
    await setLanguage('fr');
    expect(formatBinding(keyBinding('walk')!, false)).toBe('ZQSD/WASD / Flèches');
    // AZERTY's Z Q S D are the keys at W A S D's places: `code` says KeyW, KeyA.
    const chord = { ...bare, repeat: false };
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) expect(startsWalking({ ...chord, code })).toBe(true);
    // The key marked W on AZERTY sits at Z's place: never a walk key.
    expect(startsWalking({ ...chord, code: 'KeyZ' })).toBe(false);
  });

  it('moves the clock with ^ and $, the two keys right of P', () => {
    // ^ is a dead key on AZERTY: its `key` is "Dead", its place still counts.
    expect(timeKeyStep({ ...bare, key: 'Dead', code: 'BracketLeft' })).toBe(-1);
    expect(timeKeyStep({ ...bare, key: '$', code: 'BracketRight' })).toBe(1);
    // AltGr+5 / AltGr+° type [ and ] on Windows AZERTY.
    expect(timeKeyStep({ key: '[', code: 'Digit5', ctrlKey: true, metaKey: false, altKey: true, altGraph: true })).toBe(-1);
  });

  it('opens the 2D plan from the key marked 2, which types é unshifted', () => {
    expect(isPlanKey({ ...bare, key: 'é', code: 'Digit2' })).toBe(true);
    expect(isPlanKey({ ...bare, key: '2', code: 'Digit2' })).toBe(true);
    expect(isPlanKey({ ...bare, key: '2', code: 'Numpad2' })).toBe(true);
    expect(isPlanKey({ ...bare, key: 'é', code: 'Digit2', ctrlKey: true })).toBe(false);
    expect(isPlanKey({ ...bare, key: 'z', code: 'KeyW' })).toBe(false);
  });
});

describe('the walk keys as the keyboard labels them', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetKeyboardLayout();
  });

  it('names the language default until the browser says, then the keyboard’s letters', async () => {
    const azerty: Record<string, string> = { KeyW: 'z', KeyA: 'q', KeyS: 's', KeyD: 'd' };
    vi.stubGlobal('navigator', { keyboard: { getLayoutMap: () => Promise.resolve({ get: (code: string) => azerty[code] }) } });
    expect(walkKeysName('en')).toBe('WASD');
    expect(walkKeysName('fr')).toBe('ZQSD/WASD');
    await learnKeyboardLayout();
    expect(walkKeysName('en')).toBe('ZQSD');
    expect(formatBinding(keyBinding('walk')!, false)).toBe('ZQSD / Arrows');
  });

  it('keeps the language default where the browser has no layout map', async () => {
    vi.stubGlobal('navigator', {});
    await learnKeyboardLayout();
    expect(walkKeysName('de')).toBe('WASD');
  });
});
