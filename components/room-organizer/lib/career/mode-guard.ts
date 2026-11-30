/**
 * Which mode the main save belongs to (#1036), and which mode this tab's
 * house belongs to. A switch stamps the main save with its mode; a tab whose
 * shown house belongs to another mode than the stamp (another tab switched)
 * must not save over it: its saves are refused until it adopts the other
 * tab's house or reloads. No imports of the persistence: `saveLayout` asks
 * this module.
 */
import type { AppMode } from './types';
import type { RoomLayout } from '../types';

/** The mode the main save's house belongs to: 'home' or 'game'. Absent: never switched (the stored mode's). */
export const MAIN_MODE_KEY = 'standalone-room-organizer-layout-mode';

export function parseModeStamp(raw: string | null): AppMode | null {
  return raw === 'home' || raw === 'game' ? raw : null;
}

/** The main save's stamp, or null (none, unreadable, or no storage). */
export function readModeStamp(storage?: Pick<Storage, 'getItem'> | null): AppMode | null {
  try {
    const target = storage ?? (typeof window === 'undefined' ? null : window.localStorage);
    return parseModeStamp(target?.getItem(MAIN_MODE_KEY) ?? null);
  } catch {
    return null;
  }
}

let shown: AppMode | null = null;

/** The mode of the house this tab shows: set at hydration, by a switch, and when another tab's house is adopted. */
export function setShownMode(mode: AppMode | null): void {
  shown = mode;
}

export function getShownMode(): AppMode | null {
  return shown;
}

/**
 * True when the main save belongs to another mode than the house this tab
 * shows: another tab switched modes, so a save from here would put this
 * mode's house under the other mode's stamp.
 */
export function saveBelongsElsewhere(storage?: Pick<Storage, 'getItem'> | null): boolean {
  if (shown === null) return false;
  const stamp = readModeStamp(storage);
  return stamp !== null && stamp !== shown;
}

export type SaveFlushOutcome = 'saved' | 'newer' | 'failed';
let flusher: (() => SaveFlushOutcome) | null = null;

/** The persistence registers its flush, so a switch can save a pending edit first. */
export function registerSaveFlush(flush: (() => SaveFlushOutcome) | null): void {
  flusher = flush;
}

/** Save an edit still in the debounce window; 'saved' when nothing was pending or no editor is mounted. */
export function flushPendingSave(): SaveFlushOutcome {
  return flusher ? flusher() : 'saved';
}

/** The stored mode choice's `mode` alone (the full record is app-mode.ts's), or null. */
export function readStoredModeChoice(storage?: Pick<Storage, 'getItem'> | null): AppMode | null {
  try {
    const target = storage ?? (typeof window === 'undefined' ? null : window.localStorage);
    const raw = target?.getItem('standalone-room-organizer-app-mode') ?? null;
    if (raw === null) return null;
    const value: unknown = JSON.parse(raw);
    const mode = typeof value === 'object' && value !== null ? (value as { mode?: unknown }).mode : null;
    return mode === 'home' || mode === 'game' ? mode : null;
  } catch {
    return null;
  }
}

let settledSetter: ((layout: RoomLayout) => void) | null = null;

/**
 * The persistence registers how to mark a layout as the one the editor
 * survived: a crash flush writes only that one (#568). A switch marks the
 * incoming house at once, so a crash before it draws can never flush the
 * outgoing house under the new stamp.
 */
export function registerSettledSetter(setter: ((layout: RoomLayout) => void) | null): void {
  settledSetter = setter;
}

export function noteSwitchedHouse(layout: RoomLayout): void {
  settledSetter?.(layout);
}

/** Tests only. */
export function resetModeGuardForTests(): void {
  shown = null;
  flusher = null;
  settledSetter = null;
}
