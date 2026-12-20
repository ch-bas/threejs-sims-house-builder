import { describe, expect, it } from 'vitest';
import { makeItem, makeUnplacedItem } from './__testfixtures__/fixtures';
import { FURNITURE_CATALOG, ROOM_TEMPLATES } from './constants';
import { rotatedHalfExtents } from './footprint';
import {
  autoOrganize,
  boundingRadius,
  footprintArea,
  hasCollisions,
  itemInBounds,
  itemsOverlap,
  openingUnderDecor,
  snapToGrid,
} from './geometry';

describe('boundingRadius', () => {
  it('is the half-diagonal of the footprint', () => {
    expect(boundingRadius({ width: 4, depth: 3 })).toBeCloseTo(2.5, 10); // hypot(2,1.5)
  });
});

describe('rotatedHalfExtents', () => {
  it('equals half the raw dims at 0 rotation', () => {
    expect(rotatedHalfExtents({ width: 2, depth: 4, rotation: 0 })).toEqual({ halfW: 1, halfD: 2 });
  });

  it('swaps width/depth extents at 90°', () => {
    const e = rotatedHalfExtents({ width: 2, depth: 4, rotation: Math.PI / 2 });
    expect(e.halfW).toBeCloseTo(2, 10);
    expect(e.halfD).toBeCloseTo(1, 10);
  });

  it('at 45° a unit square spans its diagonal', () => {
    const e = rotatedHalfExtents({ width: 1, depth: 1, rotation: Math.PI / 4 });
    expect(e.halfW).toBeCloseTo(Math.SQRT2 / 2, 10);
    expect(e.halfD).toBeCloseTo(Math.SQRT2 / 2, 10);
  });
});

describe('itemsOverlap — OBB via SAT', () => {
  it('detects two axis-aligned boxes overlapping', () => {
    const a = makeItem({ id: 'a', width: 2, depth: 2, position: { x: 0, z: 0 } });
    const b = makeItem({ id: 'b', width: 2, depth: 2, position: { x: 1, z: 0 } });
    expect(itemsOverlap(a, b)).toBe(true);
  });

  it('reports no overlap for clearly separated boxes', () => {
    const a = makeItem({ id: 'a', width: 1, depth: 1, position: { x: 0, z: 0 } });
    const b = makeItem({ id: 'b', width: 1, depth: 1, position: { x: 5, z: 0 } });
    expect(itemsOverlap(a, b)).toBe(false);
  });

  it('returns false when either item lacks a position', () => {
    const a = makeUnplacedItem({ id: 'a' });
    const b = makeItem({ id: 'b', position: { x: 0, z: 0 } });
    expect(itemsOverlap(a, b)).toBe(false);
  });

  it('thin bars: SAT separates a diagonal gap the bounding-circle broad phase misses', () => {
    // Two long thin bars both aligned along +X (spanning x∈[-2,2], z∈[-0.1,0.1]),
    // stacked with a vertical gap of ~1.2m. Their bounding circles (radius ~2)
    // overlap because the bars are long, but the oriented boxes are clearly apart.
    const a = makeItem({ id: 'a', width: 4, depth: 0.2, rotation: 0, position: { x: 0, z: 0 } });
    const b = makeItem({ id: 'b', width: 4, depth: 0.2, rotation: 0, position: { x: 0, z: 1.4 } });
    const dist = Math.hypot(0, 1.4);
    // Broad phase (circles) passes: distance 1.4 < r_a + r_b ≈ 4.0.
    expect(dist).toBeLessThan(boundingRadius(a) + boundingRadius(b));
    // SAT rejects: the bars' z-ranges [-0.1,0.1] and [1.3,1.5] don't touch.
    expect(itemsOverlap(a, b)).toBe(false);
  });

  it('a 45°-rotated square overlaps a box its corner pokes into', () => {
    const a = makeItem({ id: 'a', width: 2, depth: 2, rotation: Math.PI / 4, position: { x: 0, z: 0 } });
    // Corner of the rotated square reaches ~sqrt(2) ≈ 1.414 along +X.
    const b = makeItem({ id: 'b', width: 1, depth: 1, rotation: 0, position: { x: 1.6, z: 0 } });
    expect(itemsOverlap(a, b)).toBe(true);
  });
});

