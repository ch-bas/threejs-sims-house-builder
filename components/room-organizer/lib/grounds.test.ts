import { describe, expect, it } from 'vitest';
import { measureCpu } from './__testfixtures__/cpu-time';
import { makeItem, makeLayout } from './__testfixtures__/fixtures';
import { FURNITURE_CATALOG } from './constants';
import {
  DECK_RISE,
  GROUND_RISE,
  MAX_GROUNDS,
  buildingRects,
  discOnGround,
  drawnGround,
  deckLevel,
  fitGround,
  gardenStandY,
  groundAt,
  groundStandAt,
  groundsFromSceneKey,
  laidGrounds,
  raisedGroundsKey,
  groundBlockers,
  groundFits,
  groundMisfit,
  groundFromCorners,
  groundLot,
  groundsOverlap,
  groundsSceneKey,
  isGroundPatch,
  overlapsGround,
  shownGrounds,
  stackStandY,
  standsOnGarden,
  withGroundAdded,
  withGroundUpdated,
} from './grounds';
import { groundHeightAt } from './site';
import { restElevation, surfaceUnder, withRest } from './stacking';
import type { FurnitureItem, GroundPatch } from './types';

const patch = (overrides: Partial<GroundPatch> = {}): GroundPatch => ({ id: 'g1', kind: 'paving', x: 4, z: -2, w: 2, d: 3, ...overrides });

