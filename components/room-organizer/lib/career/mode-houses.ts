/**
 * Each mode keeps its own house (#1036). The main save holds the shown mode's
 * house and is stamped with that mode (`MAIN_MODE_KEY`); the other mode's
 * house waits in its own key.
 *
 * A switch is one transaction, all of it written before the screen changes
 * (`commitModeSwitch`): the outgoing house is parked, the stamp turns, the
 * incoming house is written as the main save, then the mode is stored. Any
 * refused write rolls back what was written, so the mode and both houses stay
 * as they were. Every order of interruption leaves storage that
 * `reconcileModeSave` (run before the saved house opens) puts right: a stamp
 * that disagrees with the mode means the switch didn't finish.
 *
 * Writers yield to restore points (`setItemEvictingSnapshots`); nothing here
 * deletes a house unless the same content is stored elsewhere.
 */
import { keepHouseAside, parseLayoutJson, saveLayout, sameLayoutContent, type RawStore, type SaveFailureReason } from '../persistence';
import { comparablePlanImage, compactPlanImage } from '../plan-image-ref';
import { localStorageOrNull, STORAGE_KEY as HOUSE_KEY } from '../saved-house';
import { classifyStorageError, type StorageErrorKind } from '../storage-errors';
import { setItemEvictingSnapshots } from '../version-history';
import { APP_MODE_KEY, readAppMode, readStoredAppMode, refreshAppMode } from './app-mode';
import { getShownMode, MAIN_MODE_KEY, readModeStamp, setShownMode } from './mode-guard';
import type { AppMode } from './types';
import type { RoomLayout } from '../types';

export const PARKED_HOUSE_KEY_PREFIX = 'standalone-room-organizer-mode-house-';

export const APP_MODES: readonly AppMode[] = ['home', 'game'];

export function parkedHouseKey(mode: AppMode): string {
  return `${PARKED_HOUSE_KEY_PREFIX}${mode}`;
}

function otherMode(mode: AppMode): AppMode {
  return mode === 'game' ? 'home' : 'game';
}

function target(storage?: RawStore): RawStore | null {
  return storage ?? localStorageOrNull();
}

