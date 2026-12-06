import { describe, expect, it } from 'vitest';
import { measureCpu } from './__testfixtures__/cpu-time';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { deliveryCandidate } from './delivery-candidate';
import { carryOrientations, checkDelivery, cornerLength, diagonalDepth, doorClearance } from './delivery-route';
import type { DeliveryResult } from './delivery-route';
import type { FloorLayout, FurnitureItem, InteriorWall, RoomLayout } from './types';

/** A door in a wall running along x (rotation 0) or along z (π/2). */
function door(id: string, x: number, z: number, rotation = 0, overrides: Partial<FurnitureItem> = {}): FurnitureItem {
  return makeItem({ id, type: 'door', name: 'Door', width: 0.9, depth: 0.12, height: 2.05, position: { x, z }, rotation, ...overrides });
}

function sofa(x: number, z: number, overrides: Partial<FurnitureItem> = {}): FurnitureItem {
  return makeItem({ id: 'sofa', type: 'sofa', name: 'Sofa', width: 2, depth: 0.9, height: 0.8, position: { x, z }, ...overrides });
}

function wall(id: string, x1: number, z1: number, x2: number, z2: number): InteriorWall {
  return { id, x1, z1, x2, z2 };
}

/** An 8 × 8 house; the front (street) wall is north, z = −4. */
function house(items: FurnitureItem[], walls: InteriorWall[] = [], overrides: Partial<RoomLayout> = {}): RoomLayout {
  return makeLayout({ width: 8, height: 8, floors: [makeFloor({ items, interiorWalls: walls })], ...overrides });
}

function expectFits(result: DeliveryResult): Extract<DeliveryResult, { status: 'fits' }> {
  if (result.status !== 'fits') throw new Error(`expected fits, got ${JSON.stringify(result.status === 'pinch' ? result.pinch : result.status)}`);
  return result;
}

function expectPinch(result: DeliveryResult): Extract<DeliveryResult, { status: 'pinch' }> {
  if (result.status !== 'pinch') throw new Error(`expected a pinch, got ${result.status}`);
  return result;
}

describe('delivery shapes', () => {
  it('turns a ladder round a square corner at the textbook length', () => {
    expect(cornerLength(1, 1, 0)).toBeCloseTo(2 * Math.SQRT2, 2);
    // A plank half a metre wide: 2(√2·w − t).
    expect(cornerLength(1, 1, 0.5)).toBeCloseTo(2 * Math.SQRT2 - 1, 2);
    expect(cornerLength(0.4, 1, 0.5)).toBe(0);
  });

  it("never makes a seat's diagonal depth more than its depth or its height", () => {
    const tilt = diagonalDepth(0.95, 0.85);
    expect(tilt.width).toBeLessThanOrEqual(0.85);
    expect(tilt.width).toBeGreaterThan(0.6);
    expect(tilt.extent).toBeLessThanOrEqual(Math.hypot(0.95, 0.85));
  });

  it('tries every way through, and a tilt only for seats with a back', () => {
    expect(carryOrientations(sofa(0, 0))).toHaveLength(7);
    expect(carryOrientations(makeItem({ type: 'wardrobe', width: 1, depth: 0.6, height: 2 }))).toHaveLength(6);
  });

  it('measures a door inside its frame and its open leaf', () => {
    const clear = doorClearance(door('d', 0, 0));
    expect(clear.width).toBeCloseTo(0.9 - 0.12, 5);
    expect(clear.leaf).toBeCloseTo(0.045, 5);
    expect(clear.height).toBeCloseTo(2.05 - 0.06, 5);
    expect(doorClearance(door('arch', 0, 0, 0, { openingStyle: 'arch' })).leaf).toBe(0);
  });

  it('offers the check for large items inside the walls only', () => {
    const footprint = { width: 8, height: 8 };
    expect(deliveryCandidate(sofa(0, 0), footprint)).toBe(true);
    expect(deliveryCandidate(makeItem({ type: 'chair', width: 0.5, depth: 0.5, height: 0.7 }), footprint)).toBe(false);
    expect(deliveryCandidate(door('d', 0, -4), footprint)).toBe(false);
    expect(deliveryCandidate(makeItem({ type: 'stairs', width: 1, depth: 3, height: 3 }), footprint)).toBe(false);
    expect(deliveryCandidate(makeItem({ type: 'garden-shed', category: 'outdoor', width: 2, depth: 2, height: 2 }), footprint)).toBe(false);
    // A sofa out in the garden is never carried through the house.
    expect(deliveryCandidate(sofa(0, 6), footprint)).toBe(false);
    expect(deliveryCandidate(sofa(3.5, 3.5), { ...footprint, cutout: { corner: 'se', width: 2, depth: 2 } })).toBe(false);
  });
});

