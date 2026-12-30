/**
 * In-app replacements for the native `alert` / `prompt` dialogs (#374).
 *
 * Hooks and panels that report an outcome (an export failed, a share link
 * was copied) or ask for a name (a zone just drawn on the plan) publish here;
 * one host component renders each channel. Plain module-level channels keep
 * the callers free of context plumbing — several of them are hooks outside
 * any provider, or effects that run long after the click.
 */

import { ENGLISH, t } from './i18n';
import { itemLabel } from './i18n/names';

export type NoticeTone = 'info' | 'success' | 'error';

export interface Notice {
  id: number;
  message: string;
  tone: NoticeTone;
  /**
   * Text the user still has to copy by hand — the share link when the
   * clipboard refused it. A notice that carries one stays until dismissed.
   */
  copyText?: string;
  /** A button on the notice, such as "Undo" after a removal (#651). */
  action?: NoticeAction;
  /** A single-slot host keeps only the newest notice of a slot (#704). */
  slot?: string;
}

/**
 * The one button a notice may carry. `run` is called once, on the click,
 * and the notice then closes. It must check that it still applies: the
 * notice can outlive the state it was raised for. With `keepOpen`, `run`
 * resolves true when the notice has done its job; otherwise it stays, and
 * the button can be pressed again.
 */
export type NoticeAction =
  | { label: string; name?: string; keepOpen?: false; run(): void }
  | { label: string; name?: string; keepOpen: true; run(): Promise<boolean> };

/** The button's accessible name, for `NoticeAction.name` to override. */
export function noticeActionName(notice: Notice): string | undefined {
  const { action } = notice;
  return action && (action.name ?? `${action.label}: ${notice.message}`);
}

export interface NoticeOptions {
  copyText?: string;
  action?: NoticeAction;
  slot?: string;
}

type Listener<T> = (value: T) => void;

export interface Channel<T> {
  emit(value: T): void;
  /** Returns the unsubscribe function. */
  subscribe(listener: Listener<T>): () => void;
}

