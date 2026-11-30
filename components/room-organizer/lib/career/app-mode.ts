/**
 * Game or Home builder (#1036): which app the player chose, and whether game
 * mode shows every tool anyway (#1028). One validated storage key, never part
 * of a house. A share-link tour reads the mode but never writes it.
 *
 * Players from before the choice existed (a house of their own, or a start
 * chooser already answered) are in 'home' without anything being written:
 * nothing changes for them until they choose.
 */
import { parseLayoutJson } from '../persistence';
import { isUntouched } from '../restore-point';
import { safeGetItem, safeSetItem } from '../safe-storage';
import { STORAGE_KEY as HOUSE_KEY } from '../saved-house';
import { isTourSession } from '../tour-session';
import type { AppMode } from './types';

export const APP_MODE_KEY = 'standalone-room-organizer-app-mode';
/** The start chooser's flag (welcome-banner.tsx): an answered chooser is an existing player. */
const WELCOME_KEY = 'standalone-room-organizer-welcome-dismissed';

export interface StoredAppMode {
  readonly mode: AppMode;
  /** Game mode shows the professional tools too (#1028). */
  readonly allTools?: true;
}

/** The stored record, or null when absent or not one (anything else is ignored, never trusted). */
export function parseStoredAppMode(raw: string | null): StoredAppMode | null {
  if (raw === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (record.mode !== 'home' && record.mode !== 'game') return null;
  return record.allTools === true ? { mode: record.mode, allTools: true } : { mode: record.mode };
}

/**
 * Whether this browser belongs to a player from before the choice: a house
 * with work in it (an unreadable save counts), or a start chooser answered.
 */
export function isExistingPlayer(welcomeDismissed: string | null, savedHouse: string | null): boolean {
  if (welcomeDismissed === '1') return true;
  if (savedHouse === null) return false;
  const house = parseLayoutJson(savedHouse);
  return house === null || !isUntouched(house);
}

/** What the mode is, from storage: the stored choice, else 'home' for an existing player, else null. */
export function readAppMode(storage?: Storage): StoredAppMode | null {
  const stored = parseStoredAppMode(safeGetItem(APP_MODE_KEY, storage));
  if (stored) return stored;
  return isExistingPlayer(safeGetItem(WELCOME_KEY, storage), safeGetItem(HOUSE_KEY, storage)) ? { mode: 'home' } : null;
}

const listeners = new Set<() => void>();
/** Read once and kept: `getAppMode` runs on every render through useSyncExternalStore. */
let cached: { value: StoredAppMode | null } | null = null;
/** A tour's choice: shown for the page, never stored. */
let tourChoice: StoredAppMode | null = null;
let watchingStorage = false;

function current(): StoredAppMode | null {
  if (tourChoice) return tourChoice;
  if (cached === null) cached = { value: typeof window === 'undefined' ? null : readAppMode() };
  return cached.value;
}

function emit(): void {
  for (const listener of [...listeners]) listener();
}

function onStorage(event: StorageEvent): void {
  // Another tab chose (or the key was cleared).
  if (event.key !== APP_MODE_KEY && event.key !== null) return;
  cached = null;
  emit();
}

/** The chosen mode, or null on a first visit with no house. Never writes. */
export function getAppMode(): AppMode | null {
  return current()?.mode ?? null;
}

/** Game mode shows every tool anyway (#1028); always true outside game mode. */
export function getShowAllTools(): boolean {
  const stored = current();
  return stored?.mode !== 'game' || stored.allTools === true;
}

function store(next: StoredAppMode): boolean {
  const before = current();
  if (before?.mode === next.mode && before.allTools === next.allTools) return true;
  if (isTourSession()) {
    // A tour writes nothing (#722): the choice lasts for the page.
    tourChoice = next;
    emit();
    return true;
  }
  const ok = safeSetItem(APP_MODE_KEY, JSON.stringify(next));
  cached = { value: next };
  emit();
  return ok;
}

/** Choose the mode; "show every tool" is kept with it. False when storage refused (the choice still shows). */
export function setAppMode(mode: AppMode): boolean {
  const before = current();
  return store(before?.allTools ? { mode, allTools: true } : { mode });
}

/** Game mode's "show every tool anyway" switch (#1028). Choosing it picks game mode if none was chosen. */
export function setShowAllTools(on: boolean): boolean {
  const mode = current()?.mode ?? 'game';
  return store(on ? { mode, allTools: true } : { mode });
}

/** Subscribe to mode changes, other tabs' too. */
export function subscribeAppMode(listener: () => void): () => void {
  listeners.add(listener);
  if (!watchingStorage && typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
    watchingStorage = true;
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && watchingStorage) {
      window.removeEventListener('storage', onStorage);
      watchingStorage = false;
    }
  };
}

/** Tests only: read storage again on the next call. */
export function resetAppModeForTests(): void {
  cached = null;
  tourChoice = null;
}