describe('garden surfaces (#924)', () => {
  const house = makeLayout({ width: 8, height: 6 });

  it('validates shape and kind only', () => {
    expect(isGroundPatch(patch())).toBe(true);
    expect(isGroundPatch(patch({ kind: 'lava' as GroundPatch['kind'] }))).toBe(false);
    expect(isGroundPatch(patch({ w: 0 }))).toBe(false);
    expect(isGroundPatch(patch({ x: Number.NaN }))).toBe(false);
    expect(isGroundPatch({ ...patch(), id: '' })).toBe(false);
    expect(isGroundPatch([])).toBe(false);
  });

  it('keeps a rectangle that already lies on the lot as it is', () => {
    const rect = { x: 4, z: -2, w: 2, d: 3 };
    expect(fitGround(rect, house)).toEqual(rect);
    expect(groundFits(rect, house)).toBe(true);
  });

  it('keeps the largest part clear of the house, flush to its wall', () => {
    // Drawn from inside the house out past the east wall.
    expect(fitGround({ x: 2, z: -1, w: 4, d: 2 }, house)).toEqual({ x: 4, z: -1, w: 2, d: 2 });
    // Wholly on the house: nothing.
    expect(fitGround({ x: -1, z: -1, w: 2, d: 2 }, house)).toBeNull();
  });

  it('clamps to the lot, and the front stops at the wall on a pavement frontage', () => {
    expect(groundLot(house)).toEqual({ x0: -10, x1: 10, z0: -9, z1: 9 });
    expect(fitGround({ x: 8, z: 0, w: 5, d: 1 }, house)).toEqual({ x: 8, z: 0, w: 2, d: 1 });
    const town = { ...house, frontage: 'pavement' as const };
    expect(groundLot(town).z0).toBe(-3);
    expect(fitGround({ x: -2, z: -6, w: 4, d: 2 }, town)).toBeNull();
  });

  it('lets a surface lie in the notch of an L, but not on its wings', () => {
    const ell = makeLayout({ width: 8, height: 6, cutout: { corner: 'ne', width: 3, depth: 2 } });
    expect(buildingRects(ell)).toHaveLength(2);
    // The notch: x 1..4, z -3..-1.
    expect(fitGround({ x: 1, z: -3, w: 3, d: 2 }, ell)).toEqual({ x: 1, z: -3, w: 3, d: 2 });
    expect(fitGround({ x: 0, z: -3, w: 4, d: 2 }, ell)).toEqual({ x: 1, z: -3, w: 3, d: 2 });
    expect(fitGround({ x: 1, z: -3, w: 3, d: 3 }, ell)).toEqual({ x: 1, z: -3, w: 3, d: 2 });
  });

  it('keeps off the porch steps on a site where the street lies below the porch', () => {
    const porch = makeLayout({ width: 8, height: 6, terrain: { frontY: -0.6, backY: -0.6 }, entrance: { width: 1.4, depth: 1.2 } });
    const steps = groundBlockers(porch).find((rect) => rect.z1 === -3 && rect.z0 < -3.35);
    expect(steps).toBeDefined();
    expect(fitGround({ x: -1, z: -4.5, w: 2, d: 1 }, porch)).not.toEqual({ x: -1, z: -4.5, w: 2, d: 1 });
    // The same patch on a flat site, no steps, fits.
    const flat = makeLayout({ width: 8, height: 6, entrance: { width: 1.4, depth: 1.2 } });
    expect(groundFits({ x: -1, z: -4.5, w: 2, d: 1 }, flat)).toBe(true);
  });

  it('keeps off the house beside a party wall', () => {
    const terrace = { ...house, neighbours: { east: true } };
    expect(fitGround({ x: 4, z: -2, w: 2, d: 3 }, terrace)).toBeNull();
    // Behind the row it is garden again.
    expect(groundFits({ x: 4, z: 3, w: 2, d: 2 }, terrace)).toBe(true);
    // The west side is open.
    expect(groundFits({ x: -6, z: -2, w: 2, d: 3 }, terrace)).toBe(true);
  });

  it('snaps drawn corners to the grid and onto a wall line near it', () => {
    expect(groundFromCorners({ x: 4.13, z: -1.04 }, { x: 6.02, z: 1.96 }, house)).toEqual({ x: 4, z: -1, w: 2, d: 3 });
    expect(groundFromCorners({ x: 4.3, z: 0 }, { x: 4.4, z: 2 }, house)).toBeNull();
  });

  it('says why a drawn rectangle adds nothing', () => {
    expect(drawnGround({ x: -1, z: -1 }, { x: 1, z: 1 }, house)).toEqual({ refusal: 'on-house' });
    expect(drawnGround({ x: 5, z: 0 }, { x: 5.1, z: 0.1 }, house)).toEqual({ refusal: 'too-small' });
    const busy = { ...house, grounds: [patch()] };
    expect(drawnGround({ x: 5, z: 0 }, { x: 7, z: 2 }, busy)).toEqual({ refusal: 'on-surface' });
    expect(drawnGround({ x: 6, z: 0 }, { x: 7, z: 2 }, busy)).toEqual({ rect: { x: 6, z: 0, w: 1, d: 2 } });
    const full = { ...house, grounds: Array.from({ length: MAX_GROUNDS }, (_, i) => patch({ id: `g${i}` })) };
    expect(drawnGround({ x: 6, z: 0 }, { x: 7, z: 2 }, full)).toEqual({ refusal: 'too-many' });
  });

  it('gives the right reason past the lot, on a pavement frontage, on the steps and beside a neighbour', () => {
    expect(drawnGround({ x: 11, z: 0 }, { x: 13, z: 2 }, house)).toEqual({ refusal: 'off-lot' });
    const town = { ...house, frontage: 'pavement' as const };
    expect(drawnGround({ x: -2, z: -6 }, { x: 2, z: -4 }, town)).toEqual({ refusal: 'on-pavement' });
    const porch = makeLayout({ width: 8, height: 6, terrain: { frontY: -0.6, backY: -0.6 }, entrance: { width: 1.4, depth: 1.2 } });
    expect(drawnGround({ x: -0.6, z: -4.2 }, { x: 0.6, z: -3.4 }, porch)).toEqual({ refusal: 'on-steps' });
    expect(drawnGround({ x: 4, z: -2 }, { x: 6, z: 1 }, { ...house, neighbours: { east: true } })).toEqual({ refusal: 'by-neighbour' });
  });

  it('lets a covered surface neither block a new one nor an edit', () => {
    // Stored where the grown house now stands: not drawn, so not in the way.
    const covered = patch({ x: 4.5, z: -1, w: 1, d: 2 });
    const grown = { ...makeLayout({ width: 10, height: 6 }), grounds: [covered] };
    expect(drawnGround({ x: 5, z: -1 }, { x: 7, z: 1 }, grown)).toEqual({ rect: { x: 5, z: -1, w: 2, d: 2 } });
    expect(withGroundAdded(grown, patch({ id: 'g2', x: 5, z: -1, w: 2, d: 2 })).grounds).toHaveLength(2);
  });

  it('treats touching surfaces as clear', () => {
    expect(groundsOverlap({ x: 0, z: 0, w: 1, d: 1 }, { x: 1, z: 0, w: 1, d: 1 })).toBe(false);
    expect(groundsOverlap({ x: 0, z: 0, w: 1, d: 1 }, { x: 0.5, z: 0.5, w: 1, d: 1 })).toBe(true);
    expect(overlapsGround({ x: 4, z: -2, w: 2, d: 3 }, [patch()], 'g1')).toBe(false);
  });

  it('shows only the surfaces the house as it stands leaves room for', () => {
    const grounds = [patch(), patch({ id: 'g2', x: -7, z: 0, w: 2, d: 2 })];
    const layout = { ...house, grounds };
    expect(shownGrounds(layout)).toBe(grounds);
    // The house grows over the first one.
    const grown = { ...layout, width: 10 };
    expect(shownGrounds(grown).map((g) => g.id)).toEqual(['g2']);
    expect(groundsSceneKey(makeLayout())).toBe('');
    expect(groundsSceneKey(layout)).toContain('paving');
  });

  it('finds the surface under a point and a disc reaching onto one', () => {
    const grounds = [patch(), patch({ id: 'g2', kind: 'deck', x: 5, z: -1, w: 0.5, d: 0.5 })];
    expect(groundAt(grounds, 5.2, -0.8)?.id).toBe('g2');
    expect(groundAt(grounds, 4.1, 0.5)?.id).toBe('g1');
    expect(groundAt(grounds, 0, 0)).toBeNull();
    expect(discOnGround(grounds, 3.8, 0, 0.3)).toBe(true);
    expect(discOnGround(grounds, 3.6, 0, 0.3)).toBe(false);
  });

  it('says why a stored surface is not drawn', () => {
    expect(groundMisfit({ x: 4, z: -2, w: 2, d: 3 }, house)).toBeNull();
    // The house grew over it.
    expect(groundMisfit({ x: 4, z: -2, w: 2, d: 3 }, makeLayout({ width: 10, height: 6 }))).toBe('on-house');
    expect(groundMisfit({ x: 3, z: -2, w: 2, d: 3 }, house)).toBe('on-house');
    // Past the lot, 6 m round the house.
    expect(groundMisfit({ x: 9, z: 0, w: 2, d: 1 }, house)).toBe('off-lot');
    expect(groundMisfit({ x: 20, z: 0, w: 2, d: 1 }, house)).toBe('off-lot');
  });
});

