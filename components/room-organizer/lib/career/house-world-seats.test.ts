import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../__testfixtures__/fixtures';
import { buildNpcNav, seatGround } from '../npc-path';
import { findNpcSeats } from '../npc-seats';
import { buildHouseWorld } from './house-world';

// The career's walkers read the seats as the live walkers do (`seatGround`):
// a chair facing an outer wall stands its walker clear of the wall.

describe('the career walker’s seats', () => {
  it('are found on the ground the live walkers use, outer walls included', () => {
    // A 4 m deep house; the chair's front 0.3 m from the south wall.
    const chair = makeItem({ id: 'c', type: 'chair', width: 0.45, depth: 0.45, height: 0.9, position: { x: 0, z: 2 - 0.3 - 0.225 }, rotation: 0 });
    const layout = makeLayout({ width: 4, height: 4, floors: [makeFloor({ items: [chair] })] });
    const [seat] = buildHouseWorld(layout).storeys[0]!.seats;
    expect(seat!.standRoom).toBeDefined();
    const nav = buildNpcNav({ items: [chair], interiorWalls: [], keepOut: [], roomWidth: 4, roomDepth: 4 })!;
    expect(seat!.standRoom).toBeCloseTo(findNpcSeats([chair], seatGround(nav))[0]!.standRoom!, 9);
  });
});
