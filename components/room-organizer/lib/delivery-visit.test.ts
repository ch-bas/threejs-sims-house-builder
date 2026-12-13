import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { requestDelivery, runSendsDelivery, subscribeDeliveries } from './delivery-request';
import {
  DELIVERY_KNOCK,
  DELIVERY_SPEED,
  DELIVERY_WAIT,
  DOOR_STEP,
  KNOCKS,
  KNOCK_LOW,
  KNOCK_REACH,
  deliveryDuration,
  deliveryPose,
  deliveryRoute,
  deliverySiteKey,
  knockClipTime,
  knockHits,
} from './delivery-visit';
import { isInsideBuilding } from './footprint';
import { groundLot } from './grounds';
import { gardenGroundY } from './site';
import type { FurnitureItem, RoomLayout } from './types';

// #1207: the delivery comes in from the street to the front door and back.

function door(x: number): FurnitureItem {
  return makeItem({ id: 'front', type: 'door', name: 'Door', width: 0.9, depth: 0.12, height: 2.05, position: { x, z: -4 }, rotation: 0 });
}

function fence(id: string, x: number, z: number, width: number): FurnitureItem {
  return makeItem({ id, type: 'fence', name: 'Fence', category: 'outdoor', width, depth: 0.15, height: 1.2, position: { x, z }, rotation: 0 });
}

function bench(x: number, z: number): FurnitureItem {
  return makeItem({ id: 'bench', type: 'garden-bench', name: 'Garden Bench', category: 'outdoor', width: 1.5, depth: 0.5, height: 0.85, position: { x, z }, rotation: 0 });
}

function house(items: FurnitureItem[], overrides: Partial<RoomLayout> = {}): RoomLayout {
  return makeLayout({ width: 8, height: 8, floors: [makeFloor({ items })], ...overrides });
}

describe('deliveryRoute', () => {
  it('comes in from the pavement in front of the lot to a step outside the front door', () => {
    for (const layout of [house([door(1)]), house([door(1), bench(-5, 5)])]) {
      const route = deliveryRoute(layout)!;
      expect(route).not.toBeNull();
      const first = route.points[0]!;
      const last = route.points[route.points.length - 1]!;
      expect(first.z).toBeLessThan(groundLot(layout).z0);
      expect(Math.hypot(last.x - 1, last.z - (-4 - DOOR_STEP))).toBeLessThan(1e-6);
      expect(route.facing).toBeCloseTo(0);
      expect(route.length).toBeGreaterThan(1);
    }
  });

  it('walks round a fence through its gap, and gives up when the fence has none', () => {
    // A fence across the front garden, a gap at its west end.
    const gap = deliveryRoute(house([door(0), fence('f1', 1.5, -6, 9)]))!;
    expect(gap).not.toBeNull();
    expect(gap.points.some((point) => point.x < -2.5 && point.z > -6.5 && point.z < -5.5)).toBe(true);
    // Lot-wide: no way in.
    const lot = groundLot(house([]));
    const width = lot.x1 - lot.x0;
    expect(deliveryRoute(house([door(0), fence('f2', (lot.x0 + lot.x1) / 2, -6, width)]))).toBeNull();
  });

  it('comes along the pavement when the door opens onto it', () => {
    const route = deliveryRoute(house([door(-2)], { frontage: 'pavement' }))!;
    expect(route.points).toHaveLength(2);
    expect(route.points[0]!.z).toBeCloseTo(route.points[1]!.z);
    expect(route.points[0]!.x).toBeGreaterThan(-2);
  });

  it('has nowhere to go with no ground storey', () => {
    expect(deliveryRoute({ ...house([]), floors: [] })).toBeNull();
  });

  it('comes on a sloped lot, its feet on the slope (#1207 review)', () => {
    for (const frontY of [0.5, -0.5]) {
      const layout = house([door(1)], { terrain: { frontY, backY: 0 } });
      const route = deliveryRoute(layout)!;
      expect(route, `${frontY}`).not.toBeNull();
      const last = route.points[route.points.length - 1]!;
      expect(Math.hypot(last.x - 1, last.z - (-4 - DOOR_STEP))).toBeLessThan(1e-6);
      // Out on the lot, away from the house's eased threshold, the feet follow the garden's ground.
      const out = route.points.find((point) => point.z < -6 && point.z > groundLot(layout).z0)!;
      expect(route.groundAt(out.x, out.z)).toBeCloseTo(gardenGroundY(0, out, layout)!, 2);
    }
  });

  it('skips the visit with no door out, rather than knock on a wall (#1207 review)', () => {
    expect(deliveryRoute(house([]))).toBeNull();
    expect(deliveryRoute(house([bench(-5, 5)]))).toBeNull();
  });

  it('goes round the house to a door on a side wall, never through it', () => {
    // A door on the east wall, opening outwards to +x.
    const side = makeItem({ id: 'side', type: 'door', name: 'Door', width: 0.9, depth: 0.12, height: 2.05, position: { x: 4, z: 1 }, rotation: Math.PI / 2 });
    const layout = house([side]);
    const route = deliveryRoute(layout)!;
    expect(route).not.toBeNull();
    const last = route.points[route.points.length - 1]!;
    expect(Math.hypot(last.x - (4 + DOOR_STEP), last.z - 1)).toBeLessThan(1e-6);
    // Facing the door: -x.
    expect(Math.sin(route.facing)).toBeCloseTo(-1);
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1]!;
      const b = route.points[i]!;
      for (let t = 0; t <= 1; t += 0.1) expect(isInsideBuilding(layout, a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)).toBe(false);
    }
    // The parcel is on the ground outside, by the door.
    expect(isInsideBuilding(layout, route.parcel.x, route.parcel.z)).toBe(false);
    expect(Math.hypot(route.parcel.x - 4, route.parcel.z - 1)).toBeLessThan(0.6);
  });

  it('prefers a front door to a side one', () => {
    const side = makeItem({ id: 'side', type: 'door', name: 'Door', width: 0.9, depth: 0.12, height: 2.05, position: { x: 4, z: 1 }, rotation: Math.PI / 2 });
    const route = deliveryRoute(house([side, door(-1)]))!;
    const last = route.points[route.points.length - 1]!;
    expect(last.x).toBeCloseTo(-1);
  });
});