describe('garden items on a deck (#924)', () => {
  const house = makeLayout({ width: 8, height: 6 });
  // Half a metre off the east wall: past the plinth's band, so it stands its rise.
  const deck = patch({ id: 'd1', kind: 'deck', x: 4.5, z: -2, w: 2, d: 3 });
  // Against the back wall.
  const terrace = patch({ id: 't1', kind: 'deck', x: -2, z: 3, w: 4, d: 2 });
  const paving = patch({ id: 'p1', kind: 'paving', x: -7, z: 0, w: 2, d: 2 });
  const bench = { category: 'outdoor' } as const;

  it('raises a garden item on a free-standing deck, on a flat site and on a slope', () => {
    const flat = { ...house, grounds: [deck, paving] };
    expect(groundStandAt(flat, 5.5, 0)).toBe(DECK_RISE);
    expect(gardenStandY(bench, 0, { x: 5.5, z: 0 }, flat)).toBe(DECK_RISE);
    // Paving and the lawn lie in the ground: a flat site stands nothing up.
    expect(groundStandAt(flat, -6, 1)).toBeNull();
    expect(gardenStandY(bench, 0, { x: -6, z: 1 }, flat)).toBeNull();
    expect(gardenStandY(bench, 0, { x: 5.5, z: 3 }, flat)).toBeNull();
    const hill = { ...flat, terrain: { frontY: 1, backY: 0 } };
    expect(gardenStandY(bench, 0, { x: 5.5, z: 0 }, hill)).toBeCloseTo(groundHeightAt(hill.terrain, 0, 3) + DECK_RISE, 9);
    expect(gardenStandY(bench, 0, { x: -6, z: 1 }, hill)).toBeCloseTo(groundHeightAt(hill.terrain, 1, 3), 9);
  });

  it('lays a deck against the house level with the floor, never above it', () => {
    expect(deckLevel(deck, house)).toBeUndefined();
    expect(deckLevel(paving, house)).toBeUndefined();
    // Flat: level with the floor, so with the lawn too.
    expect(deckLevel(terrace, house)).toBe(0);
    expect(gardenStandY(bench, 0, { x: 0, z: 4 }, { ...house, grounds: [terrace] })).toBe(0);
    // The lot falls away behind the house: a raised terrace at the floor, not the slope's rise.
    const falling = { ...house, terrain: { frontY: 0, backY: -0.8 }, grounds: [terrace] };
    expect(deckLevel(terrace, falling)).toBe(0);
    expect(gardenStandY(bench, 0, { x: 0, z: 4.5 }, falling)).toBe(0);
    // Within the plinth's band of the wall it still counts as against the house.
    expect(deckLevel({ ...terrace, z: 3.3 }, house)).toBe(0);
    // The hill rises over the floor behind the house: a level deck would be buried, so it rides the slope.
    const rising = { ...house, terrain: { frontY: 0, backY: 0.6 }, grounds: [terrace] };
    expect(deckLevel(terrace, rising)).toBeUndefined();
    expect(gardenStandY(bench, 0, { x: 0, z: 4 }, rising)).toBeCloseTo(0.6 + DECK_RISE, 9);
    // The scene key carries the level, so every reader builds the same top.
    const laid = groundsFromSceneKey(groundsSceneKey(falling));
    expect(laid[0]?.level).toBe(0);
    expect(laidGrounds(falling)[0]?.level).toBe(0);
  });

  it('stands an item on the highest deck under its footprint, not only its centre', () => {
    const free = patch({ id: 'f1', kind: 'deck', x: -2, z: 3.5, w: 4, d: 2 });
    const site = { ...house, grounds: [free] };
    const long = { category: 'outdoor' as const, width: 1.5, depth: 0.5 };
    // Centre on the lawn, its far edge short of the deck.
    expect(gardenStandY({ ...long, rotation: 0 }, 0, { x: 0, z: 3.2 }, site)).toBeNull();
    // Turned a quarter, its end reaches onto the deck.
    expect(gardenStandY({ ...long, rotation: Math.PI / 2 }, 0, { x: 0, z: 3.2 }, site)).toBe(DECK_RISE);
    // The centre alone (no size) reads only the centre.
    expect(gardenStandY(bench, 0, { x: 0, z: 3.2 }, site)).toBeNull();
  });

  it('leaves wall pieces, upper storeys and covered decks alone', () => {
    const flat = { ...house, grounds: [deck] };
    expect(gardenStandY({ category: 'decor', type: 'painting' }, 0, { x: 5.5, z: 0 }, flat)).toBeNull();
    expect(gardenStandY(bench, 1, { x: 5.5, z: 0 }, flat)).toBeNull();
    // The house grew over the deck: it isn't drawn, so nothing stands on it.
    const grown = { ...flat, width: 11 };
    expect(groundStandAt(grown, 6, 0)).toBeNull();
    expect(gardenStandY(bench, 0, { x: 6, z: 0 }, grown)).toBeNull();
  });

  it('keys only the drawn decks, from the scene key', () => {
    expect(raisedGroundsKey(groundsSceneKey({ ...house, grounds: [paving] }))).toBe('');
    const key = raisedGroundsKey(groundsSceneKey({ ...house, grounds: [paving, deck] }));
    expect(groundsFromSceneKey(key).map((g) => g.kind)).toEqual(['deck']);
    expect(raisedGroundsKey(groundsSceneKey({ ...house, width: 11, grounds: [deck] }))).toBe('');
    expect(raisedGroundsKey('')).toBe('');
    expect(GROUND_RISE.paving).toBe(0);
  });

  it('pays for the rule only for the surface under the point', () => {
    const many = Array.from({ length: 32 }, (_, i) => patch({ id: `g${i}`, kind: 'deck', x: -7 + (i % 4) * 0.5, z: 3.4 + Math.floor(i / 4) * 0.5, w: 0.4, d: 0.4 }));
    const site = { ...house, grounds: many };
    // A point ON the last deck drawn, which is checked first.
    const last = many[many.length - 1]!;
    const at = { x: last.x + 0.2, z: last.z + 0.1 };
    expect(groundStandAt(site, at.x, at.z)).toBe(DECK_RISE);
    const { cpuMs } = measureCpu(() => {
      for (let i = 0; i < 5000; i++) groundStandAt(site, at.x, at.z);
    });
    expect(cpuMs).toBeLessThan(250);
  });
});

