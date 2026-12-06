/**
 * A garden that grows and needs care (#1122). Pure: no React, no Three.js.
 *
 * The garden's living state is not house data: it is kept beside the house
 * (hooks/garden-store, per house id), so time passing never edits the
 * house, never makes an undo entry and never autosaves it, and EXPLORE and
 * a tour stay read-only. What it holds per house:
 *
 * - `day`: the garden's clock in garden days. A garden day is
 *   `GARDEN_DAY_HOURS` (four of the scene's days) of the time cycle running
 *   in EXPLORE; time passes only while the app is open there.
 * - per plant (by item id): the day it was planted, last watered and last
 *   picked. A plant already there when the garden is first seen counts as
 *   grown, so an existing garden never shrinks. A plant taken away is kept a
 *   while (`gone`, up to `MAX_GONE` of them for `GONE_DAYS`), so an undo, a
 *   paste or a design option switched back brings it back as it was.
 *
 * A plant grows from a third of its size to its catalogue size over
 * `GROW_DAYS`; its catalogue box collides all along. A bed (`WATERED_TYPES`)
 * out on the ground storey's lot (`exposed`) is thirsty a while after
 * watering and wilts if left; rain waters it. Any other bed (indoors, on a
 * terrace upstairs) is always watered. A vegetable patch, grown and cared
 * for, ripens every `RIPEN_DAYS`.
 */

import { HARVEST_TYPES, WATERED_TYPES } from './garden-chores';
import type { GardenLook } from './seasons';
import type { FurnitureItem } from './types';

/** The time cycle's hours in one garden day: four of the scene's days. */
export const GARDEN_DAY_HOURS = 96;

/** Garden days from planting to the catalogue size. */
const GROW_DAYS: Readonly<Record<string, number>> = {
  tree: 6,
  'pine-tree': 6,
  bush: 3,
  hedge: 3,
  'rose-bush': 3,
  flowerbed: 2,
  tulips: 2,
  sunflower: 2,
  'spring-flowers': 2,
  'vegetable-patch': 3,
};
/** A bed wants water this long after its last (days). */
export const THIRSTY_DAYS = 0.75;
/** A bed not watered for longer wilts (days). */
export const WILT_DAYS = 2;
/** A grown vegetable patch has a new crop this long after the last picking (days). */
export const RIPEN_DAYS = 2;
/** The day stamp of a plant that was there before the garden was first seen: long grown. */
const LONG_AGO = -1000;
/** The houses whose gardens are kept, most recent last. */
export const MAX_GARDENS = 8;
/** A plant taken away is remembered this long (garden days)… */
export const GONE_DAYS = 3;
/** …and only this many of them, the latest kept. */
export const MAX_GONE = 200;

export interface PlantCare {
  planted: number;
  watered: number;
  picked: number;
  /** The day it was taken away; absent while it stands. */
  gone?: number;
}

export interface GardenCare {
  day: number;
  plants: ReadonlyMap<string, PlantCare>;
}

/** Whether a catalogue type grows (and own keys only: no "constructor"). */
export function growsType(type: string): boolean {
  return Object.hasOwn(GROW_DAYS, type);
}

function growDays(type: string): number {
  return growsType(type) ? GROW_DAYS[type]! : 1;
}

/**
 * The garden kept in step with the items: a new plant is planted today, one
 * back from being taken away is as it was, one taken away is remembered a
 * while. With no garden yet, every plant there counts as grown. The same
 * object back when nothing changed.
 */
export function reconcileGarden(care: GardenCare | null, items: readonly Pick<FurnitureItem, 'id' | 'type'>[]): GardenCare {
  const day = care?.day ?? 0;
  const stamp = care ? day : LONG_AGO;
  const next = new Map<string, PlantCare>();
  let changed = care === null;
  for (const item of items) {
    if (!growsType(item.type) || next.has(item.id)) continue;
    const known = care?.plants.get(item.id);
    if (!known || known.gone !== undefined) changed = true;
    next.set(item.id, known ? standing(known) : { planted: stamp, watered: care ? day : 0, picked: stamp });
  }
  const gone: Array<[string, PlantCare]> = [];
  for (const [id, plant] of care?.plants ?? []) {
    if (next.has(id)) continue;
    if (plant.gone === undefined) {
      changed = true;
      gone.push([id, { ...plant, gone: day }]);
    } else gone.push([id, plant]);
  }
  const kept = keptGone(gone, day);
  if (kept.length !== gone.length) changed = true;
  if (!changed && care) return care;
  for (const [id, plant] of kept) next.set(id, plant);
  return { day, plants: next };
}

function standing(plant: PlantCare): PlantCare {
  if (plant.gone === undefined) return plant;
  const { gone: _gone, ...rest } = plant;
  return rest;
}

/** The taken-away plants still remembered on `day`: within `GONE_DAYS`, the latest `MAX_GONE`. */
function keptGone(gone: Array<[string, PlantCare]>, day: number): Array<[string, PlantCare]> {
  const recent = gone.filter(([, plant]) => day - (plant.gone ?? day) <= GONE_DAYS);
  if (recent.length <= MAX_GONE) return recent;
  return recent.sort((a, b) => (a[1].gone ?? 0) - (b[1].gone ?? 0)).slice(-MAX_GONE);
}

