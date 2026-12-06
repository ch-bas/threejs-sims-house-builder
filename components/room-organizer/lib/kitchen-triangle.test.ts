import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { checkKitchens, isKitchenRoom, kitchenAisles, kitchenClashes, kitchenHasIssues, storeyKitchens } from './kitchen-triangle';
import { MAX_ROOM_WALLS } from './room-detect';
import type { FurnitureItem, RoomLayout } from './types';

const unit = (id: string, type: string, x: number, z: number, width: number, depth: number, rotation = 0, extra: Partial<FurnitureItem> = {}): FurnitureItem =>
  makeItem({ id, type, name: type, category: 'kitchen', width, depth, height: 0.9, position: { x, z }, rotation, ...extra });
const sink = (x: number, z: number, rotation = 0) => unit('sink', 'kitchen-sink', x, z, 0.9, 0.6, rotation);
const hob = (x: number, z: number, rotation = 0) => unit('hob', 'stove', x, z, 0.7, 0.65, rotation);
const fridge = (x: number, z: number, rotation = 0) => unit('fridge', 'fridge', x, z, 0.7, 0.7, rotation, { height: 1.8 });
const house = (width: number, height: number, items: FurnitureItem[]): RoomLayout => makeLayout({ width, height, floors: [makeFloor({ items })] });

describe('checkKitchens (#1108)', () => {
  it('measures a U-shaped kitchen inside every guideline', () => {
    // 3 × 5 m: the sink on the north wall, the hob west, the fridge east.
    const [kitchen] = checkKitchens(house(3, 5, [sink(0, -2.2), hob(-1.175, -0.8, Math.PI / 2), fridge(1.15, -0.8, -Math.PI / 2)]), 0);
    const triangle = kitchen!.triangle!;
    expect(triangle.shape).toBe('standard');
    expect(triangle.points.sink.z).toBeCloseTo(-1.9);
    expect(triangle.points.hob.x).toBeCloseTo(-0.85);
    expect(triangle.legs.map((leg) => leg.verdict)).toEqual(['ok', 'ok', 'ok']);
    expect(triangle.legs.find((leg) => leg.from === 'hob')!.length).toBeCloseTo(1.65);
    expect(triangle.total).toBeCloseTo(4.4, 1);
    expect(triangle.totalVerdict).toBe('ok');
    expect(kitchen!.aisles.map((aisle) => [Number(aisle.width.toFixed(2)), aisle.verdict])).toEqual([[1.65, 'ok']]);
    expect(kitchenHasIssues(kitchen!)).toBe(false);
  });

  it('flags a leg that is too long, and relaxes the minimum for a one-wall kitchen', () => {
    const [kitchen] = checkKitchens(house(5, 5, [sink(1.5, -2.2), hob(-1, -2.175), fridge(-1.8, -2.15)]), 0);
    const triangle = kitchen!.triangle!;
    expect(triangle.shape).toBe('one-wall');
    // Hob to fridge is 0.8 m: short for a triangle, fine on one wall.
    expect(triangle.legs.map((leg) => `${leg.from}-${leg.to}:${leg.verdict}`)).toEqual(['sink-hob:ok', 'hob-fridge:ok', 'fridge-sink:long']);
    expect(triangle.totalVerdict).toBe('ok');
    expect(kitchenHasIssues(kitchen!)).toBe(true);
  });

  it('flags short legs and a short total in a standard kitchen', () => {
    // An L: the fridge round the corner, everything bunched up.
    const [kitchen] = checkKitchens(house(5, 5, [sink(-1, -2.2), hob(-1.9, -2.175), fridge(-2.15, -1.2, Math.PI / 2)]), 0);
    const triangle = kitchen!.triangle!;
    expect(triangle.shape).toBe('standard');
    expect(triangle.legs.some((leg) => leg.verdict === 'short')).toBe(true);
    expect(triangle.totalVerdict).toBe('short');
  });

  it('reads a galley and its aisle', () => {
    // 4 × 2.4 m: sink and fridge along the north wall, the hob facing them.
    const layout = house(4, 2.4, [sink(0.5, -0.9), fridge(-1.4, -0.85), hob(0, 0.875, Math.PI)]);
    const [kitchen] = checkKitchens(layout, 0);
    expect(kitchen!.triangle!.shape).toBe('galley');
    expect(kitchen!.aisles).toHaveLength(1);
    expect(kitchen!.aisles[0]!.width).toBeCloseTo(1.15);
    expect(kitchen!.aisles[0]!.verdict).toBe('tight');
    const narrow = checkKitchens(house(4, 2.4, [sink(0.5, -0.9), fridge(-1.4, -0.85), hob(0, 0.7, Math.PI)]), 0)[0]!;
    expect(narrow.aisles[0]!.verdict).toBe('narrow');
    expect(kitchenHasIssues(narrow)).toBe(true);
  });

  it('names what a kitchen lacks for a triangle', () => {
    const [kitchen] = checkKitchens(house(5, 5, [hob(-1, -2.175), fridge(-1.8, -2.15), unit('counter', 'counter', 1, -2.2, 1.2, 0.6)]), 0);
    expect(kitchen!.missing).toEqual(['sink']);
    expect(kitchen!.triangle).toBeNull();
  });

  it('finds no kitchen in a room without one, nor past the wall cut-off', () => {
    expect(checkKitchens(house(5, 5, [unit('bed', 'bed', 0, 0, 1.6, 2)]), 0)).toEqual([]);
    const walls = Array.from({ length: MAX_ROOM_WALLS + 1 }, (_, i) => ({ id: `w${i}`, x1: 2, z1: -1 + i * 0.001, x2: 2.2, z2: -1 + i * 0.001 }));
    const capped = makeLayout({ width: 5, height: 5, floors: [makeFloor({ interiorWalls: walls, items: [sink(1.5, -2.2), hob(-1, -2.175), fridge(-1.8, -2.15)] })] });
    expect(checkKitchens(capped, 0)).toEqual([]);
  });

  it('checks each room on its own', () => {
    const layout = makeLayout({
      width: 8,
      height: 5,
      floors: [makeFloor({ interiorWalls: [{ id: 'w', x1: 0, z1: -2.5, x2: 0, z2: 2.5 }], items: [sink(-1, -2.2), hob(1, -2.175), fridge(-3.5, -2.15)] })],
    });
    // The hob is next door: the west room has no hob, and isn't a kitchen by its furniture either.
    expect(checkKitchens(layout, 0)).toEqual([]);
  });

  it('counts a room by its fixtures, whatever else stands in it', () => {
    // A fridge, a hob and a counter make a kitchen even with a toilet and basin beside them.
    const items = [hob(-1, -2.175), fridge(-1.8, -2.15), unit('c', 'counter', 1, -2.2, 1.2, 0.6), unit('wc', 'toilet', 2, 2, 0.4, 0.7), unit('b', 'bathroom-sink', 1, 2, 0.6, 0.45)];
    const [kitchen] = checkKitchens(house(5, 5, items), 0);
    expect(kitchen?.missing).toEqual(['sink']);
    expect(isKitchenRoom(items)).toBe(true);
    expect(isKitchenRoom([unit('wc', 'toilet', 0, 0, 0.4, 0.7)])).toBe(false);
  });

  it('skips a storey with no sink, hob or fridge', () => {
    expect(checkKitchens(house(5, 5, [unit('c', 'counter', 0, 0, 1.2, 0.6)]), 0)).toEqual([]);
  });

  it('keeps the checks per layout object', () => {
    const layout = house(5, 5, [sink(1.5, -2.2), hob(-1, -2.175), fridge(-1.8, -2.15)]);
    expect(storeyKitchens(layout, 0)).toBe(storeyKitchens(layout, 0));
  });
});