describe('anything standing on a deck stands on its boards (#1142)', () => {
  const house = makeLayout({ width: 8, height: 6 });
  const deck = patch({ id: 'deck', kind: 'deck', x: -3, z: 4, w: 6, d: 4 });
  const flat = { ...house, grounds: [deck] };
  const catalogue = (type: string) => {
    const entry = FURNITURE_CATALOG.find((item) => item.type === type);
    if (!entry) throw new Error(type);
    return entry;
  };

  it('lifts a bistro table, a flowerpot, a person and a dining chair like a picnic table', () => {
    for (const type of ['bistro-table', 'flowerpot', 'person', 'dining-chair', 'picnic-table', 'parasol']) {
      expect(gardenStandY(catalogue(type), 0, { x: 0, z: 6 }, flat), type).toBe(DECK_RISE);
    }
  });

  it('follows the slope off a deck, as a garden piece does', () => {
    const hill = { ...house, terrain: { frontY: 1, backY: 0 } };
    const at = { x: -6, z: 1 };
    expect(gardenStandY(catalogue('bistro-table'), 0, at, hill)).toBeCloseTo(gardenStandY(catalogue('picnic-table'), 0, at, hill)!, 9);
  });

  it('keeps doors, windows, wall cameras and hung pieces at the storey', () => {
    expect(standsOnGarden(catalogue('flowerpot'))).toBe(true);
    for (const type of ['door', 'window', 'security-camera', 'painting', 'pendant-light']) {
      expect(standsOnGarden(catalogue(type)), type).toBe(false);
      expect(gardenStandY(catalogue(type), 0, { x: 0, z: 6 }, flat), type).toBeNull();
    }
  });

  it('stands them inside the house on the floor, as before', () => {
    expect(gardenStandY(catalogue('bistro-table'), 0, { x: 0, z: 0 }, flat)).toBeNull();
  });
});