describe('checkDelivery', () => {
  it('says "likely fits" through a wide front door into an open plan, and draws the way in from outside', () => {
    const result = expectFits(checkDelivery(house([door('front', 0, -4), sofa(0, 2)]), 'sofa'));
    expect(result.legs).toHaveLength(1);
    const points = result.legs[0]!.points;
    expect(points[0]![1]).toBeLessThan(-4);
    const [lx, lz] = points[points.length - 1]!;
    expect(Math.hypot(lx, lz - 2)).toBeLessThan(0.3);
  });

  it('has nothing to say for a house without an outside door, or for a small item', () => {
    expect(checkDelivery(house([sofa(0, 2)]), 'sofa').status).toBe('no-door');
    expect(checkDelivery(house([door('front', 0, -4), makeItem({ id: 'stool', type: 'bar-stool', width: 0.4, depth: 0.4, height: 0.7 })]), 'stool').status).toBe('not-applicable');
  });

  it('marks a front door narrower than the sofa every way as the pinch, with its clear width', () => {
    const result = expectPinch(checkDelivery(house([door('front', 0, -4, 0, { width: 0.7 }), sofa(0, 2)]), 'sofa'));
    expect(result.pinch.kind).toBe('door');
    expect(result.pinch.itemId).toBe('front');
    expect(result.pinch.reason).toBe('door-width');
    expect(result.pinch.have).toBeCloseTo(0.7 - 0.12, 5);
    // What it needs counts a hand's room: the thinnest way through plus the margin.
    expect(result.pinch.need).toBeCloseTo(Math.min(...carryOrientations(sofa(0, 0)).map((carry) => carry.across)) + 0.02, 5);
  });

  it('has nothing to say for a sofa standing outside the walls', () => {
    expect(checkDelivery(house([door('front', 0, -4), sofa(0, 5.5)]), 'sofa').status).toBe('not-applicable');
  });

  it('takes the wide door to the back room, not the nearer narrow one', () => {
    // A partition at z = 1: a 0.6 m door straight ahead of the sofa, a 1.2 m one off to the side.
    const walls = [wall('w1', -4, 1, 4, 1)];
    const items = [door('front', 0, -4), door('narrow', 0, 1, 0, { width: 0.6 }), door('wide', 3, 1, 0, { width: 1.2 }), sofa(0, 2.8)];
    const result = expectFits(checkDelivery(house(items, walls), 'sofa'));
    expect(result.legs[0]!.points.some(([x, z]) => x > 2.3 && Math.abs(z - 1) < 0.5)).toBe(true);
    expect(result.tight.map((spot) => spot.itemId)).not.toContain('narrow');
  });

  it('calls a tilt that clears the frame by less than the margin tight, never blocked', () => {
    // The sofa tilted is about 0.743 m; a door 0.87 m wide leaves 0.75 m inside its frame.
    const result = expectFits(checkDelivery(house([door('front', 0, -4, 0, { width: 0.87 }), sofa(0, 2)]), 'sofa'));
    expect(result.tight.map((spot) => spot.itemId)).toContain('front');
  });

  it('starts at the street-side door, even with a back door nearer the item', () => {
    const result = expectFits(checkDelivery(house([door('back', 0, 4), door('front', 0, -4), sofa(0, 3)]), 'sofa'));
    expect(result.legs[0]!.points[0]![1]).toBeLessThan(-4);
  });

  it('goes round the house to a back door when the front door is too narrow', () => {
    const result = expectFits(checkDelivery(house([door('back', 0, 4), door('front', 0, -4, 0, { width: 0.7 }), sofa(0, 0)]), 'sofa'));
    expect(result.legs[0]!.points.some(([, z]) => z > 4)).toBe(true);
  });

  it('finds the first pinch on the way: an inner door after a clear front door', () => {
    // A bedroom across the back, through a 0.8 m door in the partition at z = 1.
    const walls = [wall('w1', -4, 1, 4, 1)];
    const result = expectPinch(checkDelivery(house([door('front', 0, -4), door('bedroom', 2, 1, 0, { width: 0.8 }), sofa(0, 2.8)], walls), 'sofa'));
    expect(result.pinch.itemId).toBe('bedroom');
    expect(result.pinch.reason).toBe('door-width');
  });

  it('rings every door the sofa only passes tilted, front and inner, however wide the gap looks on the grid', () => {
    const walls = [wall('w1', -4, -1, 4, -1)];
    const result = expectFits(checkDelivery(house([door('front', -2, -4), door('inner', 2.5, -1), sofa(0, 1.5)], walls), 'sofa'));
    expect(result.tight.map((spot) => spot.itemId)).toEqual(['front', 'inner']);
  });

  it('checks only the doors the route goes through, not one it passes in front of', () => {
    // A 1.2 m hall along the partition, open at its east end; a cupboard door
    // 0.6 m wide off the hall, which the way to the sofa at the hall's west end passes.
    const walls = [wall('w1', -4, -1, 4, -1), wall('hall', -4, -2.2, 2.5, -2.2)];
    const items = [door('front', -3, -4, 0, { width: 1.6, openingStyle: 'arch' }), door('cupboard', 0, -1, 0, { width: 0.6 }), sofa(-2.5, -1.6)];
    const result = expectFits(checkDelivery(house(items, walls), 'sofa'));
    // The route really runs along the hall, past the cupboard.
    expect(result.legs[0]!.points.some(([x, z]) => x > 2.5 && z > -2.2)).toBe(true);
  });

  it('lets a wardrobe through on its side, where it stands taller than the door', () => {
    const walls = [wall('w1', -4, 1, 4, 1)];
    const wardrobe = makeItem({ id: 'wardrobe', type: 'wardrobe', width: 1, depth: 0.6, height: 2.1, position: { x: 0, z: 3 } });
    expectFits(checkDelivery(house([door('front', 0, -4), door('bedroom', 0, 1), wardrobe], walls), 'wardrobe'));
  });

  it('calls a passage narrower than the item the pinch, with its width', () => {
    // Two partitions leave a 0.6 m gap to the back room, no door in it.
    const walls = [wall('w1', -4, 1, -0.3, 1), wall('w2', 0.3, 1, 4, 1)];
    const result = expectPinch(checkDelivery(house([door('front', 0, -4), sofa(0, 2.8)], walls), 'sofa'));
    expect(result.pinch.kind).toBe('passage');
    expect(result.pinch.have).toBeLessThan(0.8);
  });

  it('finds no way to a room shut off by walls, and marks the shut-off side nearest where the route stops', () => {
    const walls = [wall('w1', -4, 1, 4, 1)];
    const result = expectPinch(checkDelivery(house([door('front', 0, -4), sofa(3, 2.8)], walls), 'sofa'));
    expect(result.pinch.kind).toBe('nowhere');
    expect(result.pinch.reason).toBe('no-way');
    // On the room's edge by the wall, under where the route ends, not at the front door.
    expect(result.pinch.z).toBeGreaterThan(1);
    expect(result.pinch.z).toBeLessThan(1.6);
    expect(result.pinch.x).toBeGreaterThan(2);
    const end = result.legs[0]!.points[result.legs[0]!.points.length - 1]!;
    expect(end[1]).toBeLessThan(1);
    expect(end[1]).toBeGreaterThan(0);
  });

  it('needs room to turn a long item in line with a door off a narrow hall', () => {
    // A 0.8 m hall along the front; the room behind it through a door in the hall's back wall.
    const walls = [wall('hall', -4, -3.2, 4, -3.2)];
    const beam = makeItem({ id: 'beam', type: 'bookshelf', width: 2.8, depth: 0.5, height: 0.5, position: { x: 0, z: 1 } });
    const floor: Partial<FloorLayout> = { height: 2.5 };
    const layout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: [door('front', -3, -4), door('inner', 2, -3.2), beam], interiorWalls: walls, ...floor })] });
    const result = expectPinch(checkDelivery(layout, 'beam'));
    expect(result.pinch.reason).toBe('door-turn');
    // A short one turns.
    const short = { ...beam, width: 1.2 };
    expectFits(checkDelivery({ ...layout, floors: [{ ...layout.floors[0]!, items: [door('front', -3, -4), door('inner', 2, -3.2), short] }] }, 'beam'));
  });

  it('carries an item up the stairs to the storey above', () => {
    const stairs = makeItem({ id: 'stairs', type: 'stairs', width: 1, depth: 3.5, height: 3, position: { x: 3, z: 0 } });
    const bed = makeItem({ id: 'bed', type: 'bed', width: 1.6, depth: 2.1, height: 0.5, position: { x: -2, z: 1 } });
    const layout = makeLayout({
      width: 8,
      height: 8,
      floors: [makeFloor({ items: [door('front', 0, -4), stairs] }), makeFloor({ id: 'upper', name: 'First Floor', items: [bed] })],
    });
    const result = checkDelivery(layout, 'bed');
    expect(result.status === 'fits' || result.status === 'pinch').toBe(true);
    if (result.status === 'pinch') expect(result.pinch.kind).not.toBe('nowhere');
    if (result.status !== 'fits' && result.status !== 'pinch') return;
    expect(result.legs.map((leg) => leg.floorId)).toEqual(['ground', 'upper']);
    expect(result.status).toBe('fits');
  });

  it('takes the flight the item passes over a nearer one it would not', () => {
    const narrow = makeItem({ id: 'narrow', type: 'stairs', width: 0.5, depth: 3.5, height: 3, position: { x: -1, z: -1 } });
    const wide = makeItem({ id: 'wide', type: 'stairs', width: 1.1, depth: 3.5, height: 3, position: { x: 3, z: 1 } });
    const bed = makeItem({ id: 'bed', type: 'bed', width: 1.6, depth: 2.1, height: 0.5, position: { x: -2, z: 1 } });
    const layout = makeLayout({
      width: 8,
      height: 8,
      floors: [makeFloor({ items: [door('front', 0, -4), narrow, wide] }), makeFloor({ id: 'upper', name: 'First Floor', items: [bed] })],
    });
    const result = checkDelivery(layout, 'bed');
    if (result.status === 'pinch') expect(result.pinch.itemId).not.toBe('narrow');
    expect(result.status).toBe('fits');
  });

  it('walks round the neighbours on the way to the front door', () => {
    const layout = house([door('front', 0, -4), sofa(0, 2)], [], { neighbours: { west: true, east: true } });
    expectFits(checkDelivery(layout, 'sofa'));
  });

  it('marks too narrow a flight as the pinch, and a storey no stairs reach', () => {
    const narrow = makeItem({ id: 'stairs', type: 'stairs', width: 0.5, depth: 3.5, height: 3, position: { x: 3, z: 0 } });
    const bed = makeItem({ id: 'bed', type: 'bed', width: 1.6, depth: 2.1, height: 0.5, position: { x: -2, z: 1 } });
    const upper = makeFloor({ id: 'upper', name: 'First Floor', items: [bed] });
    const pinched = expectPinch(checkDelivery(makeLayout({ floors: [makeFloor({ items: [door('front', 0, -4), narrow] }), upper] }), 'bed'));
    expect(pinched.pinch.kind).toBe('stairs');
    expect(pinched.pinch.reason).toBe('stair-width');
    const nowhere = expectPinch(checkDelivery(makeLayout({ floors: [makeFloor({ items: [door('front', 0, -4)] }), upper] }), 'bed'));
    expect(nowhere.pinch.reason).toBe('no-stairs');
  });

  it('checks a large house in well under a second of CPU', () => {
    const walls = [wall('w1', -10, 0, 10, 0), wall('w2', 0, -8, 0, 0)];
    const layout = makeLayout({ width: 20, height: 16, floors: [makeFloor({ items: [door('front', -5, -8), door('a', 5, 0), door('b', 0, -4, Math.PI / 2), sofa(6, 5)], interiorWalls: walls })] });
    const { cpuMs: ms } = measureCpu(() => checkDelivery(layout, 'sofa'));
    expect(ms).toBeLessThan(1000);
  });
});
