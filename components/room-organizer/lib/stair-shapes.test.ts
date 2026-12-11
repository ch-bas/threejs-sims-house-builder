import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { layoutToDxf } from './plan-export/dxf';
import { stairArrow, stairwellOutlines } from './plan-export/plan-geometry';
import { layoutToSvg } from './plan-export/svg';
import { parseStoredLayout } from './schema';
import {
  STAIR_HEADROOM,
  STAIR_STEP_COUNT,
  STAIRS_SHAPES,
  computeFloorOpenings,
  isStairsShape,
  landingLayout,
  stairEndsLocal,
  stairFlightWidth,
  stairGoing,
  stairHeadDirection,
  stairHeadEdge,
  stairSteps,
  stairToWorld,
  stairTopNosing,
  stairTurn,
  stairTurns,
  stairwellParts,
  winderStairwellOutline,
} from './stairs';
import { stairwellRailSegments, type RailSegment } from './stairwell-rail';
import { advanceWalker, buildShellColliders, buildWalkColliders, type WalkerState } from './walk-collision';
import { buildWalkWorld, type WalkBuilding } from './walk-world';
import type { FloorLayout, FurnitureItem, StairsShape } from './types';

// L- and U-shaped stairs with a landing (#1180).

const stair = (shape: StairsShape, overrides: Partial<FurnitureItem> = {}): FurnitureItem =>
  makeItem({ id: 's', type: 'stairs', width: 2, depth: 2.6, height: 3, position: { x: 1, z: 0.5 }, rotation: 0, stairsShape: shape, ...overrides });

const centre = (outline: ReadonlyArray<readonly [number, number]>): [number, number] => [
  outline.reduce((sum, [x]) => sum + x, 0) / outline.length,
  outline.reduce((sum, [, z]) => sum + z, 0) / outline.length,
];

const area = (outline: ReadonlyArray<readonly [number, number]>): number => {
  let sum = 0;
  outline.forEach(([x0, z0], i) => {
    const [x1, z1] = outline[(i + 1) % outline.length]!;
    sum += x0 * z1 - x1 * z0;
  });
  return Math.abs(sum) / 2;
};

const inside = (part: { centerX: number; centerZ: number; width: number; depth: number }, [x, z]: [number, number]) =>
  Math.abs(x - part.centerX) <= part.width / 2 && Math.abs(z - part.centerZ) <= part.depth / 2;