describe('a piece resting on a table outside stands on the table (#1142)', () => {
  const placed = (type: string, id: string, x: number, z: number, extra: Partial<FurnitureItem> = {}): FurnitureItem => {
    const entry = FURNITURE_CATALOG.find((item) => item.type === type)!;
    return makeItem({ id, type, name: entry.name, category: entry.category, width: entry.width, depth: entry.depth, height: entry.height, position: { x, z }, rotation: 0, ...extra });
  };
  /** Where the scene stands a piece: its stack's ground, else the floor, plus the surface it rests on. */
  const sceneY = (item: FurnitureItem, items: FurnitureItem[], site: Parameters<typeof stackStandY>[3]) => (stackStandY(item, items, 0, site) ?? 0) + restElevation(item, items);

  it('on a table straddling a deck edge, the pot on its off-deck half stays on the tabletop', () => {
    const house = makeLayout({ width: 8, height: 6 });
    const site = { ...house, grounds: [patch({ id: 'd', kind: 'deck', x: 5, z: -1, w: 2, d: 2 })] };
    const table = placed('dining-table', 't', 5, 0);
    const pot = placed('flowerpot', 'p', 4.6, 0, { restsOn: 't' });
    const items = [table, pot];
    const tableY = sceneY(table, items, site);
    expect(tableY).toBe(DECK_RISE);
    expect(sceneY(pot, items, site)).toBeCloseTo(tableY + table.height, 9);
  });

  it('on a table on a slope, a pot off its centre stays on the tabletop', () => {
    const house = makeLayout({ width: 8, height: 6, terrain: { frontY: -1, backY: 1 } });
    const table = placed('dining-table', 't', 6, 0);
    const pot = placed('flowerpot', 'p', 6, 0.35, { restsOn: 't' });
    const items = [table, pot];
    expect(sceneY(pot, items, house)).toBeCloseTo(sceneY(table, items, house) + table.height, 9);
  });

  it('the ghost and the drag stand a piece on a surface where the drop stands it', () => {
    const house = makeLayout({ width: 8, height: 6 });
    const site = { ...house, grounds: [patch({ id: 'd', kind: 'deck', x: 5, z: -1, w: 2, d: 2 })] };
    const table = placed('dining-table', 't', 5.4, 0);
    const pot = placed('flowerpot', 'p', 4.7, 0.2);
    const spot = surfaceUnder(pot, pot.position!, [table]);
    expect(spot?.on).toBe('t');
    // The ghost and the drag preview: the spot's height over the stack's ground.
    const preview = (stackStandY(withRest(pot, spot, [table]), [table], 0, site) ?? 0) + spot!.height;
    // The drop: the stored piece, as the scene stands it.
    const dropped = withRest(pot, spot, [table]);
    expect(preview).toBeCloseTo(sceneY(dropped, [table, dropped], site), 9);
    expect(preview).toBeCloseTo(DECK_RISE + table.height, 9);
  });
});

