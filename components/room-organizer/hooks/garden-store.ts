/**
 * What the garden wants now (#1121, #1122), and the garden's living state
 * beside the house (lib/garden-care): its clock, and per plant the day it
 * was planted, watered and picked. A module store: the scene's season
 * effect sets the season, `useGardenLife` keeps the plants in step with the
 * house and runs the clock, the walk asks before it offers a chore and
 * reports one done, and the furniture effect reads the plants' looks.
 *
 * Never house data: no undo entry, no autosave, nothing edited in EXPLORE
 * or a tour. Kept in its own storage key per house id (the last eight
 * houses), written a little after a change and on pagehide; a tour keeps
 * it in memory only.
 */

import {
  type GardenCare, advanceGarden, isRipe, isThirsty, parseGardens, pickPlant, plantLook, reconcileGarden, serialiseGardens, waterPlant,
} from '../lib/garden-care';
import { safeGetItem, safeSetItem } from '../lib/safe-storage';
import { isTourSession } from '../lib/tour-session';
import type { NeedSpot } from '../lib/npc-needs';
import type { GardenLook, Season } from '../lib/seasons';
import type { FurnitureItem } from '../lib/types';

export const GARDEN_STORAGE_KEY = 'standalone-room-organizer-garden';
/** How long after a change the gardens are written (ms). */
const SAVE_DELAY = 3000;

let season: Season | null = null;
let houseId: string | null = null;
let care: GardenCare | null = null;
/** Item id → type, for the looks and the chores. */
let types = new Map<string, string>();
let gardens: Map<string, GardenCare> | null = null;
let looks: ReadonlyMap<string, GardenLook> = new Map();
let looksKey = '';
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

/** The house's season, as the scene shows it; null with none (no site, the device switch off). */
export function setGardenSeason(next: Season | null): void {
  season = next;
}

/** The season the scene shows now, for what is built outside the furniture effect (the placement ghost). */
export function gardenSeason(): Season | null {
  return season;
}

function storedGardens(): Map<string, GardenCare> {
  gardens ??= isTourSession() ? new Map() : parseGardens(safeGetItem(GARDEN_STORAGE_KEY));
  return gardens;
}

function flush(): void {
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = null;
  if (!gardens || isTourSession()) return;
  // A small key: when the quota refuses it, the garden is simply not kept.
  safeSetItem(GARDEN_STORAGE_KEY, serialiseGardens(gardens));
}

function commit(next: GardenCare): void {
  if (next === care || houseId === null) return;
  care = next;
  const kept = storedGardens();
  kept.delete(houseId);
  kept.set(houseId, next);
  saveTimer ??= setTimeout(flush, SAVE_DELAY);
  refreshLooks();
}

function refreshLooks(): void {
  const next = new Map<string, GardenLook>();
  if (care) {
    for (const [id, plant] of care.plants) {
      const type = types.get(id);
      const look = type ? plantLook(plant, type, care.day) : null;
      if (look) next.set(id, look);
    }
  }
  const key = JSON.stringify([...next]);
  if (key === looksKey) return;
  looksKey = key;
  looks = next;
  for (const listener of [...listeners]) listener();
}

/** Keep the house's garden in step with its items (any storey): new plants are planted now. */
export function syncGarden(id: string | undefined, items: readonly Pick<FurnitureItem, 'id' | 'type'>[]): void {
  if (!id) return;
  if (id !== houseId) {
    houseId = id;
    care = storedGardens().get(id) ?? null;
  }
  types = new Map(items.map((item) => [item.id, item.type]));
  const next = reconcileGarden(care, items);
  if (next === care) refreshLooks();
  else commit(next);
}

/** The garden's clock moves on `days` (rain waters the beds). */
export function advanceGardenClock(days: number, raining: boolean): void {
  if (care) commit(advanceGarden(care, days, raining));
}

/** Whether a chore spot is wanted now: the snowman in winter, a thirsty bed, a ripe crop. */
export function gardenChoreWanted(spot: Pick<NeedSpot, 'care' | 'itemId' | 'itemType'>): boolean {
  if (spot.care === 'snowman') return season === 'winter';
  const plant = care?.plants.get(spot.itemId);
  if (!care || !plant) return false;
  if (spot.care === 'water') return isThirsty(plant, spot.itemType, care.day);
  if (spot.care === 'harvest') return isRipe(plant, spot.itemType, care.day);
  return false;
}

/** A walker did the chore at `spot`: the bed is watered, the crop picked. */
export function gardenChoreDone(spot: Pick<NeedSpot, 'care' | 'itemId'>): void {
  if (!care) return;
  if (spot.care === 'water') commit(waterPlant(care, spot.itemId));
  else if (spot.care === 'harvest') commit(pickPlant(care, spot.itemId));
}

/** The growing plants' looks by item id (grown, cared-for ones are absent); a new map only when one changed. */
export function gardenLooks(): ReadonlyMap<string, GardenLook> {
  return looks;
}

export function subscribeGardenLooks(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Write what is waiting now: on pagehide and unmount. */
export function flushGarden(): void {
  if (saveTimer !== null) flush();
}

/** Tests: forget everything. */
export function resetGardenStoreForTests(): void {
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = null;
  season = null;
  houseId = null;
  care = null;
  types = new Map();
  gardens = null;
  looks = new Map();
  looksKey = '';
  listeners.clear();
}