describe('deliverySiteKey', () => {
  it('changes with the footprint, the site, the doors and the garden, not with the furniture inside', () => {
    const base = house([door(1), fence('f', 0, -6, 2)]);
    const key = deliverySiteKey(base);
    expect(deliverySiteKey(house([door(1), fence('f', 0, -6, 2)]))).toBe(key);
    expect(deliverySiteKey(house([door(1), fence('f', 0, -6, 2), makeItem({ id: 'sofa', type: 'sofa', position: { x: 0, z: 0 } })]))).toBe(key);
    expect(deliverySiteKey(house([door(2), fence('f', 0, -6, 2)]))).not.toBe(key);
    expect(deliverySiteKey(house([door(1), fence('f', 1, -6, 2)]))).not.toBe(key);
    expect(deliverySiteKey({ ...base, width: 9 })).not.toBe(key);
    expect(deliverySiteKey({ ...base, terrain: { frontY: 0.5, backY: 0 } })).not.toBe(key);
  });
});

describe('knockClipTime', () => {
  it('knocks at chest height: never the clip\'s overhead end, the hand down again before the wait', () => {
    const hits = knockHits();
    expect(hits).toHaveLength(KNOCKS);
    for (let t = 0; t <= DELIVERY_KNOCK; t += 0.01) {
      expect(knockClipTime(t)).toBeGreaterThanOrEqual(KNOCK_LOW);
      expect(knockClipTime(t)).toBeLessThanOrEqual(KNOCK_REACH + 1e-9);
    }
    for (const hit of hits) {
      expect(hit).toBeLessThan(DELIVERY_KNOCK);
      expect(knockClipTime(hit)).toBeCloseTo(KNOCK_REACH, 6);
    }
    expect(knockClipTime(DELIVERY_KNOCK)).toBe(KNOCK_LOW);
  });
});

describe('deliveryPose', () => {
  const route = { points: [{ x: 0, z: -10 }, { x: 0, z: -5 }], groundAt: () => 0, length: 5, facing: 0.25, parcel: { x: 0.3, z: -4.8 } };

  it('walks in facing the door, knocks and waits facing it, walks out facing the street, then is done', () => {
    const walk = 5 / DELIVERY_SPEED;
    const inPose = deliveryPose(route, walk / 2);
    expect(inPose.phase).toBe('in');
    expect(inPose.z).toBeCloseTo(-7.5);
    expect(inPose.heading).toBeCloseTo(0);
    const atDoor = deliveryPose(route, walk + DELIVERY_KNOCK);
    expect(atDoor).toEqual({ x: 0, z: -5, heading: 0.25, phase: 'door' });
    const out = deliveryPose(route, walk + DELIVERY_KNOCK + DELIVERY_WAIT + walk / 2);
    expect(out.phase).toBe('out');
    expect(out.z).toBeCloseTo(-7.5);
    expect(Math.abs(Math.cos(out.heading) + 1)).toBeLessThan(1e-9);
    expect(deliveryPose(route, deliveryDuration(route) + 0.01).phase).toBe('done');
  });
});

describe('the request', () => {
  it('comes for a run of three pieces or more, once per request', () => {
    expect(runSendsDelivery(2)).toBe(false);
    expect(runSendsDelivery(3)).toBe(true);
    let heard = 0;
    const stop = subscribeDeliveries(() => heard++);
    requestDelivery();
    stop();
    requestDelivery();
    expect(heard).toBe(1);
  });
});