describe('the landing shapes', () => {
  it('are stair shapes the schema keeps, and old values still read', () => {
    expect(STAIRS_SHAPES).toEqual(['straight', 'winder', 'l-landing', 'u-landing']);
    expect(isStairsShape('l-landing')).toBe(true);
    expect(isStairsShape('u-landing')).toBe(true);
    expect(isStairsShape('spiral')).toBe(false);
    for (const shape of ['l-landing', 'u-landing'] as const) {
      const floor = makeFloor({ items: [stair(shape, { mirrored: true })] });
      const parsed = parseStoredLayout(JSON.parse(JSON.stringify(makeLayout({ floors: [floor] }))));
      const item = parsed?.floors[0]?.items[0];
      expect(item?.stairsShape).toBe(shape);
      expect(item?.mirrored).toBe(true);
    }
    const spiral = makeLayout({ floors: [makeFloor({ items: [{ ...stair('straight'), stairsShape: 'spiral' as StairsShape }] })] });
    expect(parseStoredLayout(JSON.parse(JSON.stringify(spiral)))?.floors[0]?.items ?? []).toHaveLength(0);
  });

  it('lay out an L: flights split by their runs, a square landing in the far −x corner', () => {
    const layout = landingLayout(stair('l-landing'))!;
    expect(layout.shape).toBe('l-landing');
    expect(layout.flight).toBeCloseTo(1);
    expect(layout.up + layout.back).toBe(STAIR_STEP_COUNT - 1);
    expect(layout.up).toBe(8);
    expect(layout.going).toBeCloseTo(0.2);
    expect(layout.goingBack).toBeCloseTo(0.2);
    expect(layout.landing).toEqual({ x0: -1, x1: 0, z0: expect.closeTo(0.3), z1: 1.3 });
    expect(stairHeadDirection(stair('l-landing'))).toEqual([1, 0]);
    expect(stairFlightWidth(stair('l-landing'))).toBeCloseTo(1);
  });

  it('lay out a U: a winder’s halves with a landing across the far end', () => {
    const layout = landingLayout(stair('u-landing'))!;
    expect(layout.up).toBe(7);
    expect(layout.back).toBe(6);
    expect(layout.landing).toEqual({ x0: -1, x1: 1, z0: expect.closeTo(0.3), z1: 1.3 });
    expect(layout.goingBack).toBe(layout.going);
    expect(stairHeadDirection(stair('u-landing'))).toEqual([0, -1]);
    expect(stairFlightWidth(stair('u-landing'))).toBeCloseTo(1);
  });

  for (const shape of ['l-landing', 'u-landing'] as const) {
    it(`${shape}: 14 rises, every tread in the box, each tread touching the next, none overlapping`, () => {
      const item = stair(shape);
      const steps = stairSteps(item, 3);
      expect(steps).toHaveLength(STAIR_STEP_COUNT);
      expect(steps[steps.length - 1]!.top).toBeCloseTo(3);
      steps.forEach((step, i) => {
        expect(step.top).toBeCloseTo(((i + 1) * 3) / STAIR_STEP_COUNT);
        for (const [x, z] of step.outline) {
          expect(Math.abs(x)).toBeLessThanOrEqual(1 + 1e-9);
          expect(Math.abs(z)).toBeLessThanOrEqual(1.3 + 1e-9);
        }
        const next = steps[i + 1];
        if (next) {
          // A shared edge: the boxes touch on one axis and overlap by a tread's width on the other.
          const box = (outline: ReadonlyArray<readonly [number, number]>) => ({
            x0: Math.min(...outline.map(([x]) => x)),
            x1: Math.max(...outline.map(([x]) => x)),
            z0: Math.min(...outline.map(([, z]) => z)),
            z1: Math.max(...outline.map(([, z]) => z)),
          });
          const a = box(step.outline);
          const b = box(next.outline);
          const overlapX = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
          const overlapZ = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0);
          const touches = (Math.abs(overlapX) < 1e-9 && overlapZ > 0.5) || (Math.abs(overlapZ) < 1e-9 && overlapX > 0.5);
          expect(touches).toBe(true);
        }
      });
      // No overlaps: the treads' areas add up to no more than the box.
      expect(steps.reduce((sum, step) => sum + area(step.outline), 0)).toBeLessThanOrEqual(2 * 2.6 + 1e-9);
      // The landing is one flat tread bigger than the rest.
      const landing = steps[landingLayout(item)!.up]!;
      expect(area(landing.outline)).toBeGreaterThan(area(steps[0]!.outline) * 3);
    });
  }

  it('lay out straight when the box is too small for the landing and the treads', () => {
    for (const shape of ['l-landing', 'u-landing'] as const) {
      const small = stair(shape, { width: 1.2, depth: 1.2 });
      expect(landingLayout(small)).toBeNull();
      expect(stairTurns(small)).toBe(false);
      expect(stairSteps(small, 3)).toEqual(stairSteps(stair('straight', { width: 1.2, depth: 1.2 }), 3));
      expect(stairHeadDirection(small)).toEqual([0, 1]);
      expect(landingLayout(stair(shape, { width: Number.NaN }))).toBeNull();
    }
    // A long thin box still makes an L, its top flight short.
    const thin = landingLayout(stair('l-landing', { width: 1.2, depth: 2.4 }))!;
    expect(thin.up + thin.back).toBe(STAIR_STEP_COUNT - 1);
    expect(thin.goingBack).toBeGreaterThanOrEqual(0.15);
  });

  it('turn left unless mirrored', () => {
    expect(stairTurn({})).toBe('left');
    expect(stairTurn({ mirrored: true })).toBe('right');
  });
});

describe('the stairwell of a landing stair', () => {
  for (const shape of ['l-landing', 'u-landing'] as const) {
    it(`${shape}: covers every tread within the headroom and keeps the floor over the foot`, () => {
      for (const ceiling of [2.4, 3, 3.6, 4.2, 5]) {
        const item = stair(shape, { height: ceiling });
        const steps = stairSteps(item, ceiling);
        const parts = stairwellParts(item, ceiling, ceiling);
        steps.forEach((step) => {
          if (step.top > ceiling - STAIR_HEADROOM) expect(parts.some((part) => inside(part, centre(step.outline)))).toBe(true);
        });
        // The parts never reach past the box by more than the margin.
        for (const part of parts) {
          expect(Math.abs(part.centerX) + part.width / 2).toBeLessThanOrEqual(1.05 + 1e-9);
          expect(Math.abs(part.centerZ) + part.depth / 2).toBeLessThanOrEqual(1.35 + 1e-9);
        }
        if (ceiling >= 3) expect(parts.some((part) => inside(part, centre(steps[0]!.outline)))).toBe(false);
      }
    });
  }

  it('cuts an L as an L outline, rotated and mirrored like the flight', () => {
    const item = stair('l-landing');
    const outline = winderStairwellOutline(item, 3, 3)!;
    expect(outline).toHaveLength(6);
    const [plain] = computeFloorOpenings(makeFloor({ items: [item] }));
    const [mirrored] = computeFloorOpenings(makeFloor({ items: [{ ...item, mirrored: true }] }));
    expect(plain!.parts).toHaveLength(2);
    // Mirrored about the stair's centre line (world x = 1).
    const flip = mirrored!.outline!.map(([x, z]) => `${(2 - x).toFixed(6)},${z.toFixed(6)}`).sort();
    expect(plain!.outline!.map(([x, z]) => `${x.toFixed(6)},${z.toFixed(6)}`).sort()).toEqual(flip);
  });

  it('carries the top nosing over the margin the way the top flight climbs', () => {
    const l = stair('l-landing');
    const nosing = stairTopNosing(l, 3);
    expect(Math.max(...nosing.map(([x]) => x))).toBeCloseTo(1.05);
    expect(stairHeadEdge(l, 3)).toEqual([
      [expect.closeTo(1.05), expect.closeTo(0.3)],
      [expect.closeTo(1.05), expect.closeTo(1.3)],
    ]);
    const u = stair('u-landing');
    const [a, b] = stairHeadEdge(u, 3)!;
    expect(a[1]).toBeCloseTo(b[1]);
    expect(a[1]).toBeLessThan(Math.min(...stairSteps(u, 3)[STAIR_STEP_COUNT - 1]!.outline.map(([, z]) => z)));
  });
});

