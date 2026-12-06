import { describe, expect, it } from 'vitest';
import { catalogKey } from './catalog-drag';
import {
  MAX_FAVOURITES,
  MAX_RECENT_PIECES,
  favouriteTiles,
  parseFavourites,
  parseRecentPieces,
  pushRecentPiece,
  recentKeyOf,
  recentTiles,
  setFavourite,
  toggleFavourite,
  withdrawRecentPiece,
} from './catalogue-picks';
import { FURNITURE_CATALOG } from './constants';
import type { CatalogItem } from './types';

const CATALOG = FURNITURE_CATALOG as readonly CatalogItem[];
const sofa = CATALOG.find((entry) => entry.type === 'sofa')!;
const chair = CATALOG.find((entry) => entry.type === 'chair')!;
const winder = CATALOG.find((entry) => entry.type === 'stairs' && entry.stairsShape === 'winder')!;

describe('catalogue favourites and recent pieces (#1116)', () => {
  it('reads only lists of short unique strings, and caps them', () => {
    for (const junk of [null, 'sofa', 3, { 0: 'a' }, undefined]) {
      expect(parseFavourites(junk)).toEqual([]);
      expect(parseRecentPieces(junk)).toEqual([]);
    }
    expect(parseFavourites(['a', 'a', 7, '', 'b', 'x'.repeat(500), null, 'c'])).toEqual(['a', 'b', 'c']);
    const many = Array.from({ length: 500 }, (_, i) => `k${i}`);
    expect(parseFavourites(many)).toHaveLength(MAX_FAVOURITES);
    expect(parseRecentPieces(many)).toEqual(many.slice(0, MAX_RECENT_PIECES));
  });

  it('stars and unstars, keeping the order they were starred in', () => {
    const one = toggleFavourite([], 'sofa:Sofa');
    const two = toggleFavourite(one, 'chair:Chair');
    expect(two).toEqual(['sofa:Sofa', 'chair:Chair']);
    expect(toggleFavourite(two, 'sofa:Sofa')).toEqual(['chair:Chair']);
  });

  it('keeps the last eight pieces placed, newest first, each once', () => {
    let list: string[] = [];
    for (let i = 0; i < 10; i += 1) list = pushRecentPiece(list, `p${i}`);
    expect(list).toEqual(['p9', 'p8', 'p7', 'p6', 'p5', 'p4', 'p3', 'p2']);
    expect(pushRecentPiece(list, 'p5')).toEqual(['p5', 'p9', 'p8', 'p7', 'p6', 'p4', 'p3', 'p2']);
  });

  it('remembers the colour a piece was placed in, by its variant', () => {
    const rust = sofa.variants!.find((variant) => variant.name === 'Rust')!;
    const index = sofa.variants!.indexOf(rust);
    expect(recentKeyOf(CATALOG, { ...sofa, color: rust.color })).toBe(`${catalogKey(sofa)}#${index}`);
    expect(recentKeyOf(CATALOG, { ...sofa, color: rust.color.toLowerCase() })).toBe(`${catalogKey(sofa)}#${index}`);
    expect(recentKeyOf(CATALOG, sofa)).toBe(catalogKey(sofa));
    // A colour of its own, or no variants at all: the entry as it is.
    expect(recentKeyOf(CATALOG, { ...sofa, color: '#010203' })).toBe(catalogKey(sofa));
    expect(recentKeyOf(CATALOG, chair)).toBe(catalogKey(chair));
    // Two entries of one type stay apart.
    expect(recentKeyOf(CATALOG, winder)).toBe(catalogKey(winder));
    // Not in the catalogue: a renamed piece.
    expect(recentKeyOf(CATALOG, { ...sofa, name: 'Grandma’s sofa' })).toBeNull();
  });

  it('shows the entries the catalogue still has, in their colours', () => {
    expect(favouriteTiles(CATALOG, ['gone:Gone', catalogKey(chair), catalogKey(sofa)]).map((tile) => tile.entry.type)).toEqual(['chair', 'sofa']);
    const tiles = recentTiles(CATALOG, [`${catalogKey(sofa)}#2`, `${catalogKey(sofa)}#99`, catalogKey(winder), 'sofa', 'gone:Gone#1']);
    expect(tiles.map((tile) => [tile.entry.name, tile.variant])).toEqual([
      ['Sofa', 2],
      ['Sofa', 0],
      ['Winder Stairs', 0],
    ]);
  });

  it('sets a star idempotently and takes a push back to where it stood', () => {
    const list = ['a', 'b'];
    expect(setFavourite(list, 'a', true)).toBe(list);
    expect(setFavourite(list, 'c', true)).toEqual(['a', 'b', 'c']);
    expect(setFavourite(list, 'a', false)).toEqual(['b']);
    expect(withdrawRecentPiece(['c', 'a', 'b'], 'c', -1)).toEqual(['a', 'b']);
    expect(withdrawRecentPiece(['b', 'a'], 'b', 1)).toEqual(['a', 'b']);
  });
});
