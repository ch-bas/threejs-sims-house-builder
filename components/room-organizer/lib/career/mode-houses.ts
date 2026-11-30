/**
 * Each mode keeps its own house (#1036): switching parks the house on screen
 * under the mode it belongs to and opens the other mode's house, so the free
 * build and the career job never overwrite each other. The main save always
 * holds the shown mode's house; a parked one waits in its own key.
 *
 * Data safety: the parked copy writes through `setItemEvictingSnapshots`
 * (restore points give way first, kept versions never), and a refused write
 * stops the switch before anything changes. A parked copy of the shown mode
 * is a leftover once the main save holds that house; `settleParkedHouse`
 * drops it only then, so a tab closed mid-switch loses nothing.
 */
import { parseLayoutJson, sameLayoutContent } from '../persistence';
import { compactPlanImage } from '../plan-image-ref';
import { localStorageOrNull, STORAGE_KEY as HOUSE_KEY } from '../saved-house';
import { classifyStorageError, type StorageErrorKind } from '../storage-errors';
import { setItemEvictingSnapshots, type VersionHistoryStore } from '../version-history';
import type { AppMode } from './types';
import type { RoomLayout } from '../types';

export const PARKED_HOUSE_KEY_PREFIX = 'standalone-room-organizer-mode-house-';

export function parkedHouseKey(mode: AppMode): string {
  return `${PARKED_HOUSE_KEY_PREFIX}${mode}`;
}

function target(storage?: VersionHistoryStore): VersionHistoryStore | null {
  return storage ?? localStorageOrNull();
}

/** Keep `layout` as `mode`'s house. Null when it was written, else why not. */
export function parkHouse(mode: AppMode, layout: RoomLayout, storage?: VersionHistoryStore): StorageErrorKind | null {
  const store = target(storage);
  if (!store) return 'blocked';
  try {
    // As the main save writes it: an image already in the image store by its ref (#936).
    setItemEvictingSnapshots(store, parkedHouseKey(mode), JSON.stringify(compactPlanImage(layout)));
    return null;
  } catch (error) {
    return classifyStorageError(error);
  }
}

function readRaw(key: string, storage?: VersionHistoryStore): string | null {
  try {
    return target(storage)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** `mode`'s parked house, through the schema; null when none (or unreadable). */
export function readParkedHouse(mode: AppMode, storage?: VersionHistoryStore): RoomLayout | null {
  const raw = readRaw(parkedHouseKey(mode), storage);
  return raw === null ? null : parseLayoutJson(raw);
}

/** Whether `mode` has anything parked, readable or not. */
export function hasParkedHouse(mode: AppMode, storage?: VersionHistoryStore): boolean {
  return readRaw(parkedHouseKey(mode), storage) !== null;
}

/**
 * Drop the shown mode's parked copy once the main save holds that house:
 * the same content, or the same id while the other mode's parked house is
 * a different one (so a main save still holding the outgoing house never
 * passes). An unreadable parked copy is kept. Returns whether it was dropped.
 */
export function settleParkedHouse(shown: AppMode, storage?: VersionHistoryStore): boolean {
  const key = parkedHouseKey(shown);
  const parked = readParkedHouse(shown, storage);
  if (parked === null) return false;
  const mainRaw = readRaw(HOUSE_KEY, storage);
  const main = mainRaw === null ? null : parseLayoutJson(mainRaw);
  if (main === null) return false;
  const other = readParkedHouse(shown === 'game' ? 'home' : 'game', storage);
  const sameHouse =
    sameLayoutContent(main, parked) ||
    (main.id !== undefined && main.id === parked.id && (other === null || other.id !== main.id));
  if (!sameHouse) return false;
  const store = target(storage);
  if (!store?.removeItem) return false;
  try {
    store.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
