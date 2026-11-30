/**
 * Which mode the main save belongs to (#1036), and which mode this tab's
 * house belongs to. A switch stamps the main save with its mode; a tab whose
 * shown house belongs to another mode than the stamp (another tab switched)
 * must not save over it: its saves are refused until it adopts the other
 * tab's house or reloads. No imports of the persistence: `saveLayout` asks
 * this module.
 */
import type { AppMode } from './types';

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

/** Tests only. */
export function resetModeGuardForTests(): void {
  shown = null;
  flusher = null;
}