describe('surfaces never overlap on screen (#1140)', () => {
  const house = makeLayout({ width: 8, height: 6 });
  const a = patch({ id: 'A', kind: 'paving', x: 4, z: -2, w: 4, d: 4 });
  const b = patch({ id: 'B', kind: 'paving', x: 5, z: -2, w: 3, d: 4 });
  // X, Y, Z in a row: Y overlaps both, X and Z don't touch.
  const x = patch({ id: 'X', x: 4.5, z: -2, w: 1, d: 2 });
  const y = patch({ id: 'Y', x: 5, z: -2, w: 1, d: 2 });
  const z = patch({ id: 'Z', x: 5.8, z: -2, w: 1.2, d: 2 });

  it('draws the later of two overlapping surfaces only, whatever the edit order', () => {
    // A was covered by a wider house when B was drawn where it lay; the house shrank back.
    const site = { ...house, grounds: [a, b] };
    expect(shownGrounds(site).map((g) => g.id)).toEqual(['B']);
    expect(groundMisfit(a, site)).toBe('on-surface');
    expect(groundMisfit(b, site)).toBeNull();
    // A rectangle that isn't a stored surface has no say.
    expect(groundMisfit({ x: a.x, z: a.z, w: a.w, d: a.d }, site)).toBeNull();
    // While the house covers A, B is the one drawn, as before.
    expect(shownGrounds({ ...site, width: 10 }).map((g) => g.id)).toEqual(['B']);
  });

  it('stands items on the drawn surface only', () => {
    const deckA = { ...a, kind: 'deck' as const, x: 4.5, w: 3.5 };
    // The deck stored later: drawn, and the paving under it isn't.
    const site = { ...house, grounds: [b, deckA] };
    expect(laidGrounds(site).map((g) => g.id)).toEqual(['A']);
    expect(groundStandAt(site, 6, 0)).toBe(DECK_RISE);
    // The paving stored later: nothing stands up.
    const reversed = { ...house, grounds: [deckA, b] };
    expect(groundStandAt(reversed, 6, 0)).toBeNull();
    expect(gardenStandY({ category: 'outdoor' }, 0, { x: 6, z: 0 }, reversed)).toBeNull();
  });

  it('a hidden surface hides nothing', () => {
    const site = { ...house, grounds: [x, y, z] };
    expect(shownGrounds(site).map((g) => g.id)).toEqual(['X', 'Z']);
    expect(groundStandAt({ ...site, grounds: [{ ...x, kind: 'deck' }, y, z] }, 4.7, -1)).toBe(DECK_RISE);
  });

  it('refuses a move that would bring a hidden surface back over a drawn one', () => {
    const layout = { ...house, grounds: [x, y, z] };
    // Z away to the west: Y would come back over X.
    expect(withGroundUpdated(layout, 'Z', { x: -7 })).toBe(layout);
    // A move that keeps Y under Z is fine.
    const nudged = withGroundUpdated(layout, 'Z', { z: -2.5 });
    expect(nudged).not.toBe(layout);
    expect(shownGrounds(nudged).map((g) => g.id)).toEqual(['X', 'Z']);
  });

  it('lets a hidden surface change kind, or move clear and show', () => {
    const layout = { ...house, grounds: [a, b] };
    expect(withGroundUpdated(layout, 'A', { kind: 'deck' }).grounds?.[0]?.kind).toBe('deck');
    const moved = withGroundUpdated(layout, 'A', { z: 3.5 });
    expect(moved).not.toBe(layout);
    expect(shownGrounds(moved).map((g) => g.id)).toEqual(['A', 'B']);
  });

  it('stays cheap with every surface on every other', () => {
    const grounds = Array.from({ length: MAX_GROUNDS }, (_, i) => patch({ id: `g${i}`, kind: 'deck', x: 5 + i * 0.01, z: -2, w: 2, d: 2 }));
    const site = { ...house, grounds };
    expect(shownGrounds(site).map((g) => g.id)).toEqual([`g${MAX_GROUNDS - 1}`]);
    const { cpuMs } = measureCpu(() => {
      for (let i = 0; i < 200; i++) {
        shownGrounds(site);
        gardenStandY({ category: 'outdoor', width: 1, depth: 1 }, 0, { x: 6, z: -1 }, site);
      }
    });
    expect(cpuMs).toBeLessThan(250);
  });
});
