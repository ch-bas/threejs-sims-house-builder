import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../__testfixtures__/fixtures';
import { stairRise } from '../storeys';
import { buildHouseWorld } from './house-world';
import type { FurnitureItem } from '../types';

// Where a client walker gets on and off a flight (#1180). Since the landing
// shapes these come from the stair layout itself (`stairEndsLocal`,
// `stairHeadEdge`, `stairToWorld`): a mirrored winder's ends are mirrored
// too, and a winder too shallow to turn is walked as the straight flight it
// is laid out as. Before, both were placed as an unmirrored winder.

const winder = (overrides: Partial<FurnitureItem> = {}): FurnitureItem =>
  makeItem({ id: 'w', type: 'stairs', name: 'Winder Stairs', width: 2, depth: 2.6, height: 3, position: { x: 1, z: 0.5 }, rotation: 0, stairsShape: 'winder', ...overrides });

function link(item: FurnitureItem) {
  const layout = makeLayout({ width: 10, height: 10, floors: [makeFloor({ items: [item] }), makeFloor({ id: 'f1' })] });
  const [stair] = buildHouseWorld(layout).stairs;
  return { stair: stair!, rise: stairRise(item, layout.floors[0]) };
}

describe('the career walker’s stair ends', () => {
  it('a winder starts up its −x half and comes off the return flight’s head', () => {
    const { stair } = link(winder());
    expect(stair.lower.x).toBeCloseTo(0.5);
    expect(stair.lower.z).toBeCloseTo(0.5 - 1.3 - 0.35);
    // The return flight's head on its +x half, a margin and a step past it toward −z.
    expect(stair.upper.x).toBeCloseTo(1.5);
    expect(stair.upper.z).toBeLessThan(stair.lower.z + 2.6);
    expect(stair.upper.floor).toBe(1);
  });

  it('a mirrored winder has its ends mirrored too', () => {
    const plain = link(winder()).stair;
    const { stair } = link(winder({ mirrored: true }));
    expect(stair.lower.x).toBeCloseTo(2 - plain.lower.x);
    expect(stair.lower.z).toBeCloseTo(plain.lower.z);
    expect(stair.upper.x).toBeCloseTo(2 - plain.upper.x);
    expect(stair.upper.z).toBeCloseTo(plain.upper.z);
  });

  it('a winder too shallow to turn is walked as the straight flight it is laid out as', () => {
    const { stair, rise } = link(winder({ depth: 0.7 }));
    expect(stair.lower.x).toBeCloseTo(1);
    expect(stair.lower.z).toBeCloseTo(0.5 - 0.35 - 0.35);
    expect(stair.upper.x).toBeCloseTo(1);
    expect(stair.upper.z).toBeCloseTo(0.5 + 0.35 + 0.05 + 0.35);
    expect(stair.length).toBeCloseTo(Math.hypot(0.7, rise));
  });
});