describe('itemInBounds', () => {
  const W = 10;
  const D = 10;

  it('is true for an item well inside the room', () => {
    expect(itemInBounds(makeItem({ width: 2, depth: 2, position: { x: 0, z: 0 } }), W, D)).toBe(true);
  });

  it('is false when the footprint crosses a wall', () => {
    expect(itemInBounds(makeItem({ width: 2, depth: 2, position: { x: 4.5, z: 0 } }), W, D)).toBe(false);
  });

  it('accounts for rotation when checking bounds', () => {
    // A 4×0.2 bar at 45° near the corner spans its diagonal and pokes out.
    const bar = makeItem({ width: 4, depth: 0.2, rotation: Math.PI / 4, position: { x: 4, z: 4 } });
    expect(itemInBounds(bar, W, D)).toBe(false);
  });

  it('returns false for a positionless item', () => {
    expect(itemInBounds(makeUnplacedItem(), W, D)).toBe(false);
  });
});

describe('snapToGrid', () => {
  it('rounds to the nearest multiple', () => {
    expect(snapToGrid(0.24, 0.5)).toBe(0);
    expect(snapToGrid(0.26, 0.5)).toBe(0.5);
    expect(snapToGrid(-0.26, 0.5)).toBe(-0.5);
    expect(snapToGrid(1.0, 0.25)).toBe(1.0);
  });
});