export function createChannel<T>(): Channel<T> {
  const listeners = new Set<Listener<T>>();
  return {
    emit(value) {
      for (const listener of [...listeners]) listener(value);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const notices = createChannel<Notice>();
let nextNoticeId = 1;

/** Show a non-blocking status message in the editor. */
export function notify(message: string, tone: NoticeTone = 'info', options: NoticeOptions = {}): Notice {
  const notice: Notice = {
    id: nextNoticeId++,
    message,
    tone,
    ...(options.copyText !== undefined ? { copyText: options.copyText } : {}),
    ...(options.action !== undefined ? { action: options.action } : {}),
    ...(options.slot !== undefined ? { slot: options.slot } : {}),
  };
  notices.emit(notice);
  return notice;
}

export function subscribeNotices(listener: Listener<Notice>): () => void {
  return notices.subscribe(listener);
}

/**
 * How long a notice stays up; errors, copy-by-hand links and notices with a
 * button linger. The host also pauses the countdown while the pointer or the
 * keyboard focus is on a notice with a button, so it never closes under the
 * user's hand.
 */
export function noticeDuration(notice: Notice): number | null {
  if (notice.copyText !== undefined) return null;
  return notice.tone === 'error' || notice.action !== undefined ? 7000 : 4000;
}

/** Plays a sound cue; the editor's `playCue`, which honours the mute switch. */
export type RefusedCue = (cue: 'refused') => void;

/**
 * A refused edit (#588, #642): the `refused` cue and an error notice that
 * says why. Every refusal a click can meet goes through here, so none is
 * silent and none plays its cue twice.
 */
export function notifyRefused(message: string, playCue: RefusedCue): Notice {
  playCue('refused');
  return notify(message, 'error');
}

/** How long a refusal's notice is up (`noticeDuration`): a repeat inside it stacks a copy. */
const REFUSAL_SHOWN_MS = 7000;

let lastRefusal: { message: string; at: number } | null = null;

/**
 * `notifyRefused` for what can repeat, a held key or a run of tries (#635):
 * every try gets the cue, and no copy of a notice still on screen is raised.
 */
export function notifyRefusedOnce(message: string, playCue: RefusedCue, now: number = performance.now()): void {
  if (lastRefusal?.message === message && now - lastRefusal.at < REFUSAL_SHOWN_MS) {
    playCue('refused');
    return;
  }
  lastRefusal = { message, at: now };
  notifyRefused(message, playCue);
}

/** The line under a locked item's actions: why Rotate and Centre are off. A phone has no U key (#635). */
export function lockedNote(touch: boolean): string {
  return t(touch ? 'editor.lockedNoteTouch' : 'editor.lockedNotePointer');
}

/** The notice when a key or drag meets a locked item, or `count` of them (#635). */
export function lockedMessage(subject: string | number, touch: boolean): string {
  if (typeof subject === 'number') return t(touch ? 'editor.lockedManyTouch' : 'editor.lockedManyPointer', { count: subject });
  return t(touch ? 'editor.lockedOneTouch' : 'editor.lockedOnePointer', { item: subject });
}

/** What a removal toast says: the item's name, or how many went. */
export function removedMessage(names: readonly string[], from?: string): string {
  if (names.length === 1) {
    const item = names[0] ?? t('editor.removedUnnamed');
    return from === undefined ? t('editor.removedOne', { item }) : t('editor.removedOneFrom', { item, floor: from });
  }
  const count = names.length;
  return from === undefined ? t('editor.removedMany', { count }) : t('editor.removedManyFrom', { count, floor: from });
}

/**
 * What taking down one wall, or all of them, says when the doors, windows or
 * decor on it went too (#740); null when nothing went with it.
 */
export function wallsGoneMessage(names: readonly string[], walls: 'one' | 'all'): string | null {
  if (names.length === 0) return null;
  if (names.length === 1) return t(walls === 'one' ? 'editor.wallGoneWithOne' : 'editor.wallsGoneWithOne', { item: names[0]! });
  return t(walls === 'one' ? 'editor.wallGoneWithMany' : 'editor.wallsGoneWithMany', { count: names.length });
}

/** Names of the items in `before` that `after` no longer holds, as shown (`itemLabel` when the type is known). */
export function removedNames(
  before: readonly { id: string; name: string; type?: string }[],
  after: readonly { id: string }[]
): string[] {
  const kept = new Set(after.map((item) => item.id));
  return before
    .filter((item) => !kept.has(item.id))
    .map((item) => (item.type === undefined ? item.name : itemLabel({ type: item.type, name: item.name })));
}

/** Said when a notice's Undo no longer applies: the house moved on (English; the notice says it in the language shown). */
export const UNDO_STALE_MESSAGE: string = ENGLISH.editor.undoStale;

/** Each Undo notice makes the one before it stale (#704). */
const UNDO_NOTICE_SLOT = 'undo';

let undoNotices = 0;
let newestUndo: Notice | null = null;

/**
 * How many Undo notices this page has raised. Read only: what an Undo would
 * put back (a deleted saved house, say) lives in its caller, where the
 * clean-up of stored images and models (#1269) can't read it.
 */
export function undoNoticesRaised(): number {
  return undoNotices;
}

/**
 * The Undo notice raised last, or null before the first. A caller that reads
 * it on both sides of an edit knows whether the edit raised one, and can hand
 * the keyboard to its button (`focusNoticeAction`).
 */
export function newestUndoNotice(): Notice | null {
  return newestUndo;
}

/**
 * "Removed Sofa · Undo" (#651): an info notice whose button undoes the edit
 * that raised it. `current` reads the state the edit left; the button only
 * undoes while that state is still the one on screen, so it can never undo
 * a later, unrelated edit. Otherwise it points to the toolbar's Undo.
 */
export function notifyWithUndo(message: string, history: { current(): unknown; undo(): void }): Notice {
  const after = history.current();
  undoNotices += 1;
  const notice = notify(message, 'info', {
    slot: UNDO_NOTICE_SLOT,
    action: {
      label: t('editor.undoButton'),
      run() {
        if (Object.is(history.current(), after)) history.undo();
        else notify(t('editor.undoStale'), 'info');
      },
    },
  });
  newestUndo = notice;
  return notice;
}

const zoneNameRequests = createChannel<string>();

/**
 * A zone was just drawn on the plan under a default name: ask for a better
 * one inline, without blocking the editor.
 */
export function requestZoneName(zoneId: string): void {
  zoneNameRequests.emit(zoneId);
}

export function subscribeZoneNameRequests(listener: Listener<string>): () => void {
  return zoneNameRequests.subscribe(listener);
}