function readRaw(key: string, storage?: RawStore): string | null {
  try {
    return target(storage)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Put `raw` back under `key` (null: remove it). False when storage refused. */
function restore(store: RawStore, key: string, raw: string | null): boolean {
  try {
    if (raw === null) store.removeItem(key);
    else store.setItem(key, raw);
    return true;
  } catch {
    return false;
  }
}

/** One form for comparing stored houses: through the schema, an image by ref or inline alike. */
function sameHouse(a: RoomLayout, b: RoomLayout): boolean {
  const normalised = (layout: RoomLayout) => comparablePlanImage(parseLayoutJson(JSON.stringify(layout)) ?? layout);
  return sameLayoutContent(normalised(a), normalised(b));
}

/** Keep `layout` as `mode`'s house. Null when it was written, else why not. */
export function parkHouse(mode: AppMode, layout: RoomLayout, storage?: RawStore): StorageErrorKind | null {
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

/** `mode`'s parked house, through the schema; null when none (or unreadable). */
export function readParkedHouse(mode: AppMode, storage?: RawStore): RoomLayout | null {
  const raw = readRaw(parkedHouseKey(mode), storage);
  return raw === null ? null : parseLayoutJson(raw);
}

/** Whether `mode` has anything parked, readable or not. */
export function hasParkedHouse(mode: AppMode, storage?: RawStore): boolean {
  return readRaw(parkedHouseKey(mode), storage) !== null;
}

/** Why a switch changed nothing. `otherTab`: the save belongs to another mode than this tab's house. */
export type SwitchRefusal = SaveFailureReason | 'otherTab';

export type SwitchOutcome = { ok: true } | { ok: false; reason: SwitchRefusal };

/**
 * Switch `from` → `to` in storage: `outgoing` is the house on screen (its
 * pending edits already flushed), `incoming` the house to open (with its id).
 * A main save that holds something else than `outgoing` (another tab saved
 * since) is first kept aside as a recovered copy, never parked under the
 * wrong mode. On a refusal nothing changed.
 */
export function commitModeSwitch(
  from: AppMode,
  to: AppMode,
  outgoing: RoomLayout,
  incoming: RoomLayout,
  storage?: RawStore
): SwitchOutcome {
  const store = target(storage);
  if (!store) return { ok: false, reason: 'blocked' };
  const stamp = readModeStamp(store);
  if (stamp !== null && stamp !== from) return { ok: false, reason: 'otherTab' };
  const shown = getShownMode();
  if (shown !== null && shown !== from) return { ok: false, reason: 'otherTab' };

  const mainRaw = readRaw(HOUSE_KEY, store);
  const stampRaw = readRaw(MAIN_MODE_KEY, store);
  // Leaving the mode whose copy was kept: parking overwrites that copy anyway.
  if (copyKeptUntilSaved === from) copyKeptUntilSaved = null;
  const parkedFromRaw = readRaw(parkedHouseKey(from), store);
  const parkedToRaw = readRaw(parkedHouseKey(to), store);

  // The save isn't the house on screen (another tab's version): kept as a recovered copy first.
  if (mainRaw !== null) {
    const main = parseLayoutJson(mainRaw);
    if (main === null || !sameHouse(main, outgoing)) {
      const kept = keepHouseAside(mainRaw, store);
      if (kept !== 'kept' && kept !== 'nothing') return { ok: false, reason: kept };
    }
  }

  // 1. The outgoing house, parked.
  const parked = parkHouse(from, outgoing, store);
  if (parked !== null) {
    restore(store, parkedHouseKey(from), parkedFromRaw);
    return { ok: false, reason: parked };
  }
  // 2. The stamp turns: from here on, an interrupted switch is finished or undone by `reconcileModeSave`.
  if (!restore(store, MAIN_MODE_KEY, to)) {
    restore(store, parkedHouseKey(from), parkedFromRaw);
    return { ok: false, reason: 'quota' };
  }
  // 3. The incoming house, as the main save.
  setShownMode(to);
  const saved = saveLayout(incoming, store);
  if (!saved.ok) {
    setShownMode(shown);
    restore(store, MAIN_MODE_KEY, stampRaw);
    restore(store, parkedHouseKey(from), parkedFromRaw);
    return { ok: false, reason: saved.reason };
  }
  // 4. The mode.
  const modeRaw = readRaw(APP_MODE_KEY, store);
  const allTools = readAppMode(store)?.allTools === true;
  if (!restore(store, APP_MODE_KEY, JSON.stringify(allTools ? { mode: to, allTools: true } : { mode: to }))) {
    // Undone in order: the main save first; the stamp only once the save is back.
    setShownMode(shown);
    if (mainRaw !== null && restore(store, HOUSE_KEY, mainRaw)) restore(store, MAIN_MODE_KEY, stampRaw);
    restore(store, APP_MODE_KEY, modeRaw);
    // A parked copy stays where the save couldn't be put back: reconcile finds it.
    if (readRaw(HOUSE_KEY, store) === mainRaw) restore(store, parkedHouseKey(from), parkedFromRaw);
    return { ok: false, reason: 'quota' };
  }
  refreshAppMode();
  // 5. The incoming house's parked copy stays until this tab's first save
  // after the switch has landed (`dropSwitchedCopy`): a belt beside the save.
  copyKeptUntilSaved = parkedToRaw !== null ? to : null;
  return { ok: true };
}

/** The mode whose parked copy waits for the first save after a switch, if any. */
let copyKeptUntilSaved: AppMode | null = null;

/**
 * After a save of this tab landed (`savedJson`, what it wrote): the switched-to
 * mode's parked copy goes once the save is read back as exactly that, under
 * that mode's stamp. Returns whether it was dropped.
 */
export function dropSwitchedCopy(savedJson: string, storage?: RawStore): boolean {
  const mode = copyKeptUntilSaved;
  const store = target(storage);
  if (mode === null || !store) return false;
  if (readRaw(HOUSE_KEY, store) !== savedJson || readModeStamp(store) !== mode) return false;
  if (!restore(store, parkedHouseKey(mode), null)) return false;
  copyKeptUntilSaved = null;
  return true;
}

/** Tests only. */
export function resetModeHousesForTests(): void {
  copyKeptUntilSaved = null;
}

/**
 * Before the saved house opens: make the main save the stored mode's house.
 * A stamp that disagrees with the mode is a switch that didn't finish (or
 * another tab's): the save goes back under its stamp's mode and the mode's
 * parked house becomes the save. With no parked house for the mode, the mode
 * follows the save instead. Returns the mode of the house that will open.
 */
export function reconcileModeSave(storage?: RawStore): AppMode {
  const store = target(storage);
  const stamp = readModeStamp(store);
  const settle = (shown: AppMode): AppMode => {
    setShownMode(shown);
    return shown;
  };
  if (!store || stamp === null) return settle(readAppMode(store ?? undefined)?.mode ?? 'home');
  const mode = readStoredAppMode(store)?.mode ?? null;

  // No mode stored beside a stamped save: the mode follows the save.
  if (mode === null || mode === stamp) {
    if (mode === null) {
      restore(store, APP_MODE_KEY, JSON.stringify({ mode: stamp }));
      refreshAppMode();
    }
    return settle(stamp);
  }

  const mainRaw = readRaw(HOUSE_KEY, store);
  const main = mainRaw === null ? null : parseLayoutJson(mainRaw);
  const parkedRaw = readRaw(parkedHouseKey(mode), store);
  const parked = parkedRaw === null ? null : parseLayoutJson(parkedRaw);

  // Interrupted right after the stamp turned: the save is still the mode's house.
  if (main !== null && parked !== null && sameHouse(main, parked)) {
    if (restore(store, MAIN_MODE_KEY, mode)) restore(store, parkedHouseKey(mode), null);
    return settle(mode);
  }
  // No house kept for the mode: the mode follows the save.
  const followSave = (): AppMode => {
    const allTools = readAppMode(store)?.allTools === true;
    restore(store, APP_MODE_KEY, JSON.stringify(allTools ? { mode: stamp, allTools: true } : { mode: stamp }));
    refreshAppMode();
    return settle(stamp);
  };
  if (parked === null || parkedRaw === null) return followSave();

  // The save goes back under its own mode (a different copy there is kept aside first)…
  const stampParkedRaw = readRaw(parkedHouseKey(stamp), store);
  if (mainRaw !== null) {
    const stampParked = stampParkedRaw === null ? null : parseLayoutJson(stampParkedRaw);
    if (stampParkedRaw !== null && (stampParked === null || main === null || !sameHouse(stampParked, main))) {
      const kept = keepHouseAside(stampParkedRaw, store);
      if (kept !== 'kept' && kept !== 'nothing') return followSave();
    }
    try {
      setItemEvictingSnapshots(store, parkedHouseKey(stamp), mainRaw);
    } catch {
      restore(store, parkedHouseKey(stamp), stampParkedRaw);
      return followSave();
    }
  }
  // …and the mode's house becomes the save.
  try {
    setItemEvictingSnapshots(store, HOUSE_KEY, parkedRaw, { evictKept: true });
  } catch {
    restore(store, parkedHouseKey(stamp), stampParkedRaw);
    return followSave();
  }
  if (!restore(store, MAIN_MODE_KEY, mode)) {
    // The stamp couldn't turn: put the save back, so stamp and save agree.
    if (mainRaw !== null) restore(store, HOUSE_KEY, mainRaw);
    return settle(stamp);
  }
  restore(store, parkedHouseKey(mode), null);
  return settle(mode);
}

/**
 * Drop the shown mode's parked copy once the main save holds that very
 * house (same content). An unreadable copy, or one the save doesn't match,
 * is kept. Returns whether it was dropped.
 */
export function settleParkedHouse(shown: AppMode, storage?: RawStore): boolean {
  const store = target(storage);
  if (!store) return false;
  // Kept on purpose until the first save after a switch.
  if (copyKeptUntilSaved === shown) return false;
  if (readModeStamp(store) !== null && readModeStamp(store) !== shown) return false;
  const parked = readParkedHouse(shown, store);
  if (parked === null) return false;
  const mainRaw = readRaw(HOUSE_KEY, store);
  const main = mainRaw === null ? null : parseLayoutJson(mainRaw);
  if (main === null || !sameHouse(main, parked)) return false;
  return restore(store, parkedHouseKey(shown), null);
}

/** The house the other mode keeps, for a backup: as stored, when it opens. */
export function storedModeHouses(storage?: RawStore): { mode: AppMode; layout: unknown }[] {
  const out: { mode: AppMode; layout: unknown }[] = [];
  for (const mode of APP_MODES) {
    const raw = readRaw(parkedHouseKey(mode), storage);
    if (raw === null || parseLayoutJson(raw) === null) continue;
    out.push({ mode, layout: JSON.parse(raw) as unknown });
  }
  return out;
}

export { otherMode };
