import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { BUILDER_LINGER, KNOCK_HAND_SIDE, builderPhase, builderSpot, wallKey, wallKeyOn, wallKnock, wallStep } from './builder-visit';
import { DELIVERY_KNOCK, knockClipTime, knockHits } from './delivery-visit';
import { isFreeAt, buildNpcNav } from './npc-path';
import { INTERIOR_WALL_THICKNESS } from './opening-snap';
import { BUILDER_BODY, WORK_BODIES } from './person-measures';
import type { FurnitureItem, InteriorWall, RoomLayout } from './types';

// #1207: the builder on site while partitions are drawn.

/** A partition across an 8 × 8 m house, east to west at z = 0. */
const WALL: InteriorWall = { id: 'w1', x1: -2, z1: 0, x2: 2, z2: 0 };

function house(walls: InteriorWall[], items: FurnitureItem[] = []): RoomLayout {
  return makeLayout({ width: 8, height: 8, floors: [makeFloor({ items, interiorWalls: walls })] });
}

describe('builderSpot', () => {
  it('stands at the wall, its knock step out, facing it, on the side the camera looks from', () => {
    for (const skeleton of ['female', 'male'] as const) {
      const south = builderSpot(house([WALL]), 0, WALL, skeleton, { x: 0, z: 9 })!;
      expect(south).not.toBeNull();
      expect(south.z).toBeCloseTo(wallStep(skeleton));
      // Facing -z, back to the wall's south face.
      expect(Math.cos(south.facing)).toBeCloseTo(-1);
      expect(Math.abs(south.x)).toBeLessThan(1);
      const north = builderSpot(house([WALL]), 0, WALL, skeleton, { x: 0, z: -9 })!;
      expect(north.z).toBeCloseTo(-wallStep(skeleton));
      expect(Math.cos(north.facing)).toBeCloseTo(1);
      expect(north.wallId).toBe('w1');
      expect(north.key).toBe(wallKey(WALL));
    }
  });

  it('keeps the knocking hand over the wall, whichever way the wall was drawn', () => {
    for (const wall of [WALL, { ...WALL, x1: 2, x2: -2 }]) {
      for (const viewer of [{ x: 0, z: 9 }, { x: 0, z: -9 }]) {
        const spot = builderSpot(house([wall]), 0, wall, 'female', viewer)!;
        // The right hand: (-cos, sin) of the facing.
        const handX = spot.x - Math.cos(spot.facing) * KNOCK_HAND_SIDE;
        expect(handX).toBeGreaterThan(-2);
        expect(handX).toBeLessThan(2);
      }
    }
  });

  it('moves along the wall past a cupboard in the way, then to the far side', () => {
    const cupboard = makeItem({ id: 'c', type: 'wardrobe', width: 1.2, depth: 0.6, height: 2, position: { x: 0, z: 0.4 } });
    const along = builderSpot(house([WALL], [cupboard]), 0, WALL, 'female', { x: 0, z: 9 })!;
    expect(along.z).toBeGreaterThan(0);
    expect(Math.abs(along.x)).toBeGreaterThan(0.6);
    // A sideboard along the whole south face: the north side.
    const long = makeItem({ id: 'l', type: 'wardrobe', width: 4, depth: 0.5, height: 1, position: { x: 0, z: 0.35 } });
    const far = builderSpot(house([WALL], [long]), 0, WALL, 'female', { x: 0, z: 9 })!;
    expect(far.z).toBeLessThan(0);
  });

  it('stands on a free cell of the walkers grid, never in a narrow gap between walls', () => {
    const spot = builderSpot(house([WALL]), 0, WALL, 'male')!;
    const nav = buildNpcNav({ items: [], interiorWalls: [WALL], keepOut: [], roomWidth: 8, roomDepth: 8 })!;
    expect(isFreeAt(nav, spot.x, spot.z)).toBe(true);
    // Two more partitions 0.6 m either side: no room to stand and knock.
    const hemmed = [WALL, { id: 'a', x1: -2, z1: 0.6, x2: 2, z2: 0.6 }, { id: 'b', x1: -2, z1: -0.6, x2: 2, z2: -0.6 }];
    expect(builderSpot(house(hemmed), 0, WALL, 'male')).toBeNull();
  });

  it('gives up on a wall too short to knock on, or a storey that is not there', () => {
    const stub = { id: 's', x1: 0, z1: 0, x2: 0.3, z2: 0 };
    expect(builderSpot(house([stub]), 0, stub, 'female')).toBeNull();
    expect(builderSpot(house([WALL]), 3, WALL, 'female')).toBeNull();
  });
});

describe('wallKeyOn', () => {
  it('changes when the wall moves and is null once it is gone', () => {
    expect(wallKeyOn(house([WALL]), 0, 'w1')).toBe(wallKey(WALL));
    expect(wallKeyOn(house([{ ...WALL, z1: 0.5, z2: 0.5 }]), 0, 'w1')).not.toBe(wallKey(WALL));
    expect(wallKeyOn(house([]), 0, 'w1')).toBeNull();
  });
});

describe('wallKnock', () => {
  it('plays each skeleton its own take: the delivery timing on the male one, the take as it is on the female one', () => {
    const male = wallKnock('male');
    expect(male.duration).toBe(DELIVERY_KNOCK);
    expect(male.hits).toEqual(knockHits());
    expect(male.clipTime(1)).toBe(knockClipTime(1));
    const female = wallKnock('female');
    expect(female.hits).toHaveLength(3);
    // Never past its knock, never before the take's start.
    expect(female.clipTime(-1)).toBeCloseTo(0.1);
    expect(female.clipTime(99)).toBeCloseTo(0.1 + female.duration);
    for (const hit of female.hits) expect(hit).toBeLessThan(female.duration);
  });

  it('stands the knock step out: the reach past the wall face, a little short', () => {
    for (const skeleton of ['female', 'male'] as const) {
      expect(wallStep(skeleton) - INTERIOR_WALL_THICKNESS / 2 - wallKnock(skeleton).reach).toBeGreaterThan(0);
      expect(wallStep(skeleton) - INTERIOR_WALL_THICKNESS / 2 - wallKnock(skeleton).reach).toBeLessThan(0.03);
    }
  });

  it('knocks, then looks round, and the stay outlasts the knock', () => {
    const knock = wallKnock('female');
    expect(builderPhase(0, knock)).toBe('knock');
    expect(builderPhase(knock.duration + 0.01, knock)).toBe('look');
    expect(BUILDER_LINGER).toBeGreaterThan(knock.duration * 3);
  });

  it('the builder is one of the work bodies', () => {
    expect(WORK_BODIES.some((spec) => spec.name === BUILDER_BODY)).toBe(true);
  });
});
