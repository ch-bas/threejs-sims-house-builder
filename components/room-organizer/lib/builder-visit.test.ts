import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { BUILDER_LINGER, builderFigure, builderPhase, builderSpot, spotStillStands, wallKey, wallKeyOn, wallKnock, wallStep } from './builder-visit';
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
        const handX = spot.x - Math.cos(spot.facing) * wallKnock('female').handSide;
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

describe('builderSpot and the viewer', () => {
  it('takes a spot no other partition hides from the camera before one that one does', () => {
    // Two parallel partitions, the camera south of both: knocking on the
    // north one from its south side puts the builder between them, seen
    // over the south one only if no partition crosses the line of sight.
    const north = { id: 'n', x1: -2, z1: -2, x2: 2, z2: -2 };
    const south = { id: 's', x1: -3, z1: 0, x2: 1, z2: 0 };
    const viewer = { x: 0, z: 9 };
    const spot = builderSpot(house([north, south]), 0, north, 'female', viewer)!;
    // Past the south wall's east end, where the line to the camera is clear.
    expect(spot.x).toBeGreaterThan(1);
    // Without a viewer, the middle as before.
    expect(Math.abs(builderSpot(house([north, south]), 0, north, 'female')!.x)).toBeLessThan(0.01);
  });

  it('still stands somewhere hidden when nowhere is in view', () => {
    const north = { id: 'n', x1: -2, z1: -2, x2: 2, z2: -2 };
    const south = { id: 's', x1: -4, z1: 0, x2: 4, z2: 0 };
    expect(builderSpot(house([north, south]), 0, north, 'female', { x: 0, z: 9 })).not.toBeNull();
  });
});

describe('spotStillStands', () => {
  const spot = () => builderSpot(house([WALL]), 0, WALL, 'female', { x: 0, z: 9 })!;

  it('keeps them while the house around them is unchanged, or changed elsewhere', () => {
    expect(spotStillStands(house([WALL]), 0, spot())).toBe(true);
    const elsewhere = { id: 'e', x1: 3, z1: -3, x2: 3, z2: 3 };
    expect(spotStillStands(house([WALL, elsewhere]), 0, spot())).toBe(true);
  });

  it('ends the stay when a short wall is drawn through them (#1207 review)', () => {
    const at = spot();
    // A 0.28 m stub across where they stand: no new spot by it either.
    const stub = { id: 'stub', x1: at.x + 0.03, z1: at.z - 0.14, x2: at.x + 0.03, z2: at.z + 0.14 };
    expect(builderSpot(house([WALL, stub]), 0, stub, 'female', { x: 0, z: 9 })).toBeNull();
    expect(spotStillStands(house([WALL, stub]), 0, at)).toBe(false);
  });

  it('ends it when a cupboard goes where they stand, or their wall moves or goes', () => {
    const at = spot();
    const cupboard = makeItem({ id: 'c', type: 'wardrobe', width: 1, depth: 0.6, height: 2, position: { x: at.x, z: at.z } });
    expect(spotStillStands(house([WALL], [cupboard]), 0, at)).toBe(false);
    expect(spotStillStands(house([{ ...WALL, z1: 0.2, z2: 0.2 }]), 0, at)).toBe(false);
    expect(spotStillStands(house([]), 0, at)).toBe(false);
  });
});

describe('builderFigure', () => {
  it('takes the knock from the skeleton of the builder\'s own rig, not the name', () => {
    const female = builderFigure([{ name: 'female', skeleton: 'female' as const }, { name: BUILDER_BODY, skeleton: 'female' as const }])!;
    expect(female.body.name).toBe(BUILDER_BODY);
    expect(female.knock).toBe(wallKnock('female'));
    expect(female.step).toBe(wallStep('female'));
    // Were the builder rebuilt on the male rig, they would play the male take.
    const male = builderFigure([{ name: BUILDER_BODY, skeleton: 'male' as const }])!;
    expect(male.knock).toBe(wallKnock('male'));
    expect(male.skeleton).toBe('male');
  });

  it('is null until the work clothes are in: no everyday body stands in', () => {
    expect(builderFigure([{ name: 'female', skeleton: 'female' as const }, { name: 'male', skeleton: 'male' as const }])).toBeNull();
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
