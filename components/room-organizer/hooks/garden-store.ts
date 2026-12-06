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
 * houses), written a little after a change and on pagehide. Each write
 * reads the key again and replaces only the gardens this tab changed, so
 * two tabs keep each other's. A tour keeps its garden in memory only:
 * nothing of it is ever written, and leaving the tour forgets it all; a
 * kept copy starts its garden afresh, from what this browser stored if
 * anything (else grown, as any garden first seen).
 */

import {
  type GardenCare, GARDEN_STORAGE_KEY, advanceGarden, isRipe, isThirsty, parseGardens, pickPlant, plantLook, reconcileGarden, serialiseGardens, waterPlant,
} from '../lib/garden-care';
import { safeGetItem, safeSetItem } from '../lib/safe-storage';
import { isTourSession, subscribeTourPhase, tourPhase } from '../lib/tour-session';
import type { NeedSpot } from '../lib/npc-needs';
import type { GardenLook, Season } from '../lib/seasons';
import type { FurnitureItem } from '../lib/types';

export { GARDEN_STORAGE_KEY };

/** How long after a change the gardens are written (ms). */
const SAVE_DELAY = 3000;

/** A growing item as the garden sees it: out on the ground storey's lot (`exposed`, the default) it needs watering. */
export interface GardenPlant extends Pick<FurnitureItem, 'id' | 'type'> {
  exposed?: boolean;
}

interface PlantInfo {
  type: string;
  exposed: boolean;
}

let season: Season | null = null;
let houseId: string | null = null;
let care: GardenCare | null = null;
/** Item id → type and exposure, for the looks and the chores. */
let plants = new Map<string, PlantInfo>();
/** The gardens this tab holds: read from storage, or (in a tour) memory only. */
let gardens: Map<string, GardenCare> | null = null;
/** The houses whose garden changed since the last write. */
const touched = new Set<string>();
let looks: ReadonlyMap<string, GardenLook> = new Map();
let looksKey = '';
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();
/** Whether the gardens held are a tour's; null before anything was read. */
let touring: boolean | null = null;
let stopWatchingTour: (() => void) | null = null;
/** The last plants synced, to sync again after a tour is left. */
let lastSync: { id: string; items: readonly GardenPlant[] } | null = null;

/** The house's season, as the scene shows it; null with none (no site, the device switch off). */
export function setGardenSeason(next: Season | null): void {
  season = next;
}

/** The season the scene shows now, for what is built outside the furniture effect (the placement ghost). */
export function gardenSeason(): Season | null {
  return season;
}

function readStored(): Map<string, GardenCare> {
  return parseGardens(safeGetItem(GARDEN_STORAGE_KEY));
}

/** Start or end of a tour: the gardens held belong to the other side, so they are dropped unwritten. */
function watchTour(): void {
  touring ??= isTourSession();
  stopWatchingTour ??= subscribeTourPhase(() => {
    const now = isTourSession();
    if (now === touring) return;
    // Entering a tour, this browser's own changes are written first.
    if (!touring) flush();
    if (saveTimer !== null) clearTimeout(saveTimer);
    saveTimer = null;
    touched.clear();
    touring = now;
    gardens = null;
    houseId = null;
    care = null;
    plants = new Map();
    // A toured house kept as this browser's own starts its garden here; a
    // tour left without keeping leaves nothing behind.
    const again = tourPhase() === 'kept' ? lastSync : null;
    lastSync = null;
    if (again) syncGarden(again.id, again.items);
    else refreshLooks();
  });
}

function heldGardens(): Map<string, GardenCare> {
  watchTour();
  gardens ??= touring ? new Map() : readStored();
  return gardens;
}

function flush(): void {
  if (saveTimer !== null) clearTimeout(saveTimer);
  saveTimer = null;
  if (touring !== false || !gardens || touched.size === 0) {
    touched.clear();
    return;
  }
  // Another tab may have written since: keep its gardens, replace ours.
  const stored = readStored();
  for (const id of touched) {
    const garden = gardens.get(id);
    if (!garden) continue;
    stored.delete(id);
    // A house with no planting has nothing worth keeping.
    if (garden.plants.size > 0) stored.set(id, garden);
  }
  touched.clear();
  // A small key: when the quota refuses it, the garden is simply not kept.
  safeSetItem(GARDEN_STORAGE_KEY, serialiseGardens(stored));
}

function commit(next: GardenCare): void {
  if (next === care || houseId === null) return;
  care = next;
  const held = heldGardens();
  held.delete(houseId);
  held.set(houseId, next);
  if (!touring) {
    touched.add(houseId);
    saveTimer ??= setTimeout(flush, SAVE_DELAY);
  }
  refreshLooks();
}

function refreshLooks(): void {
  const next = new Map<string, GardenLook>();
  if (care) {
    for (const [id, plant] of care.plants) {
      const info = plants.get(id);
      const look = info && plant.gone === undefined ? plantLook(plant, info.type, care.day, info.exposed) : null;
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
export function syncGarden(id: string | undefined, items: readonly GardenPlant[]): void {
  if (!id) return;
  lastSync = { id, items };
  if (id !== houseId) {
    // The garden as stored now (another tab may have moved it on), ours written first.
    flush();
    if (!touring) gardens = null;
    houseId = id;
    care = heldGardens().get(id) ?? null;
  }
  plants = new Map(items.map((item) => [item.id, { type: item.type, exposed: item.exposed ?? true }]));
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
  const info = plants.get(spot.itemId);
  if (!care || !plant || !info || plant.gone !== undefined) return false;
  if (spot.care === 'water') return isThirsty(plant, spot.itemType, care.day, info.exposed);
  if (spot.care === 'harvest') return isRipe(plant, spot.itemType, care.day, info.exposed);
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
  stopWatchingTour?.();
  stopWatchingTour = null;
  touring = null;
  season = null;
  houseId = null;
  care = null;
  plants = new Map();
  gardens = null;
  touched.clear();
  looks = new Map();
  looksKey = '';
  lastSync = null;
  listeners.clear();
}