describe('hasCollisions', () => {
  const W = 10;
  const D = 10;

  it('flags an in-room item overlapping another', () => {
    const a = makeItem({ id: 'a', width: 2, depth: 2, position: { x: 0, z: 0 } });
    const b = makeItem({ id: 'b', width: 2, depth: 2, position: { x: 1, z: 0 } });
    expect(hasCollisions(a, [a, b], W, D)).toBe(true);
  });

  it('flags an in-room item that crosses the wall even with no neighbours', () => {
    const a = makeItem({ id: 'a', width: 2, depth: 2, position: { x: 4.5, z: 0 } });
    expect(hasCollisions(a, [a], W, D)).toBe(true);
  });

  it('does not flag a lone, in-bounds item', () => {
    const a = makeItem({ id: 'a', width: 2, depth: 2, position: { x: 0, z: 0 } });
    expect(hasCollisions(a, [a], W, D)).toBe(false);
  });

  it('never flags security cameras against room bounds', () => {
    const cam = makeItem({ id: 'c', type: 'security-camera', position: { x: 4.9, z: 4.9 } });
    expect(hasCollisions(cam, [cam], W, D)).toBe(false);
  });

  it('openings ignore room bounds but still collide with neighbours', () => {
    const door = makeItem({ id: 'd', type: 'door', width: 1, depth: 0.2, position: { x: 5, z: 0 } });
    expect(hasCollisions(door, [door], W, D)).toBe(false);
    const other = makeItem({ id: 'o', type: 'window', width: 1, depth: 0.2, position: { x: 5, z: 0 } });
    expect(hasCollisions(door, [door, other], W, D)).toBe(true);
  });

  it('a rug under a sofa is not a collision (#120)', () => {
    const rug = makeItem({ id: 'r', type: 'rug', width: 2, depth: 1.4, height: 0.02, position: { x: 0, z: 0 } });
    const sofa = makeItem({ id: 's', type: 'sofa', width: 2, depth: 0.9, height: 0.8, position: { x: 0, z: 0 } });
    expect(hasCollisions(rug, [rug, sofa], W, D)).toBe(false);
    expect(hasCollisions(sofa, [rug, sofa], W, D)).toBe(false);
  });

  it('furniture flush under a window or camera is not a collision (#120)', () => {
    const sofa = makeItem({ id: 's', type: 'sofa', width: 2, depth: 0.9, height: 0.8, position: { x: 0, z: -4.5 } });
    const window = makeItem({ id: 'w', type: 'window', width: 1.2, depth: 0.12, position: { x: 0, z: -5 } });
    const cam = makeItem({ id: 'c', type: 'security-camera', width: 0.3, depth: 0.2, position: { x: 3, z: -4.85 } });
    const sofa2 = makeItem({ id: 's2', type: 'sofa', width: 2, depth: 0.9, height: 0.8, position: { x: 3, z: -4.5 } });
    const items = [sofa, window, cam, sofa2];
    expect(hasCollisions(sofa, items, W, D)).toBe(false);
    expect(hasCollisions(window, items, W, D)).toBe(false);
    expect(hasCollisions(cam, items, W, D)).toBe(false);
  });

  describe('seats and surfaces (#606)', () => {
    const entry = (type: string) => FURNITURE_CATALOG.find((candidate) => candidate.type === type)!;
    const at = (type: string, id: string, x = 0) => makeItem({ ...entry(type), id, position: { x, z: 0 } });
    // A garden pair stands outside; a garden piece indoors is flagged alone,
    // so only what the pair adds counts.
    const collides = (a: string, b: string) => {
      const x = entry(a).category === 'outdoor' && entry(b).category === 'outdoor' ? 8 : 0;
      const pair = [at(a, 'a', x), at(b, 'b', x)];
      return pair.some((item) => hasCollisions(item, pair, W, D) && !hasCollisions(item, [item], W, D));
    };

    it('flags a seat standing inside a surface nothing tucks under', () => {
      expect(collides('armchair', 'dresser')).toBe(true);
      expect(collides('armchair', 'coffee-table')).toBe(true);
      expect(collides('armchair', 'nightstand')).toBe(true);
      expect(collides('garden-bench', 'dresser')).toBe(true);
      expect(collides('chair', 'counter')).toBe(true);
      expect(collides('dining-chair', 'side-table')).toBe(true);
    });

    it('still tucks a seat under a table whose underside clears its seat', () => {
      expect(collides('dining-chair', 'dining-table')).toBe(false);
      expect(collides('chair', 'desk')).toBe(false);
      expect(collides('chair', 'table')).toBe(false);
      expect(collides('bench', 'picnic-table')).toBe(false);
      expect(collides('garden-bench', 'picnic-table')).toBe(false);
    });

    it('flags a seat too high for the table it is under', () => {
      const stool = { ...at('chair', 'a'), height: 1.4 };
      const table = at('dining-table', 'b');
      expect(hasCollisions(stool, [stool, table], W, D)).toBe(true);
      const lowTable = { ...table, height: 0.45 };
      const chair = at('dining-chair', 'a');
      expect(hasCollisions(chair, [chair, lowTable], W, D)).toBe(true);
    });

    it('keeps tabletop items on every surface', () => {
      for (const surface of ['dresser', 'nightstand', 'coffee-table', 'counter', 'side-table', 'desk']) {
        expect(collides('lamp', surface), surface).toBe(false);
      }
    });

    it('does not tuck a seat whose type is a prototype key (#1249)', () => {
      const table = at('table', 'b');
      for (const type of ['constructor', 'toString']) {
        const seat = makeItem({ id: 'a', type, width: 0.5, depth: 0.5, height: 0.4, position: { x: 0, z: 0 } });
        expect(hasCollisions(seat, [seat, table], W, D), type).toBe(true);
      }
    });
  });

  it('a camera mounted over a door is not a collision; two cameras still are (#146)', () => {
    const cam = makeItem({ id: 'c', type: 'security-camera', width: 0.3, depth: 0.2, position: { x: 5, z: 0 } });
    const door = makeItem({ id: 'd', type: 'door', width: 1, depth: 0.2, position: { x: 5, z: 0 } });
    expect(hasCollisions(cam, [cam, door], W, D)).toBe(false);
    const cam2 = makeItem({ id: 'c2', type: 'security-camera', width: 0.3, depth: 0.2, position: { x: 5, z: 0.1 } });
    expect(hasCollisions(cam, [cam, cam2], W, D)).toBe(true);
  });

  it('every shipped template loads with zero collisions (#120)', () => {
    for (const [key, template] of Object.entries(ROOM_TEMPLATES)) {
      for (const floor of template.floors) {
        for (const item of floor.items) {
          expect(
            // Partitions count (#1114): a piece must not stand in one.
            hasCollisions(item, floor.items, template.width, template.height, { interiorWalls: ('interiorWalls' in floor ? floor.interiorWalls : undefined) ?? [] }),
            `${key}: ${item.id}`
          ).toBe(false);
        }
      }
    }
  });

  it('outdoor items are flagged when they poke into the room', () => {
    const tree = makeItem({ id: 't', type: 'tree', category: 'outdoor', width: 1, depth: 1, position: { x: 0, z: 0 } });
    expect(hasCollisions(tree, [tree], W, D)).toBe(true);
  });

  it('outdoor items placed fully outside are allowed', () => {
    const tree = makeItem({ id: 't', type: 'tree', category: 'outdoor', width: 1, depth: 1, position: { x: 8, z: 0 } });
    expect(hasCollisions(tree, [tree], W, D)).toBe(false);
  });

  it('returns false for a positionless item', () => {
    expect(hasCollisions(makeUnplacedItem(), [], W, D)).toBe(false);
  });

  it('treats a keep-out rect (the entrance porch) as out of bounds for indoor furniture (#285)', () => {
    // A 1.4 × 1.2 m porch recessed into the north wall, centred.
    const porch = [{ x0: -0.7, x1: 0.7, z0: -5, z1: -3.8 }];
    const inPorch = makeItem({ id: 'a', width: 0.8, depth: 0.8, position: { x: 0, z: -4.4 } });
    expect(hasCollisions(inPorch, [inPorch], W, D)).toBe(false);
    expect(hasCollisions(inPorch, [inPorch], W, D, { keepOut: porch })).toBe(true);
    // Poking a corner in counts; a flush neighbour doesn't.
    const corner = makeItem({ id: 'b', width: 1, depth: 1, position: { x: 1, z: -3.5 } });
    expect(hasCollisions(corner, [corner], W, D, { keepOut: porch })).toBe(true);
    const flush = makeItem({ id: 'c', width: 1, depth: 1, position: { x: 1.2, z: -4.5 } });
    expect(hasCollisions(flush, [flush], W, D, { keepOut: porch })).toBe(false);
    const behind = makeItem({ id: 'd', width: 1, depth: 1, position: { x: 0, z: -3.3 } });
    expect(hasCollisions(behind, [behind], W, D, { keepOut: porch })).toBe(false);
    // Rotation-aware: a 2 × 0.4 bar turned across the porch mouth enters it.
    const bar = makeItem({ id: 'e', width: 2, depth: 0.4, rotation: Math.PI / 2, position: { x: 1.2, z: -3.7 } });
    expect(hasCollisions(bar, [bar], W, D, { keepOut: porch })).toBe(false);
    expect(hasCollisions({ ...bar, position: { x: 0.5, z: -3.7 } }, [bar], W, D, { keepOut: porch })).toBe(true);
    // The porch door on the recess's back wall is wall-mounted: never bounds-tested.
    const door = makeItem({ id: 'f', type: 'door', width: 0.9, depth: 0.1, position: { x: 0, z: -3.8 } });
    expect(hasCollisions(door, [door], W, D, { keepOut: porch })).toBe(false);
  });
});

