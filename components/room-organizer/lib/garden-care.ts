/**
 * A garden that grows and needs care (#1122). Pure: no React, no Three.js.
 *
 * The garden's living state is not house data: it is kept beside the house
 * (hooks/garden-store, per house id), so time passing never edits the
 * house, never makes an undo entry and never autosaves it, and EXPLORE and
 * a tour stay read-only. What it holds per house:
 *
 * - `day`: the garden's clock in in-game days. A day is 24 hours of the
 *   scene's clock moving forward in EXPLORE (the time cycle, the clock
 *   steps); time passes only while the app is open there.
 * - per plant (by item id): the day it was planted, last watered and last
 *   picked. A plant already there when the garden is first seen counts as
 *   grown, so an existing garden never shrinks.
 *
 * A plant grows from a third of its size to its catalogue size over
 * `GROW_DAYS`; its catalogue box collides all along. A bed (`WATERED_TYPES`)
 * is thirsty a while after watering and wilts if left; rain waters it. A
 * vegetable patch, grown and cared for, ripens every `RIPEN_DAYS`.
 */

import { HARVEST_TYPES, WATERED_TYPES } from './garden-chores';
import type { GardenLook } from './seasons';
import type { FurnitureItem } from './types';

/** In-game days from planting to the catalogue size. */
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

export interface PlantCare {
  planted: number;
  watered: number;
  picked: number;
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
 * The garden kept in step with the items: a new plant is planted today, a
 * gone one forgotten. With no garden yet, every plant there counts as
 * grown. The same object back when nothing changed.
 */
export function reconcileGarden(care: GardenCare | null, items: readonly Pick<FurnitureItem, 'id' | 'type'>[]): GardenCare {
  const day = care?.day ?? 0;
  const stamp = care ? day : LONG_AGO;
  const next = new Map<string, PlantCare>();
  let changed = care === null;
  for (const item of items) {
    if (!growsType(item.type) || next.has(item.id)) continue;
    const known = care?.plants.get(item.id);
    if (!known) changed = true;
    next.set(item.id, known ?? { planted: stamp, watered: care ? day : 0, picked: stamp });
  }
  if (!changed && care && next.size === care.plants.size) return care;
  return { day, plants: next };
}

/** `days` of the garden's clock pass; rain waters every bed. */
export function advanceGarden(care: GardenCare, days: number, raining: boolean): GardenCare {
  if (!(days > 0)) return care;
  const day = care.day + days;
  if (!raining) return { day, plants: care.plants };
  const plants = new Map<string, PlantCare>();
  for (const [id, plant] of care.plants) plants.set(id, { ...plant, watered: day });
  return { day, plants };
}

/** How far a plant has grown, 0..1. */
export function growthOf(plant: PlantCare, type: string, day: number): number {
  return Math.max(0, Math.min(1, (day - plant.planted) / growDays(type)));
}

export function isThirsty(plant: PlantCare, type: string, day: number): boolean {
  return WATERED_TYPES.has(type) && day - plant.watered >= THIRSTY_DAYS;
}

export function isWilted(plant: PlantCare, type: string, day: number): boolean {
  return WATERED_TYPES.has(type) && day - plant.watered > WILT_DAYS;
}

export function isRipe(plant: PlantCare, type: string, day: number): boolean {
  return HARVEST_TYPES.has(type) && growthOf(plant, type, day) >= 1 && !isWilted(plant, type, day) && day - plant.picked >= RIPEN_DAYS;
}

/** How a plant is drawn now: growth in tenths, wilted, its crop unripe. Null for a grown, cared-for plant. */
export function plantLook(plant: PlantCare, type: string, day: number): GardenLook | null {
  const growth = Math.floor(growthOf(plant, type, day) * 10) / 10;
  const look: GardenLook = {
    ...(growth < 1 ? { growth } : {}),
    ...(isWilted(plant, type, day) ? { wilted: true } : {}),
    ...(HARVEST_TYPES.has(type) && !isRipe(plant, type, day) ? { unripe: true } : {}),
  };
  return Object.keys(look).length > 0 ? look : null;
}

function withPlant(care: GardenCare, id: string, change: (plant: PlantCare) => PlantCare): GardenCare {
  const plant = care.plants.get(id);
  if (!plant) return care;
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

type StoredGarden = [day: number, plants: Array<[id: string, planted: number, watered: number, picked: number]>];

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
      const [id, planted, watered, picked] = plant as unknown[];
      if (![planted, watered, picked].every((n) => typeof n === 'number' && Number.isFinite(n))) continue;
      map.set(id as string, { planted: planted as number, watered: watered as number, picked: picked as number });
    }
    gardens.set(entry[0], { day, plants: map });
  }
  return gardens;
}

/** The gardens as stored: the last `MAX_GARDENS` houses. */
export function serialiseGardens(gardens: ReadonlyMap<string, GardenCare>): string {
  const out: Array<[string, StoredGarden]> = [];
  for (const [id, care] of gardens) {
    out.push([id, [round(care.day), [...care.plants].map(([plantId, p]) => [plantId, round(p.planted), round(p.watered), round(p.picked)])]]);
  }
  return JSON.stringify(out.slice(-MAX_GARDENS));
}

function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}
