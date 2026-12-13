import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { requestDelivery, runSendsDelivery, subscribeDeliveries } from './delivery-request';
import {
  DELIVERY_KNOCK,
  DELIVERY_SPEED,
  DELIVERY_WAIT,
  deliveryDuration,
  deliveryPose,
  deliveryRoute,
} from './delivery-visit';
import { groundLot } from './grounds';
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
      expect(Math.hypot(last.x - 1, last.z - (-4 - 0.7))).toBeLessThan(0.35);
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
});

describe('deliveryPose', () => {
  const route = { points: [{ x: 0, z: -10 }, { x: 0, z: -5 }], groundAt: () => 0, length: 5 };

  it('walks in facing the door, knocks and waits facing it, walks out facing the street, then is done', () => {
    const walk = 5 / DELIVERY_SPEED;
    const inPose = deliveryPose(route, walk / 2);
    expect(inPose.phase).toBe('in');
    expect(inPose.z).toBeCloseTo(-7.5);
    expect(inPose.heading).toBeCloseTo(0);
    const atDoor = deliveryPose(route, walk + DELIVERY_KNOCK);
    expect(atDoor).toEqual({ x: 0, z: -5, heading: 0, phase: 'door' });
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
