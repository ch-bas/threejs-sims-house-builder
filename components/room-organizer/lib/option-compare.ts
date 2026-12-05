import { furnitureSpend } from './budget';
import { buildingArea } from './footprint';
import { planViewFit, type OffPlanItem, type PlanBounds } from './plan-view-fit';
import { floorRooms } from './room-detect';
import { furnishedRooms } from './room-score';
import type { FloorLayout, RoomLayout } from './types';

/**
 * What the design options compare (#1113), house by house: pure numbers for
 * the delta table, and one fit for two plans drawn side by side.
 */

export interface OptionStats {
  /** Floor area over every storey, square metres. */
  floorArea: number;
  /** What the furniture cost. */
  cost: number;
  items: number;
  /** Rooms the walls make, every storey. */
  rooms: number;
  /** Rooms the furniture gives a type and a score. */
  scoredRooms: number;
  /** Their stars on average, or null with none. */
  averageStars: number | null;
}

export function optionStats(layout: RoomLayout): OptionStats {
  const scored = furnishedRooms(layout);
  const stars = scored.reduce((sum, room) => sum + room.stars, 0);
  return {
    floorArea: buildingArea(layout) * layout.floors.length,
    cost: furnitureSpend(layout),
    items: layout.floors.reduce((sum, floor) => sum + floor.items.length, 0),
    rooms: layout.floors.reduce((sum, _floor, index) => sum + floorRooms(layout, index).length, 0),
    scoredRooms: scored.length,
    averageStars: scored.length > 0 ? stars / scored.length : null,
  };
}

export type StatKey = 'floorArea' | 'cost' | 'items' | 'rooms' | 'averageStars';
export const STAT_KEYS: readonly StatKey[] = ['floorArea', 'cost', 'items', 'rooms', 'averageStars'];

export interface StatDelta {
  key: StatKey;
  left: number | null;
  right: number | null;
  /** Right less left; null when either side has no value. 0 for values equal within rounding. */
  delta: number | null;
}

/** Below this a difference is the same value (areas and stars are fractions). */
const SAME_WITHIN = 1e-6;

/** One row per stat: left, right and right less left. */
export function statDeltas(left: OptionStats, right: OptionStats): StatDelta[] {
  return STAT_KEYS.map((key) => {
    const a = left[key];
    const b = right[key];
    const raw = a === null || b === null ? null : b - a;
    return { key, left: a, right: b, delta: raw === null ? null : Math.abs(raw) < SAME_WITHIN ? 0 : raw };
  });
}

/** The storey `index` of a house, or its top storey when it has fewer. */
export function storeyAt(layout: RoomLayout, index: number): FloorLayout | null {
  return layout.floors[Math.min(index, layout.floors.length - 1)] ?? null;
}

export interface SharedFit {
  bounds: PlanBounds;
  left: OffPlanItem[];
  right: OffPlanItem[];
}

/**
 * One frame for both plans: each house's own plan fit, unioned, so the two
 * are drawn at one scale and line up under a swipe divider.
 */
export function sharedPlanFit(left: RoomLayout, leftFloor: FloorLayout, right: RoomLayout, rightFloor: FloorLayout): SharedFit {
  const a = planViewFit(left, leftFloor);
  const b = planViewFit(right, rightFloor);
  return {
    bounds: {
      minX: Math.min(a.bounds.minX, b.bounds.minX),
      minZ: Math.min(a.bounds.minZ, b.bounds.minZ),
      maxX: Math.max(a.bounds.maxX, b.bounds.maxX),
      maxZ: Math.max(a.bounds.maxZ, b.bounds.maxZ),
    },
    left: a.offPlan,
    right: b.offPlan,
  };
}
