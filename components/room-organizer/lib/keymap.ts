/**
 * One key table (#932): the keys the editor's window shortcuts and the
 * walker match, and the rows the shortcut sheet and the tooltips show. The
 * handlers import their key strings from here, and a test presses every key
 * on the shortcut hook to check each one that does something is listed, so
 * the sheet can't drift from the code. Shown platform-aware: ⌘ on a Mac,
 * Ctrl elsewhere (the handlers take either).
 *
 * Keyboard layouts (#1043): a shortcut named by its letter matches
 * `event.key` (Ctrl+Z is the key marked Z, also on a German QWERTZ or a
 * Turkish Q keyboard); a key that matters by its place matches `event.code`
 * (the walker's WASD, the clock's bracket keys beside P). Labels and key
 * names follow the shown language, read when they are shown ("Strg" in
 * German, "Maj" in French; a Mac keeps ⌘). On a French AZERTY keyboard the
 * letters are by `event.key` too (Ctrl+Z is the key marked Z, `?` is
 * Shift+,), and the walker's keys by place are Z Q S D, which the French
 * sheet names beside WASD (#1048).
 *
 * Pure: no React, no DOM.
 */
import { getLanguage, t, type Lang, type MessageId } from './i18n';

/**
 * `event.key` values the editor's window shortcuts match
 * (hooks/use-keyboard-shortcuts). Letters are lower case: the hook lowers
 * the key first, so Caps Lock never disables one (#294).
 */
export const EDIT_KEYS = {
  undo: 'z',
  redo: 'y',
  duplicate: 'd',
  copy: 'c',
  paste: 'v',
  focus: 'f',
  rotate: 'r',
  lock: 'u',
  plan: '2',
  measurements: 'm',
  snap: 'g',
  signals: 'w',
  panels: 'p',
  earlier: '[',
  later: ']',
  floorUp: 'PageUp',
  floorDown: 'PageDown',
  deleteKey: 'Delete',
  backspace: 'Backspace',
  confirm: 'Enter',
  escape: 'Escape',
  tab: 'Tab',
  space: ' ',
  /** Shift+/ on most layouts: `event.key` is the character, whatever made it. */
  shortcuts: '?',
} as const;

/**
 * Arrow, Home and End for the catalogue tile grid and for roving tabs
 * (#1287). Kept out of `EDIT_KEYS`: `BOUND_CHARACTERS` is every
 * one-character value there, and these names must not become bound
 * characters.
 */
export const NAV_KEYS = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  home: 'Home',
  end: 'End',
} as const;

/**
 * A character typed in a script other than Latin: Devanagari, Cyrillic,
 * Greek, Arabic, … Combining marks and joiners (Inherited) count with it
 * (Arabic Shift+R types a lone tanween); nothing Latin or Common (digits,
 * punctuation, AZERTY's `,` and `?` on M) ever does.
 */
const OTHER_SCRIPT = /^[^\p{Script=Latin}\p{Script=Common}]+$/u;
/** A key of the letter block, by place: `KeyR`. */
const LETTER_CODE = /^Key([A-Z])$/;

interface PlacedKey {
  key: string;
  code: string;
  /** Option on a Mac, AltGr elsewhere: a symbol (Ω, π) is not a letter's place. */
  altKey?: boolean;
}

function writesOtherScript(event: PlacedKey): boolean {
  return !event.altKey && OTHER_SCRIPT.test(event.key);
}

/**
 * The key a letter shortcut compares with the lower-case letters above
 * (#1161): `event.key` lowered (Caps Lock, #294), so the key marked Z is
 * undo on QWERTY, AZERTY and QWERTZ alike. When the layout writes another
 * script there (Hindi InScript, Russian, Greek, Arabic) no letter would ever
 * match, so the key's place in the letter block stands in: the key where R
 * is rotates. A Latin character, a digit, punctuation or a named key is
 * always itself, and so is anything typed with Option or AltGr (⌘⌥Z types
 * Ω on a Mac and is not undo). An input method's composition is refused
 * before this (`ignoresKey`, `isComposingKey`).
 */
