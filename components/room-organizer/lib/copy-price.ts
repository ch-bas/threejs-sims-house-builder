/**
 * What a copy of an item is bought at (#1132). Duplicate, paste, a set, a
 * room copy and a cloned storey copy the source item, price and all; a
 * piece that came free (the quick job's studio, an old save) would then be
 * free in every copy and every set made from it. A copy keeps the source's
 * own price when it has one (a colour variant's differs from its entry's),
 * and is priced from the catalogue when the source is free: the entry of the
 * same type and name, else of the same type and opening style, else the
 * first of its type. A type the catalogue doesn't know stays as it was.
 *
 * Pure: no React, no Three.js.
 */
import { FURNITURE_CATALOG } from './constants';
import type { CatalogItem, FurnitureItem } from './types';

const CATALOG: readonly CatalogItem[] = FURNITURE_CATALOG;

/** The catalogue price a free item's copy is bought at, or null when no entry has its type. */
export function cataloguePriceOf(item: Pick<FurnitureItem, 'type' | 'name' | 'openingStyle'>): number | null {
  const ofType = CATALOG.filter((entry) => entry.type === item.type);
  const entry =
    ofType.find((candidate) => candidate.name === item.name) ??
    ofType.find((candidate) => candidate.openingStyle === item.openingStyle) ??
    ofType[0];
  return entry ? entry.price : null;
}

/** `item` as a copy is bought: itself when it has a price, else with its catalogue price. */
export function pricedCopy<T extends Pick<FurnitureItem, 'type' | 'name' | 'openingStyle' | 'price'>>(item: T): T {
  if (typeof item.price === 'number' && item.price > 0) return item;
  const price = cataloguePriceOf(item);
  return price === null || price <= 0 ? item : { ...item, price };
}
