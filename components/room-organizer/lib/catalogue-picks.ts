import { catalogKey, findCatalogEntry } from './catalog-drag';
import { catalogDragKey } from './catalog-variants';
import type { CatalogItem } from './types';

/**
 * The catalogue's own short lists (#1116): the pieces starred as favourites,
 * and the last pieces placed. Preferences of this browser, never part of a
 * house: each one stored key, read through the parsers here, which keep
 * only what they understand and never throw.
 */

/** Starred catalogue entries, by `catalogKey` ("sofa:Sofa"), oldest star first. */
export const FAVOURITES_KEY = 'standalone-room-organizer-catalogue-favourites';
/** The last pieces placed, by `catalogDragKey` (the colour picked rides along), newest first. */
export const RECENT_PIECES_KEY = 'standalone-room-organizer-recent-pieces';

/** As many pieces as the strip's page holds. */
export const MAX_RECENT_PIECES = 8;
/** More stars than the catalogue has entries would only be stale keys. */
export const MAX_FAVOURITES = 200;
/** A catalogue key is a type and a name; anything this long is not one. */
const MAX_KEY_CHARS = 120;

function keyList(raw: unknown, max: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (typeof entry !== 'string' || entry.length === 0 || entry.length > MAX_KEY_CHARS || seen.has(entry)) continue;
    seen.add(entry);
    if (seen.size >= max) break;
  }
  return [...seen];
}

/** A stored favourites list: unique short strings, at most `MAX_FAVOURITES`; anything else reads as none. */
export function parseFavourites(raw: unknown): string[] {
  return keyList(raw, MAX_FAVOURITES);
}

/** A stored recent list: unique short strings, at most `MAX_RECENT_PIECES`. */
export function parseRecentPieces(raw: unknown): string[] {
  return keyList(raw, MAX_RECENT_PIECES);
}

/** The list with `key` starred, or unstarred when it was. */
export function toggleFavourite(list: readonly string[], key: string): string[] {
  return list.includes(key) ? list.filter((entry) => entry !== key) : [...list, key].slice(-MAX_FAVOURITES);
}

/** The list with `key` starred (`on`) or not; the same list when it already is. */
export function setFavourite(list: readonly string[], key: string, on: boolean): readonly string[] {
  return list.includes(key) === on ? list : toggleFavourite(list, key);
}

/** The list with `key` at its head, once, cut to `MAX_RECENT_PIECES`. */
export function pushRecentPiece(list: readonly string[], key: string): string[] {
  return [key, ...list.filter((entry) => entry !== key)].slice(0, MAX_RECENT_PIECES);
}

/** A push taken back: `key` out of the list, or back at `index` where it stood before (-1: it wasn't listed). */
export function withdrawRecentPiece(list: readonly string[], key: string, index: number): string[] {
  const rest = list.filter((entry) => entry !== key);
  if (index < 0) return rest;
  return [...rest.slice(0, index), key, ...rest.slice(index)].slice(0, MAX_RECENT_PIECES);
}

/**
 * The recent-list key of a piece just placed: its entry's key, and the
 * colour variant it was placed in (found by colour), or null when the
 * catalogue has no such entry (a set's piece, a renamed item).
 */
export function recentKeyOf(catalog: readonly CatalogItem[], placed: Pick<CatalogItem, 'type' | 'name' | 'color'>): string | null {
  const entry = catalog.find((candidate) => catalogKey(candidate) === catalogKey(placed));
  if (!entry) return null;
  const variant = entry.variants?.findIndex((candidate) => candidate.color.toLowerCase() === placed.color.toLowerCase()) ?? -1;
  return catalogDragKey(entry, Math.max(0, variant));
}

/** A tile to show: the entry, and the colour it places. */
export interface PickedTile {
  entry: CatalogItem;
  variant: number;
}

/** The starred entries the catalogue still has, in the order they were starred. */
export function favouriteTiles(catalog: readonly CatalogItem[], keys: readonly string[]): PickedTile[] {
  const tiles: PickedTile[] = [];
  for (const key of keys) {
    const entry = catalog.find((candidate) => catalogKey(candidate) === key);
    if (entry) tiles.push({ entry, variant: 0 });
  }
  return tiles;
}

/** The recent pieces the catalogue still has, newest first, each in the colour it was placed in. */
export function recentTiles(catalog: readonly CatalogItem[], keys: readonly string[]): PickedTile[] {
  const tiles: PickedTile[] = [];
  for (const key of keys) {
    const at = key.lastIndexOf('#');
    const index = at >= 0 ? Number(key.slice(at + 1)) : 0;
    const variantKey = at >= 0 && Number.isInteger(index) && index > 0;
    const entryKey = variantKey ? key.slice(0, at) : key;
    // Exact keys only: a bare type (an old drag's) is no recent piece.
    const entry = entryKey.includes(':') ? findCatalogEntry(catalog, entryKey) : undefined;
    if (!entry || catalogKey(entry) !== entryKey) continue;
    tiles.push({ entry, variant: variantKey && entry.variants && index < entry.variants.length ? index : 0 });
  }
  return tiles;
}