describe('autoOrganize — overflow handling (#128)', () => {
  const items = (count: number) =>
    Array.from({ length: count }, (_, i) =>
      makeItem({ id: `i${i}`, width: 1, depth: 1, position: { x: 3 + i, z: 2 }, rotation: 1.1 })
    );

  it('packs what fits and leaves overflow items at their original position and rotation', () => {
    // 3×3 room, margin 0.3: each row holds 2 items across 2 rows → 4 fit, 2 overflow.
    const result = autoOrganize(items(6), 3, 3);
    const placed = result.slice(0, 4);
    const overflow = result.slice(4);
    for (const item of placed) expect(item.rotation).toBe(0);
    expect(overflow.map((i) => i.position)).toEqual([
      { x: 3 + 4, z: 2 },
      { x: 3 + 5, z: 2 },
    ]);
    for (const item of overflow) expect(item.rotation).toBe(1.1);
  });

  it('never stacks two overflow items on the same spot', () => {
    const result = autoOrganize(items(8), 3, 3);
    const keys = result.map((i) => `${i.position!.x},${i.position!.z}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('leaves an item wider than the room at its original position instead of protruding', () => {
    const wide = makeItem({ id: 'sofa', width: 2.0, depth: 0.9, position: { x: 0.1, z: 0.2 }, rotation: 0.5 });
    const result = autoOrganize([wide], 2.2, 4);
    expect(result[0]!.position).toEqual({ x: 0.1, z: 0.2 });
    expect(result[0]!.rotation).toBe(0.5);
  });
});

describe('footprintArea (#164)', () => {
  it('sums width × depth of indoor items', () => {
    expect(footprintArea([makeItem({ width: 2, depth: 1.5 }), makeItem({ width: 1, depth: 1 })])).toBeCloseTo(4, 10);
  });

  it('ignores outdoor items, which must sit outside the room', () => {
    const garden = [
      makeItem({ category: 'outdoor', width: 4, depth: 2.5 }), // pool
      makeItem({ category: 'outdoor', width: 2, depth: 2 }), // oak
    ];
    expect(footprintArea(garden)).toBe(0);
    expect(footprintArea([...garden, makeItem({ width: 2, depth: 1 })])).toBeCloseTo(2, 10);
  });

  it('ignores doors, windows, cameras and hung decor, which cover no floor (#462)', () => {
    const offFloor = [
      makeItem({ type: 'door', width: 0.9, depth: 0.12 }),
      makeItem({ type: 'window', width: 1.2, depth: 0.12 }),
      makeItem({ type: 'security-camera', width: 0.2, depth: 0.2 }),
      makeItem({ type: 'painting', width: 1, depth: 0.05 }),
      makeItem({ type: 'pendant-light', width: 0.5, depth: 0.5 }),
    ];
    expect(footprintArea(offFloor)).toBe(0);
  });

  it('counts a tabletop item on a desk once, but on the bare floor in full (#462)', () => {
    const desk = makeItem({ id: 'desk', type: 'desk', width: 1.4, depth: 0.7, position: { x: 0, z: 0 } });
    const onDesk = makeItem({ id: 'pc', type: 'computer', width: 0.5, depth: 0.3, position: { x: 0.2, z: 0 } });
    expect(footprintArea([desk, onDesk])).toBeCloseTo(1.4 * 0.7, 10);
    const onFloor = makeItem({ id: 'plant', type: 'plant', width: 0.5, depth: 0.5, position: { x: 3, z: 3 } });
    expect(footprintArea([desk, onFloor])).toBeCloseTo(1.4 * 0.7 + 0.25, 10);
  });
});

describe('openingUnderDecor (#778)', () => {
  const door = makeItem({ id: 'door', type: 'door', category: 'structure', name: 'Door', width: 0.9, depth: 0.12, height: 2.05, position: { x: 0, z: -4 }, rotation: 0 });
  const window = makeItem({ id: 'win', type: 'window', category: 'structure', name: 'Window', width: 1.2, depth: 0.12, height: 1.2, position: { x: 0, z: -4 }, rotation: 0 });
  const decor = (type: string, x: number, z = -3.95, rotation = 0) =>
    makeItem({ id: type, type, category: 'decor', name: type, width: 0.8, depth: 0.1, height: type === 'curtains' ? 2.4 : 0.6, position: { x, z }, rotation });

  it('finds the door a picture hangs over, on either face of its wall', () => {
    expect(openingUnderDecor(decor('painting', 0.5), [door])).toBe(door);
    expect(openingUnderDecor(decor('painting', 0.5, -4.05, Math.PI), [door])).toBe(door);
  });

  it('lets decor beside the frame, on another wall or turned across it be', () => {
    expect(openingUnderDecor(decor('painting', 0.85), [door])).toBeNull();
    expect(openingUnderDecor(decor('painting', 0, -2.5), [door])).toBeNull();
    expect(openingUnderDecor(decor('painting', 0, -3.95, Math.PI / 2), [door])).toBeNull();
    // A shelf on a parallel partition 0.35 m off is on another wall.
    expect(openingUnderDecor(decor('wall-shelf', 0, -3.65), [door])).toBeNull();
  });

  it('finds a picture over a door on a diagonal wall, turned a hair off it', () => {
    const turn = Math.PI / 4;
    const slanted = { ...door, position: { x: 0, z: 0 }, rotation: turn };
    // On the wall face: half the wall plus half the picture out along the opening's +z.
    const off = 0.08 + 0.05;
    const picture = { ...decor('painting', 0.3 * Math.cos(turn) + off * Math.sin(turn), -0.3 * Math.sin(turn) + off * Math.cos(turn)), rotation: turn + 5e-4 };
    expect(openingUnderDecor(picture, [slanted])).toBe(slanted);
    expect(openingUnderDecor({ ...picture, rotation: turn + 0.05 }, [slanted])).toBeNull();
  });

  it('lets curtains hang over a window, not a door, and ignores a ceiling light', () => {
    expect(openingUnderDecor(decor('curtains', 0), [window])).toBeNull();
    expect(openingUnderDecor(decor('curtains', 0), [door])).toBe(door);
    expect(openingUnderDecor(decor('wall-shelf', 0), [window])).toBe(window);
    expect(openingUnderDecor(decor('pendant-light', 0), [door])).toBeNull();
  });
});