type Floor = Pick<FloorLayout, 'height' | 'items' | 'interiorWalls'>;

function climb(item: FurnitureItem): WalkerState {
  const house: WalkBuilding & { floors: Floor[] } = { width: 8, depth: 8, floors: [{ items: [item] }, { items: [] }] };
  const world = buildWalkWorld(house);
  const toWorld = stairToWorld(item, item.position!);
  const line = stairSteps(item, 3).map((step) => toWorld(...centre(step.outline)));
  const [footX, footZ] = toWorld(centre(stairSteps(item, 3)[0]!.outline)[0], -1.9);
  const w: WalkerState = { x: footX, z: footZ, y: 0, kind: 'floor', floorIndex: 0 };
  const [dx, dz] = stairHeadDirection(item);
  const [lastX, lastZ] = line[line.length - 1]!;
  const [offX, offZ] = toWorld(...centre(stairSteps(item, 3)[STAIR_STEP_COUNT - 1]!.outline).map((v, i) => v + [dx, dz][i]! * 0.8) as [number, number]);
  const route: Array<[number, number]> = [...line, [lastX, lastZ], [offX, offZ]];
  for (const [tx, tz] of route) {
    for (let i = 0; i < 80 && Math.hypot(tx - w.x, tz - w.z) > 0.02; i++) {
      const d = Math.hypot(tx - w.x, tz - w.z);
      const s = Math.min(0.05, d);
      const floor = house.floors[w.floorIndex]!;
      const colliders = [
        ...buildWalkColliders(floor.items, floor.interiorWalls ?? [], { roomWidth: 8, roomDepth: 8, stairsAsRamps: true }),
        ...buildShellColliders(house, w.floorIndex),
      ];
      advanceWalker(world, colliders, w, ((tx - w.x) / d) * s, ((tz - w.z) / d) * s, 0.3);
    }
  }
  return w;
}

describe('walking a landing stair', () => {
  for (const shape of ['l-landing', 'u-landing'] as const) {
    for (const variant of [{}, { mirrored: true }, { rotation: Math.PI / 2 }]) {
      it(`climbs ${shape} ${JSON.stringify(variant)} over the landing to the floor above`, () => {
        const w = climb(stair(shape, { position: { x: 0, z: 0 }, ...variant }));
        expect(w.y).toBeCloseTo(3, 6);
        expect(w.floorIndex).toBe(1);
      });
    }
  }
});

describe('a landing stair on the plan and in the exports', () => {
  it('draws the arrow from the foot round the landing to the head', () => {
    const item = stair('l-landing') as FurnitureItem & { position: { x: number; z: number } };
    const { shaft, head } = stairArrow(item);
    expect(shaft).toHaveLength(STAIR_STEP_COUNT);
    expect(head).toHaveLength(2);
    // Foot on the −x side climbing +z; tip on the top flight, toward +x.
    expect(shaft[0]!.x).toBeCloseTo(1 - 0.5);
    expect(shaft[shaft.length - 1]!.x).toBeGreaterThan(shaft[shaft.length - 2]!.x);
    expect(shaft[shaft.length - 1]!.z).toBeCloseTo(0.5 + 0.8);
  });

  it('cuts the same hole on the plan, in the SVG and in the DXF', () => {
    for (const shape of ['l-landing', 'u-landing'] as const) {
      const layout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: [stair(shape)] }), makeFloor({ id: 'f1' })] });
      const holes = stairwellOutlines(layout, 1);
      expect(holes).toHaveLength(1);
      expect(holes[0]).toHaveLength(6);
      expect(layoutToSvg(layout, layout.floors[1]!)).toContain('stairwell');
      expect(layoutToDxf(layout, layout.floors[1]!)).toContain('STAIRWELL');
    }
  });

  it('leaves the rail open at an L’s arrival, which faces +x', () => {
    const layout = makeLayout({ width: 8, height: 8, floors: [makeFloor({ items: [stair('l-landing', { position: { x: 0, z: 0 } })] }), makeFloor({ id: 'f1' })] });
    const segments = stairwellRailSegments(layout, 1);
    expect(segments.length).toBeGreaterThan(0);
    // No rail across the head edge at x = 1.05 between the landing strip's sides.
    const across = (s: RailSegment) => Math.abs(s.x1 - s.x2) < 1e-6 && s.x1 > 0.9 && Math.min(s.z1, s.z2) < 1.0 && Math.max(s.z1, s.z2) > 0.6;
    expect(segments.some(across)).toBe(false);
  });
});