export function shortcutKey(event: PlacedKey): string {
  const key = event.key.toLowerCase();
  if (!writesOtherScript(event)) return key;
  const letter = LETTER_CODE.exec(event.code);
  return letter ? letter[1]!.toLowerCase() : key;
}

/** Where US Shift+/ makes `?`. */
const SHORTCUTS_CODE = 'Slash';

/**
 * Whether a press opens or closes the shortcut sheet (#932, #1161): the
 * character `?`, however it is typed, or Shift on the key where `/` is
 * when that types another script's letter (य़ on Hindi InScript). Callers
 * keep their own Ctrl/⌘ rules for the character.
 */
export function isShortcutsKey(event: PlacedKey & { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): boolean {
  if (event.key === EDIT_KEYS.shortcuts) return true;
  return event.shiftKey && !event.ctrlKey && !event.metaKey && event.code === SHORTCUTS_CODE && writesOtherScript(event);
}

/**
 * The placement ghost's keys (hooks/use-placement-ghost), lower case: it
 * lowers `event.key` first.
 */
export const GHOST_KEYS = {
  turn: EDIT_KEYS.rotate,
  put: EDIT_KEYS.confirm.toLowerCase(),
  putToo: EDIT_KEYS.space,
  end: EDIT_KEYS.escape.toLowerCase(),
} as const;

/**
 * The clock's keys by place (#1043): the two keys right of P, `[` `]` on a
 * US keyboard, Ü + on a German one, Ğ Ü on a Turkish Q. `[` and `]` by
 * character work too, however they are typed (AltGr+8 on QWERTZ, ⌥5 on a
 * German Mac).
 */
export const TIME_CODES = { earlier: 'BracketLeft', later: 'BracketRight' } as const;

interface TimeKeyEvent {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey?: boolean;
  /** AltGr held (Windows reports it as Ctrl+Alt). */
  altGraph?: boolean;
}

/** Keys the editor binds by character: the place-based clock keys never take one (#1043). */
const BOUND_CHARACTERS: ReadonlySet<string> = new Set(
  Object.values(EDIT_KEYS)
    .filter((key) => key.length === 1)
    .map((key) => key.toLowerCase())
);

/**
 * -1 (earlier), 1 (later) or 0: whether a key press moves the clock.
 *
 * - `[` and `]` by character, bare, or made with AltGr (Windows QWERTZ) or
 *   ⌥ on another key (⌥5 on a German Mac); never with Ctrl or ⌘ alone, and
 *   never Alt on the bracket keys themselves (US/UK Alt+[ is not the clock).
 * - By place, the two keys right of P, bare, unless that key types a
 *   character the editor binds (on Turkish F the key right of Ğ is W, the
 *   signals key).
 */
export function timeKeyStep(event: TimeKeyEvent): -1 | 0 | 1 {
  if (!event.altGraph && (event.ctrlKey || event.metaKey)) return 0;
  const onBracketKey = event.code === TIME_CODES.earlier || event.code === TIME_CODES.later;
  if (event.key === EDIT_KEYS.earlier || event.key === EDIT_KEYS.later) {
    if (event.altKey && !event.altGraph && onBracketKey) return 0;
    return event.key === EDIT_KEYS.earlier ? -1 : 1;
  }
  if (event.altKey || event.shiftKey || event.altGraph || !onBracketKey) return 0;
  if (BOUND_CHARACTERS.has(event.key.toLowerCase())) return 0;
  return event.code === TIME_CODES.earlier ? -1 : 1;
}

/**
 * The 2D plan's key (#1048): the character 2, or the key marked 2 bare. On a
 * French AZERTY keyboard that key types "é" unshifted (2 takes Shift), so
 * its place counts too; the keypad's 2 is the character.
 */
export const PLAN_CODE = 'Digit2';

export function isPlanKey(event: Pick<TimeKeyEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey'>): boolean {
  if (event.key === EDIT_KEYS.plan) return true;
  return event.code === PLAN_CODE && !event.ctrlKey && !event.metaKey && !event.altKey;
}

/** `event.code` values that walk (hooks/use-walkthrough via lib/walk-input). */
export const WALK_MOVE_CODES: readonly string[] = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
/** Held while walking: a sprint. */
export const WALK_SPRINT_CODES: readonly string[] = ['ShiftLeft', 'ShiftRight'];
/** Sits down or stands up (#463b). */
export const WALK_INTERACT_CODE = 'KeyE';

export type KeyContext = 'edit' | 'plan' | 'walk';

/**
 * One key of a chord. `Mod` is ⌘ on a Mac and Ctrl elsewhere; `Arrows` and
 * `WASD` stand for their four keys; `click` is a pointer press.
 */
export type KeyName = string;

export interface KeyBinding {
  id: string;
  /** What it does, as the sheet says it, in the shown language (read when shown). */
  readonly label: string;
  /** Alternatives, each a chord: `[['Mod', 'Y'], ['Mod', 'Shift', 'Z']]`. */
  keys: ReadonlyArray<readonly KeyName[]>;
  /** Only where a Mac's keys differ beyond ⌘ for Ctrl. */
  macKeys?: ReadonlyArray<readonly KeyName[]>;
  context: KeyContext;
}

interface KeyRow extends Omit<KeyBinding, 'label'> {
  label: MessageId;
}

const ROWS: readonly KeyRow[] = [
  { id: 'undo', label: 'keys.undo', keys: [['Mod', 'Z']], context: 'edit' },
  { id: 'redo', label: 'keys.redo', keys: [['Mod', 'Shift', 'Z'], ['Mod', 'Y']], context: 'edit' },
  { id: 'delete', label: 'keys.delete', keys: [['Delete'], ['Backspace']], context: 'edit' },
  { id: 'duplicate', label: 'keys.duplicate', keys: [['Mod', 'D']], context: 'edit' },
  { id: 'copy', label: 'keys.copy', keys: [['Mod', 'C']], context: 'edit' },
  { id: 'paste', label: 'keys.paste', keys: [['Mod', 'V']], context: 'edit' },
  { id: 'rotate', label: 'keys.rotate', keys: [['R'], ['Shift', 'R']], context: 'edit' },
  { id: 'nudge', label: 'keys.nudge', keys: [['Arrows'], ['Shift', 'Arrows']], context: 'edit' },
  { id: 'lock', label: 'keys.lock', keys: [['U']], context: 'edit' },
  { id: 'focus', label: 'keys.focus', keys: [['F']], context: 'edit' },
  { id: 'step', label: 'keys.step', keys: [['Tab'], ['Shift', 'Tab']], context: 'edit' },
  { id: 'open', label: 'keys.open', keys: [['Enter']], context: 'edit' },
  { id: 'multi', label: 'keys.multi', keys: [['Mod', 'click']], context: 'edit' },
  { id: 'escape', label: 'keys.escape', keys: [['Escape']], context: 'edit' },
  { id: 'single', label: 'keys.single', keys: [['Alt', 'click']], context: 'edit' },
  { id: 'place-keys', label: 'keys.placeKeys', keys: [['Enter']], context: 'edit' },
  { id: 'place-ghost', label: 'keys.placeGhost', keys: [['Enter'], ['Space']], context: 'edit' },
  { id: 'place-more', label: 'keys.placeMore', keys: [['Shift', 'Enter'], ['Shift', 'Space']], context: 'edit' },
  { id: 'ghost-turn', label: 'keys.ghostTurn', keys: [['R'], ['Shift', 'R']], context: 'edit' },
  { id: 'photo-leave', label: 'keys.photoLeave', keys: [['Escape']], context: 'edit' },
  { id: 'plan', label: 'keys.plan', keys: [['2']], context: 'edit' },
  { id: 'measurements', label: 'keys.measurements', keys: [['M']], context: 'edit' },
  { id: 'snap', label: 'keys.snap', keys: [['G']], context: 'edit' },
  { id: 'signals', label: 'keys.signals', keys: [['W']], context: 'edit' },
  { id: 'time', label: 'keys.time', keys: [['['], [']']], context: 'edit' },
  { id: 'floor', label: 'keys.floor', keys: [['PageUp'], ['PageDown']], context: 'edit' },
  { id: 'panels', label: 'keys.panels', keys: [['P']], context: 'edit' },
  { id: 'shortcuts', label: 'keys.shortcuts', keys: [['?']], context: 'edit' },
  { id: 'wall-free', label: 'keys.wallFree', keys: [['Shift']], context: 'plan' },
  { id: 'wall-length', label: 'keys.wallLength', keys: [['0–9']], context: 'plan' },
  { id: 'walk', label: 'keys.walk', keys: [['WASD'], ['Arrows']], context: 'walk' },
  { id: 'sprint', label: 'keys.sprint', keys: [['Shift']], context: 'walk' },
  { id: 'sit', label: 'keys.sit', keys: [['E']], context: 'walk' },
  { id: 'leave-walk', label: 'keys.leaveWalk', keys: [['Escape']], context: 'walk' },
];

/** A row with its label's message id; `KEYMAP` reads the label when shown. */
function binding({ label, ...row }: KeyRow): KeyBinding {
  return Object.defineProperty({ ...row }, 'label', { enumerable: true, get: () => t(label) }) as KeyBinding;
}

export const KEYMAP: readonly KeyBinding[] = ROWS.map(binding);

/** Each context's heading, in the shown language (read when shown). */
export const KEY_CONTEXT_TITLES: Readonly<Record<KeyContext, string>> = {
  get edit() {
    return t('keys.contextEdit');
  },
  get plan() {
    return t('keys.contextPlan');
  },
  get walk() {
    return t('keys.contextWalk');
  },
};

/** Whether the platform names Apple's keys (⌘, ⇧). */
export function isApplePlatform(platform: string | undefined, userAgent = ''): boolean {
  const name = platform ?? '';
  return /Mac|iPhone|iPad|iPod/i.test(name) || (name === '' && /Macintosh|iPhone|iPad/i.test(userAgent));
}

/**
 * A key's shown name: a symbol on a Mac where Apple prints one, else the
 * name in the shown language (a message id), else as written.
 */
const KEY_LABELS: Readonly<Record<string, { mac: string | MessageId; other: string | MessageId }>> = {
  Mod: { mac: '⌘', other: 'keys.nameCtrl' },
  Shift: { mac: '⇧', other: 'keys.nameShift' },
  Alt: { mac: '⌥', other: 'Alt' },
  Delete: { mac: 'keys.nameDelete', other: 'keys.nameDelete' },
  Backspace: { mac: '⌫', other: 'keys.nameBackspace' },
  Escape: { mac: 'Esc', other: 'Esc' },
  PageUp: { mac: 'keys.namePageUp', other: 'keys.namePageUp' },
  PageDown: { mac: 'keys.namePageDown', other: 'keys.namePageDown' },
  Enter: { mac: 'Return', other: 'keys.nameEnter' },
  Arrows: { mac: 'keys.nameArrows', other: 'keys.nameArrows' },
  Space: { mac: 'keys.nameSpace', other: 'keys.nameSpace' },
  click: { mac: 'keys.nameClick', other: 'keys.nameClick' },
};

/**
 * The walker's four keys as a language names them: by place, so French
 * (mostly AZERTY, where they are Z Q S D) names both layouts.
 */
const WALK_LETTERS: Readonly<Partial<Record<Lang, string>>> = { fr: 'ZQSD/WASD' };

function isMessageId(text: string): text is MessageId {
  return text.startsWith('keys.name');
}

const MODIFIERS: ReadonlySet<string> = new Set(['Mod', 'Shift', 'Alt']);

/** The four walk keys' letters as this keyboard prints them, once the browser has said (Chromium only). */
let layoutWalkLetters: string | null = null;
let layoutAsked: Promise<void> | null = null;

interface KeyboardLayoutSource {
  keyboard?: { getLayoutMap?: () => Promise<{ get: (code: string) => string | undefined }> };
}

/**
 * Ask the browser how the keyboard labels the walk keys' places (KeyW, KeyA,
 * KeyS, KeyD; "ZQSD" on AZERTY), so the hints name the keys under the
 * fingers. Only Chromium answers (`navigator.keyboard.getLayoutMap`); else,
 * or on an error, the language's own naming stays. Asked once.
 */
export function learnKeyboardLayout(): Promise<void> {
  if (layoutAsked) return layoutAsked;
  const source = typeof navigator === 'undefined' ? undefined : (navigator as KeyboardLayoutSource).keyboard;
  const getLayoutMap = source?.getLayoutMap?.bind(source);
  layoutAsked = getLayoutMap
    ? getLayoutMap().then(
        (map) => {
          const letters = ['KeyW', 'KeyA', 'KeyS', 'KeyD'].map((code) => map.get(code) ?? '');
          if (letters.every((letter) => /^\p{L}$/u.test(letter))) layoutWalkLetters = letters.join('').toUpperCase();
        },
        () => undefined
      )
    : Promise.resolve();
  return layoutAsked;
}

/**
 * The walk keys' shown name: the keyboard's own letters when the browser
 * told them (`learnKeyboardLayout`), else as the language names them by
 * place ("WASD", "ZQSD/WASD" in French).
 */
export function walkKeysName(lang: Lang = getLanguage()): string {
  return layoutWalkLetters ?? WALK_LETTERS[lang] ?? 'WASD';
}

/** For tests: forget what the keyboard said. */
export function resetKeyboardLayout(): void {
  layoutWalkLetters = null;
  layoutAsked = null;
}

function keyLabel(key: KeyName, mac: boolean): string {
  if (key === 'WASD') return walkKeysName();
  const label = Object.hasOwn(KEY_LABELS, key) ? KEY_LABELS[key] : undefined;
  if (!label) return key;
  const name = mac ? label.mac : label.other;
  return isMessageId(name) ? t(name) : name;
}

/** Apple writes modifiers in this order: ⌥ ⇧ ⌘ (⌃ first, unused here). */
const APPLE_MODIFIER_ORDER: readonly string[] = ['Alt', 'Shift', 'Mod'];

/**
 * A chord as the platform writes it: "Ctrl+Shift+Z" elsewhere; on a Mac the
 * modifiers in Apple's order, run together, then the key: "⇧⌘Z" (a word
 * keeps a "+": "⌘+click", "⇧+Tab").
 */
export function formatChord(chord: readonly KeyName[], mac: boolean): string {
  if (!mac) return chord.map((key) => keyLabel(key, false)).join('+');
  const modifiers = APPLE_MODIFIER_ORDER.filter((key) => chord.includes(key));
  const keys = chord.filter((key) => !MODIFIERS.has(key)).map((key) => keyLabel(key, true));
  const symbols = modifiers.map((key) => keyLabel(key, true)).join('');
  const rest = keys.join('+');
  if (symbols === '') return rest;
  if (rest === '') return symbols;
  return rest.length === 1 ? `${symbols}${rest}` : `${symbols}+${rest}`;
}

/** All of a binding's chords, " / " between them. */
export function formatBinding(binding: KeyBinding, mac: boolean): string {
  const chords = (mac ? binding.macKeys : undefined) ?? binding.keys;
  return chords.map((chord) => formatChord(chord, mac)).join(' / ');
}

export function keyBinding(id: string): KeyBinding | undefined {
  return KEYMAP.find((binding) => binding.id === id);
}

/** "Snap to grid (G)": a tooltip naming the key, from the table. */
export function withShortcut(text: string, id: string, mac: boolean): string {
  const binding = keyBinding(id);
  return binding ? `${text} (${formatBinding(binding, mac)})` : text;
}