describe('kitchenAisles and kitchenClashes (#1108)', () => {
  it('measures the aisle between a run and an island', () => {
    const aisles = kitchenAisles([unit('counter', 'counter', 0, -1, 1.2, 0.6), unit('island', 'kitchen-island', 0, 0.5, 1.8, 0.9)]);
    expect(aisles).toHaveLength(1);
    expect(aisles[0]!.width).toBeCloseTo(0.75);
    expect(aisles[0]!.verdict).toBe('narrow');
  });

  it('keeps one aisle per pair of runs, at its narrowest', () => {
    // Two runs of three units each across a galley; the south run's middle unit stands proud.
    const north = [-1.2, 0, 1.2].map((x, i) => unit(`n${i}`, 'counter', x, -1, 1.2, 0.6));
    const south = [-1.2, 0, 1.2].map((x, i) => unit(`s${i}`, 'counter', x, i === 1 ? 0.4 : 0.5, 1.2, i === 1 ? 0.8 : 0.6, Math.PI));
    const aisles = kitchenAisles([...north, ...south]);
    expect(aisles).toHaveLength(1);
    expect(aisles[0]!.width).toBeCloseTo(0.7);
    // Two separate runs facing the same one: two aisles, even at the same gap.
    const apart = kitchenAisles([unit('n', 'counter', 0, -1, 4, 0.6), unit('s1', 'counter', -1.5, 0.5, 0.8, 0.6, Math.PI), unit('s2', 'counter', 1.5, 0.5, 0.8, 0.6, Math.PI)]);
    expect(apart).toHaveLength(2);
  });

  it('ignores units side by side, and runs too far apart', () => {
    expect(kitchenAisles([unit('a', 'counter', 0, 0, 1.2, 0.6), unit('b', 'counter', 1.2, 0, 1.2, 0.6)])).toEqual([]);
    expect(kitchenAisles([unit('a', 'counter', 0, -2, 1.2, 0.6), unit('b', 'counter', 0, 2, 1.2, 0.6, Math.PI)])).toEqual([]);
  });

  it('flags a dishwasher opening into an island', () => {
    const clashes = kitchenClashes([unit('dw', 'dishwasher', 0, -0.9, 0.6, 0.6), unit('island', 'kitchen-island', 0, 0.2, 1.8, 0.9)]);
    expect(clashes.map((clash) => [clash.itemId, clash.withId, clash.withDoor])).toEqual([['dw', 'island', false]]);
  });

  it('flags two appliance doors that open into each other, once', () => {
    const clashes = kitchenClashes([fridge(0, 0), unit('dw', 'dishwasher', -0.65, 0.75, 0.6, 0.6, Math.PI / 2)]);
    expect(clashes.map((clash) => [clash.itemId, clash.withId, clash.withDoor])).toEqual([['fridge', 'dw', true]]);
  });

  it('leaves rugs and people out of it', () => {
    const rug = makeItem({ id: 'rug', type: 'rug', width: 2, depth: 2, height: 0.01, position: { x: 0, z: 0.8 } });
    const person = makeItem({ id: 'p', type: 'person', category: 'people', width: 0.5, depth: 0.3, height: 1.7, position: { x: 0, z: 0.6 } });
    expect(kitchenClashes([fridge(0, 0), rug, person])).toEqual([]);
  });
});