describe('landing stairs in odd boxes', () => {
  const headDirection = (item: FurnitureItem) => {
    const toWorld = stairToWorld(item, item.position!);
    const [ox, oz] = toWorld(0, 0);
    const [hx, hz] = toWorld(...stairHeadDirection(item));
    return { toWorld, dir: [hx - ox, hz - oz] as [number, number] };
  };

  for (const [width, depth] of [
    [0.3, 4.2],
    [4.2, 0.3],
    [0.4, 6],
    [6, 0.4],
  ] as const) {
    for (const shape of ['l-landing', 'u-landing'] as const) {
      it(`${shape} ${width} × ${depth}: both flights keep a tread, and the head, stairwell and walker agree`, () => {
        const item = stair(shape, { width, depth, position: { x: 0, z: 0 } });
        const layout = landingLayout(item);
        if (layout) {
          expect(layout.up).toBeGreaterThanOrEqual(1);
          expect(layout.back).toBeGreaterThanOrEqual(1);
          expect(layout.up + layout.back).toBe(STAIR_STEP_COUNT - 1);
          for (const going of [layout.going, layout.goingBack]) {
            expect(Number.isFinite(going)).toBe(true);
            expect(going).toBeGreaterThanOrEqual(0.15 - 1e-9);
          }
        }
        expect(Number.isFinite(stairGoing(item))).toBe(true);
        const steps = stairSteps(item, 3);
        expect(steps).toHaveLength(STAIR_STEP_COUNT);
        for (const step of steps) for (const [x, z] of step.outline) expect(Number.isFinite(x) && Number.isFinite(z)).toBe(true);

        // The head edge is the top tread's far side, the way it climbs.
        const [dx, dz] = stairHeadDirection(item);
        const along = ([x, z]: readonly [number, number]) => x * dx + z * dz;
        const top = steps[STAIR_STEP_COUNT - 1]!.outline;
        const far = Math.max(...top.map(along));
        const edge = stairHeadEdge(item, 3);
        expect(edge).not.toBeNull();
        for (const point of edge!) expect(along(point)).toBeCloseTo(far + 0.05);
        expect(along(stairEndsLocal(item, 3).head)).toBeCloseTo(far);

        // The stairwell covers the top tread.
        const parts = stairwellParts(item, 3, 3);
        expect(parts.some((part) => inside(part, centre(top)))).toBe(true);

        // The walker steps off the top the same way, past the head edge.
        const world = buildWalkWorld({ width: 14, depth: 14, floors: [{ items: [item] }, { items: [] }] });
        const walk = world.stairsByFloor[0]![0]!;
        const { toWorld, dir } = headDirection(item);
        expect(walk.top.dirX * dir[0] + walk.top.dirZ * dir[1]).toBeGreaterThan(0.99);
        const [ex, ez] = toWorld((edge![0][0] + edge![1][0]) / 2, (edge![0][1] + edge![1][1]) / 2);
        expect((walk.top.x - ex) * dir[0] + (walk.top.z - ez) * dir[1]).toBeGreaterThan(0);
      });
    }
  }

  it('lays a U out straight when its landing would be shallower than its flights', () => {
    for (const [width, depth] of [
      [2, 1.6],
      [2, 2],
      [3, 2.4],
    ] as const) {
      const item = stair('u-landing', { width, depth });
      expect(landingLayout(item)).toBeNull();
      expect(stairSteps(item, 3)).toEqual(stairSteps(stair('straight', { width, depth }), 3));
    }
    for (const [width, depth] of [
      [2, 2.1],
      [2, 2.6],
      [1.2, 2.4],
    ] as const) {
      const layout = landingLayout(stair('u-landing', { width, depth }))!;
      expect(layout.landing.z1 - layout.landing.z0).toBeCloseTo(layout.flight);
    }
  });
});
