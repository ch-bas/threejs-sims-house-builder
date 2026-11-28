import type { FurnitureItem } from './types';

/**
 * Items that stand on a small base and spread a canopy overhead (#1035): the
 * parasol. Anything lower than the canopy's underside meets only the base,
 * so a lounger, a bench, a picnic table or a fire pit can stand in its
 * shade. The builder (three/builders/builders-garden-ii.ts) draws to these
 * proportions, and collision and the walk colliders read them.
 */

/** A parasol's canopy, as a share of the item height, under a finial this tall (m). */
export const PARASOL_CANOPY_SHARE = 0.17;
export const PARASOL_FINIAL = 0.05;
/** The canopy's skirt below its rim (m). */
export const PARASOL_VALANCE = 0.09;
/** The weighted base's radius (m): the parasol's footprint below the canopy. */
export const PARASOL_BASE_RADIUS = 0.25;

/** What a canopy item is under its canopy. */
export interface Canopy {
  /** Height of the canopy's lowest edge above the item's base (m). */
  underside: number;
  /** Side of the square the base and pole stand in, centred on the item (m). */
  footprint: number;
}

/** The parasol's canopy rim, above its base (m). */
export function parasolRim(height: number): number {
  return height - PARASOL_FINIAL - height * PARASOL_CANOPY_SHARE;
}

/** The item's canopy, or null for anything that isn't a canopy item (a prototype key such as "constructor" included). */
export function canopyOf(item: Pick<FurnitureItem, 'type' | 'height' | 'width' | 'depth'>): Canopy | null {
  if (item.type !== 'parasol') return null;
  return {
    underside: parasolRim(item.height) - PARASOL_VALANCE,
    footprint: Math.min(PARASOL_BASE_RADIUS * 2, item.width, item.depth),
  };
}

/**
 * How `other` meets a canopy item: just its base and pole when `other` is
 * lower than the canopy's underside (the canopy as its base's square), or
 * null when the whole box counts, as between two parasols or with
 * something tall.
 */
export function canopyBaseAgainst<T extends FurnitureItem>(canopyItem: T, other: Pick<FurnitureItem, 'type' | 'height' | 'width' | 'depth'>): T | null {
  const canopy = canopyOf(canopyItem);
  if (!canopy || canopyOf(other) || other.height >= canopy.underside) return null;
  return { ...canopyItem, width: canopy.footprint, depth: canopy.footprint };
}