/** `days` of the garden's clock pass; rain waters every bed; plants long taken away are forgotten. */
export function advanceGarden(care: GardenCare, days: number, raining: boolean): GardenCare {
  if (!(days > 0)) return care;
  const day = care.day + days;
  const expired = [...care.plants.values()].some((plant) => plant.gone !== undefined && day - plant.gone > GONE_DAYS);
  if (!raining && !expired) return { day, plants: care.plants };
  const plants = new Map<string, PlantCare>();
  for (const [id, plant] of care.plants) {
    if (plant.gone !== undefined && day - plant.gone > GONE_DAYS) continue;
    plants.set(id, raining && plant.gone === undefined ? { ...plant, watered: day } : plant);
  }
  return { day, plants };
}

/** How far a plant has grown, 0..1. */
export function growthOf(plant: PlantCare, type: string, day: number): number {
  return Math.max(0, Math.min(1, (day - plant.planted) / growDays(type)));
}

/**
 * A bed out on the ground storey's lot (`exposed`) wants water a while after
 * the last; any other plant is always watered.
 */
export function isThirsty(plant: PlantCare, type: string, day: number, exposed: boolean): boolean {
  return exposed && WATERED_TYPES.has(type) && day - plant.watered >= THIRSTY_DAYS;
}

export function isWilted(plant: PlantCare, type: string, day: number, exposed: boolean): boolean {
  return exposed && WATERED_TYPES.has(type) && day - plant.watered > WILT_DAYS;
}

export function isRipe(plant: PlantCare, type: string, day: number, exposed: boolean): boolean {
  return HARVEST_TYPES.has(type) && growthOf(plant, type, day) >= 1 && !isWilted(plant, type, day, exposed) && day - plant.picked >= RIPEN_DAYS;
}

/** How a plant is drawn now: growth in tenths, wilted, its crop unripe. Null for a grown, cared-for plant. */
export function plantLook(plant: PlantCare, type: string, day: number, exposed: boolean): GardenLook | null {
  const growth = Math.floor(growthOf(plant, type, day) * 10) / 10;
  const look: GardenLook = {
    ...(growth < 1 ? { growth } : {}),
    ...(isWilted(plant, type, day, exposed) ? { wilted: true } : {}),
    ...(HARVEST_TYPES.has(type) && !isRipe(plant, type, day, exposed) ? { unripe: true } : {}),
  };
  return Object.keys(look).length > 0 ? look : null;
}

function withPlant(care: GardenCare, id: string, change: (plant: PlantCare) => PlantCare): GardenCare {
  const plant = care.plants.get(id);
  if (!plant || plant.gone !== undefined) return care;
  const plants = new Map(care.plants);
  plants.set(id, change(plant));
  return { day: care.day, plants };
}

/** A walker watered a bed (#1122). */
export function waterPlant(care: GardenCare, id: string): GardenCare {
  return withPlant(care, id, (plant) => ({ ...plant, watered: care.day }));
}

/** A walker picked a vegetable patch's crop (#1122). */
export function pickPlant(care: GardenCare, id: string): GardenCare {
  return withPlant(care, id, (plant) => ({ ...plant, picked: care.day }));
}

// --- storage ------------------------------------------------------------------

/** Where the gardens are kept (hooks/garden-store): beside the houses, carried by backups. */
export const GARDEN_STORAGE_KEY = 'standalone-room-organizer-garden';

type StoredPlant = [id: string, planted: number, watered: number, picked: number, gone?: number];
type StoredGarden = [day: number, plants: StoredPlant[]];

/** The kept gardens by house id, most recent last; anything malformed is left out. */
export function parseGardens(raw: string | null): Map<string, GardenCare> {
  const gardens = new Map<string, GardenCare>();
  if (!raw) return gardens;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return gardens;
  }
  if (!Array.isArray(data)) return gardens;
  for (const entry of data.slice(-MAX_GARDENS)) {
    if (!Array.isArray(entry) || typeof entry[0] !== 'string' || !Array.isArray(entry[1])) continue;
    const [day, plants] = entry[1] as unknown[];
    if (typeof day !== 'number' || !Number.isFinite(day) || !Array.isArray(plants)) continue;
    const map = new Map<string, PlantCare>();
    for (const plant of plants.slice(0, 2000)) {
      if (!Array.isArray(plant) || typeof plant[0] !== 'string') continue;
      const [id, planted, watered, picked, gone] = plant as unknown[];
      if (![planted, watered, picked].every((n) => typeof n === 'number' && Number.isFinite(n))) continue;
      if (gone !== undefined && !(typeof gone === 'number' && Number.isFinite(gone))) continue;
      const care: PlantCare = { planted: planted as number, watered: watered as number, picked: picked as number };
      map.set(id as string, gone === undefined ? care : { ...care, gone: gone as number });
    }
    gardens.set(entry[0], { day, plants: map });
  }
  return gardens;
}

/** The gardens as stored: the last `MAX_GARDENS` houses. */
export function serialiseGardens(gardens: ReadonlyMap<string, GardenCare>): string {
  const out: Array<[string, StoredGarden]> = [];
  for (const [id, care] of gardens) {
    const plants = [...care.plants].map(([plantId, p]): StoredPlant => {
      const row: StoredPlant = [plantId, round(p.planted), round(p.watered), round(p.picked)];
      if (p.gone !== undefined) row.push(round(p.gone));
      return row;
    });
    out.push([id, [round(care.day), plants]]);
  }
  return JSON.stringify(out.slice(-MAX_GARDENS));
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
