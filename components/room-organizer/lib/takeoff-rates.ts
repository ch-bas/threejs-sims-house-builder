/**
 * The estimate's rates (#1105): materials, units, defaults and the house's
 * own rates (`RoomLayout.takeoff`), with the load repair and the reducer's
 * edit. Apart from the measuring (`takeoff.ts`) so the schema and the
 * reducer stay off the estimate's lazy chunk.
 */

import type { RoomLayout } from './types';

/** What a line is bought as. Each has one price unit: per litre, per m² or per metre. */
export type TakeoffMaterial =
  | 'paint'
  | 'wallTiles'
  | 'wallpaper'
  | 'floorTiles'
  | 'woodFloor'
  | 'carpet'
  | 'concrete'
  | 'plainFloor'
  | 'skirting';

export const TAKEOFF_MATERIALS: readonly TakeoffMaterial[] = [
  'paint',
  'wallTiles',
  'wallpaper',
  'floorTiles',
  'woodFloor',
  'carpet',
  'concrete',
  'plainFloor',
  'skirting',
];

export type TakeoffUnit = 'L' | 'm2' | 'm';

/** The unit a material is counted and priced in. */
export const MATERIAL_UNIT: Readonly<Record<TakeoffMaterial, TakeoffUnit>> = {
  paint: 'L',
  wallTiles: 'm2',
  wallpaper: 'm2',
  floorTiles: 'm2',
  woodFloor: 'm2',
  carpet: 'm2',
  concrete: 'm2',
  plainFloor: 'm2',
  skirting: 'm',
};

/** The house's own rates (`RoomLayout.takeoff`); a field left out takes the default. */
export interface TakeoffRates {
  /** Square metres one litre of paint covers, one coat. */
  coverage?: number;
  coats?: number;
  /** Cutting allowance on tiles and coverings, in per cent. */
  waste?: number;
  /** Unit prices, per the material's unit. */
  prices?: Partial<Record<TakeoffMaterial, number>>;
}

export interface ResolvedRates {
  coverage: number;
  coats: number;
  waste: number;
  prices: Readonly<Record<TakeoffMaterial, number>>;
}

export const DEFAULT_RATES: ResolvedRates = {
  coverage: 10,
  coats: 2,
  waste: 10,
  prices: {
    paint: 12,
    wallTiles: 35,
    wallpaper: 15,
    floorTiles: 30,
    woodFloor: 45,
    carpet: 25,
    concrete: 20,
    plainFloor: 18,
    skirting: 8,
  },
};

/** The bounds a rate may take: anything outside is clamped on input and refused on load. */
export const RATE_LIMITS = {
  coverage: { min: 1, max: 30 },
  coats: { min: 1, max: 5 },
  waste: { min: 0, max: 50 },
  price: { min: 0, max: 100_000 },
} as const;

export function resolveRates(rates: TakeoffRates | undefined): ResolvedRates {
  return {
    coverage: rates?.coverage ?? DEFAULT_RATES.coverage,
    coats: rates?.coats ?? DEFAULT_RATES.coats,
    waste: rates?.waste ?? DEFAULT_RATES.waste,
    prices: { ...DEFAULT_RATES.prices, ...rates?.prices },
  };
}

function inRange(value: unknown, limits: { min: number; max: number }): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= limits.min && value <= limits.max;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Stored rates as this version reads them, for `parseStoredLayout`: a field
 * out of range or of the wrong kind is dropped (its default stands in), an
 * unknown one ignored. Undefined when nothing is left, so the house loads
 * without the key.
 */
export function repairTakeoffRates(value: unknown): TakeoffRates | undefined {
  if (!isPlainObject(value)) return undefined;
  const prices: Partial<Record<TakeoffMaterial, number>> = {};
  if (isPlainObject(value.prices)) {
    for (const material of TAKEOFF_MATERIALS) {
      const price = Object.hasOwn(value.prices, material) ? value.prices[material] : undefined;
      if (inRange(price, RATE_LIMITS.price)) prices[material] = price;
    }
  }
  const rates: TakeoffRates = {
    ...(inRange(value.coverage, RATE_LIMITS.coverage) ? { coverage: value.coverage } : {}),
    ...(inRange(value.coats, RATE_LIMITS.coats) && Number.isInteger(value.coats) ? { coats: value.coats } : {}),
    ...(inRange(value.waste, RATE_LIMITS.waste) ? { waste: value.waste } : {}),
    ...(Object.keys(prices).length > 0 ? { prices } : {}),
  };
  return Object.keys(rates).length > 0 ? rates : undefined;
}

/** A rate edit: a number sets the field, null hands it back to the default. */
export interface TakeoffRatesEdit {
  coverage?: number | null;
  coats?: number | null;
  waste?: number | null;
  prices?: Partial<Record<TakeoffMaterial, number | null>>;
}

function sameRates(a: TakeoffRates | undefined, b: TakeoffRates | undefined): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/**
 * The layout with an edit to its rates applied, for the reducer: clamped
 * into range, a field equal to the default stored as nothing, and the same
 * object when nothing changes (no undo step, no autosave).
 */
export function withTakeoffRates(layout: RoomLayout, edit: TakeoffRatesEdit | null): RoomLayout {
  if (edit === null) {
    if (layout.takeoff === undefined) return layout;
    const { takeoff: _dropped, ...rest } = layout;
    return rest;
  }
  const current = layout.takeoff ?? {};
  const clamp = (value: number, limits: { min: number; max: number }): number => Math.min(limits.max, Math.max(limits.min, value));
  const field = (
    key: 'coverage' | 'coats' | 'waste',
    given: number | null | undefined,
    limits: { min: number; max: number }
  ): number | undefined => {
    if (given === undefined) return current[key];
    if (given === null || !Number.isFinite(given)) return undefined;
    const value = key === 'coats' ? Math.round(clamp(given, limits)) : clamp(given, limits);
    return value === DEFAULT_RATES[key] ? undefined : value;
  };
  const prices: Partial<Record<TakeoffMaterial, number>> = { ...current.prices };
  for (const material of TAKEOFF_MATERIALS) {
    if (!edit.prices || !Object.hasOwn(edit.prices, material)) continue;
    const given = edit.prices[material];
    if (given === null || given === undefined || !Number.isFinite(given)) {
      delete prices[material];
      continue;
    }
    const price = Math.round(clamp(given, RATE_LIMITS.price) * 100) / 100;
    if (price === DEFAULT_RATES.prices[material]) delete prices[material];
    else prices[material] = price;
  }
  const coverage = field('coverage', edit.coverage, RATE_LIMITS.coverage);
  const coats = field('coats', edit.coats, RATE_LIMITS.coats);
  const waste = field('waste', edit.waste, RATE_LIMITS.waste);
  const next: TakeoffRates = {
    ...(coverage !== undefined ? { coverage } : {}),
    ...(coats !== undefined ? { coats } : {}),
    ...(waste !== undefined ? { waste } : {}),
    ...(Object.keys(prices).length > 0 ? { prices } : {}),
  };
  const empty = Object.keys(next).length === 0;
  if (sameRates(empty ? undefined : next, layout.takeoff)) return layout;
  if (empty) {
    const { takeoff: _dropped, ...rest } = layout;
    return rest;
  }
  return { ...layout, takeoff: next };
}
