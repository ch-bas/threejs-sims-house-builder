import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { isInsideBuilding } from '../lib/footprint';
import { STAIR_STEP_COUNT, computeFloorOpenings } from '../lib/stairs';
import { stairwellRailSegments } from '../lib/stairwell-rail';
import { buildFloorGeometryWithOpenings } from '../three/room-builder';
import { drawStairsSymbol, drawStairwellHoles } from './stairs-symbol';
import type { FootprintCutout, FurnitureItem, RoomLayout } from '../lib/types';

type Call = { op: string; args: number[] };

/**
 * A recording 2D context: every path op lands in `calls` so a test can read
 * the geometry back without a real canvas (jsdom has none).
 */
function recordingContext(): { ctx: CanvasRenderingContext2D; calls: Call[]; dashes: number[][]; texts: string[] } {
  const calls: Call[] = [];
  const dashes: number[][] = [];
  const texts: string[] = [];
  const record =
    (op: string) =>
    (...args: number[]) => {
      calls.push({ op, args });
    };
  const ctx = {
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    closePath: () => {},
    stroke: () => {},
    fill: () => {},
    moveTo: record('moveTo'),
    lineTo: record('lineTo'),
    arc: record('arc'),
    setLineDash: (segments: number[]) => dashes.push(segments),
    fillText: (text: string) => texts.push(text),
    lineWidth: 1,
  } as unknown as CanvasRenderingContext2D;
  return { ctx, calls, dashes, texts };
}

// An 8×8 m room drawn at 50 px/m from (60, 60): world (x, z) → (260 + 50x, 260 + 50z).
const layout = makeLayout();
const view = { scale: 50, offsetX: 60, offsetY: 60 };
const straight = makeItem({ id: 's', type: 'stairs', width: 1.2, depth: 2.4, height: 3, position: { x: 0, z: 0 } });
const winder = makeItem({ id: 'w', type: 'stairs', width: 2, depth: 2.6, height: 3, stairsShape: 'winder', position: { x: 1, z: 2 } });

const points = (calls: Call[], op: string) => calls.filter((c) => c.op === op).map((c) => c.args);

describe('drawStairsSymbol (#290)', () => {
  it('draws the treads and an arrow from the foot to the head of a straight flight', () => {
    const { ctx, calls } = recordingContext();
    drawStairsSymbol(ctx, straight, layout, view);
    // 14 treads share 13 nosings: 43 tread segments, then the arrow's shaft and two barbs.
    const moves = points(calls, 'moveTo');
    expect(moves).toHaveLength(14 * 4 - 13 + 1 + 2);
    // The arrow starts on the first tread at the top of the plan (local −z) and its foot dot sits there.
    const shaftStart = moves[14 * 4 - 13]!;
    expect(shaftStart[0]).toBeCloseTo(260);
    expect(shaftStart[1]).toBeCloseTo(260 - 60 + (120 / STAIR_STEP_COUNT) * 0.5);
    const dot = points(calls, 'arc')[0]!;
    expect(dot[0]).toBeCloseTo(shaftStart[0]!);
    expect(dot[1]).toBeCloseTo(shaftStart[1]!);
    // Its head is on the last tread, at the bottom.
    const barbTips = points(calls, 'lineTo').slice(-2);
    for (const [, y] of barbTips) expect(y).toBeCloseTo(260 + 60 - (120 / STAIR_STEP_COUNT) * 0.5);
  });

  it('honours rotation: a quarter turn lays the flight along the plan’s x axis', () => {
    const { ctx, calls } = recordingContext();
    drawStairsSymbol(ctx, { ...straight, rotation: Math.PI / 2 }, layout, view);
    const ys = new Set(calls.flatMap((c) => (c.op === 'moveTo' || c.op === 'lineTo' ? [c.args[1]!.toFixed(3)] : [])));
    // Every tread line and the arrow lie within the 1.2 m width, now along z.
    for (const y of ys) expect(Math.abs(Number(y) - 260)).toBeLessThanOrEqual(30 + 1e-6);
    const barbTips = points(calls, 'lineTo').slice(-2);
    // Local +z (the climb) turns to world +x: the head is on the right.
    for (const [x] of barbTips) expect(x).toBeGreaterThan(260 + 50);
  });

  it('distinguishes a mirrored winder: the arrow climbs the other side', () => {
    const plain = recordingContext();
    const mirrored = recordingContext();
    drawStairsSymbol(plain.ctx, winder, layout, view);
    drawStairsSymbol(mirrored.ctx, { ...winder, mirrored: true }, layout, view);
    const start = (calls: Call[]) => points(calls, 'arc')[0]!;
    // Stair centre at world (1, 2) → (310, 360). The plain winder's foot is on the −x half.
    expect(start(plain.calls)[0]).toBeLessThan(310);
    expect(start(mirrored.calls)[0]).toBeGreaterThan(310);
    expect(start(mirrored.calls)[0]).toBeCloseTo(620 - start(plain.calls)[0]!);
    expect(start(mirrored.calls)[1]).toBeCloseTo(start(plain.calls)[1]!);
    // The two symbols never coincide, though both cover the same footprint.
    expect(points(plain.calls, 'moveTo')).not.toEqual(points(mirrored.calls, 'moveTo'));
  });

  it('keeps only the arrow when the treads would pack tighter than the minimap can show', () => {
    const { ctx, calls } = recordingContext();
    drawStairsSymbol(ctx, straight, layout, { scale: 8, offsetX: 4, offsetY: 4 });
    // 2.4 m × 8 px/m over 14 treads is 1.4 px a tread: no nosings, just the shaft and barbs.
    expect(points(calls, 'moveTo')).toHaveLength(3);
  });

  it('draws nothing for an unplaced item', () => {
    const { ctx, calls } = recordingContext();
    const { position: _placed, ...unplaced } = straight;
    drawStairsSymbol(ctx, unplaced, layout, view);
    expect(calls).toHaveLength(0);
  });
});

describe('drawStairwellHoles (#290)', () => {
  const ground = makeFloor({ id: 'g', items: [straight, winder] });
  const first = makeFloor({ id: 'f', name: 'First Floor' });
  const building = makeLayout({ floors: [ground, first] });

  it('draws one dashed outline per stair below, and nothing on the ground floor', () => {
    const upstairs = recordingContext();
    drawStairwellHoles(upstairs.ctx, building, 1, view);
    // The straight flight's rectangle (4 corners) and the winder's L (6),
    // then one line per run of the guard rail round them (#923).
    const rails = stairwellRailSegments(building, 1).length;
    expect(rails).toBeGreaterThan(0);
    expect(points(upstairs.calls, 'moveTo')).toHaveLength(2 + rails);
    expect(points(upstairs.calls, 'lineTo')).toHaveLength(3 + 5 + rails);
    expect(upstairs.dashes[0]).toEqual([6, 4]);
    expect(upstairs.texts).toEqual(['open below', 'open below']);

    const downstairs = recordingContext();
    drawStairwellHoles(downstairs.ctx, building, 0, view);
    expect(downstairs.calls).toHaveLength(0);
    const detached = recordingContext();
    drawStairwellHoles(detached.ctx, building, -1, view);
    expect(detached.calls).toHaveLength(0);
  });

  it('places the hole where the floor builder cuts it', () => {
    const { ctx, calls } = recordingContext();
    drawStairwellHoles(ctx, makeLayout({ floors: [makeFloor({ items: [straight] }), first] }), 1, view);
    const corners = [points(calls, 'moveTo')[0]!, ...points(calls, 'lineTo')];
    const xs = corners.map(([x]) => x!);
    const ys = corners.map(([, y]) => y!);
    // 1.3 m wide (1.2 m + 5 cm margin a side) about world x = 0, ending at the head of the flight.
    expect(Math.min(...xs)).toBeCloseTo(260 - 32.5);
    expect(Math.max(...xs)).toBeCloseTo(260 + 32.5);
    expect(Math.max(...ys)).toBeCloseTo(260 + 60 + 2.5);
    expect(Math.min(...ys)).toBeGreaterThan(260 - 60);
  });
});

describe('drawStairwellHoles draws the hole the 3D floor is cut with (#559)', () => {
  const W = 8;
  const D = 8;
  const flight = (overrides: Partial<FurnitureItem> = {}) =>
    makeItem({ id: 's', type: 'stairs', width: 1.2, depth: 2.4, height: 3, position: { x: 0, z: 0 }, rotation: 0, ...overrides });
  const building = (items: FurnitureItem[], cutout?: FootprintCutout): RoomLayout =>
    makeLayout({ width: W, height: D, floors: [makeFloor({ id: 'g', items, height: 3 }), makeFloor({ id: 'f', height: 3 })], ...(cutout ? { cutout } : {}) });

  /** The canvas outlines, back in world metres. */
  function drawn(layout: RoomLayout): { outlines: Array<Array<[number, number]>>; labels: number } {
    const { ctx, calls, texts } = recordingContext();
    drawStairwellHoles(ctx, layout, 1, view);
    // Each void is a moveTo and three or more lineTos; the rail's runs that
    // follow are single moveTo/lineTo pairs.
    const runs: Call[][] = [];
    for (const call of calls) {
      if (call.op === 'moveTo') runs.push([call]);
      else if (call.op === 'lineTo') runs.at(-1)?.push(call);
    }
    const outlines = runs
      .filter((run) => run.length >= 4)
      .map((run) => run.map(({ args: [x, y] }): [number, number] => [(x! - view.offsetX) / view.scale - W / 2, (y! - view.offsetY) / view.scale - D / 2]));
    return { outlines, labels: texts.length };
  }

  /** Whether the 3D floor plate (shape space [x, -z]) covers world (x, z). */
  function plateCovers(geometry: THREE.BufferGeometry, x: number, z: number): boolean {
    const position = geometry.getAttribute('position');
    const index = geometry.getIndex();
    const count = index ? index.count : position.count;
    const at = (i: number) => (index ? index.getX(i) : i);
    const y = -z;
    for (let t = 0; t < count; t += 3) {
      const [a, b, c] = [at(t), at(t + 1), at(t + 2)];
      const ax = position.getX(a), ay = position.getY(a);
      const bx = position.getX(b), by = position.getY(b);
      const cx = position.getX(c), cy = position.getY(c);
      const d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by);
      const d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy);
      const d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay);
      const negative = d1 < 0 || d2 < 0 || d3 < 0;
      const positive = d1 > 0 || d2 > 0 || d3 > 0;
      if (!(negative && positive)) return true;
    }
    return false;
  }

  function inside(outline: ReadonlyArray<readonly [number, number]>, x: number, z: number): boolean {
    let hit = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [xi, zi] = outline[i]!;
      const [xj, zj] = outline[j]!;
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) hit = !hit;
    }
    return hit;
  }

  function nearEdge(outline: ReadonlyArray<readonly [number, number]>, x: number, z: number): boolean {
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [x1, z1] = outline[j]!;
      const [x2, z2] = outline[i]!;
      const dx = x2 - x1;
      const dz = z2 - z1;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x - (x1 + t * dx), z - (z1 + t * dz)) < 0.01) return true;
    }
    return false;
  }

  /** Grid points inside the footprint where the plan's void and the 3D plate disagree. */
  function disagreements(layout: RoomLayout): Array<{ x: number; z: number; void: boolean; plate: boolean }> {
    const { outlines } = drawn(layout);
    const geometry = buildFloorGeometryWithOpenings(THREE, W, D, computeFloorOpenings(layout.floors[0]), layout.cutout);
    const found: Array<{ x: number; z: number; void: boolean; plate: boolean }> = [];
    for (let x = -W / 2 + 0.0123; x < W / 2; x += 0.05) {
      for (let z = -D / 2 + 0.0071; z < D / 2; z += 0.05) {
        if (outlines.some((outline) => nearEdge(outline, x, z))) continue;
        const inVoid = outlines.some((outline) => inside(outline, x, z));
        const plate = plateCovers(geometry, x, z);
        // Off the footprint (the notch) there is no plate, and the plan must draw no void either.
        if (!isInsideBuilding(layout, x, z)) {
          if (inVoid || plate) found.push({ x, z, void: inVoid, plate });
          continue;
        }
        if (inVoid === plate) found.push({ x, z, void: inVoid, plate });
      }
    }
    geometry.dispose();
    return found;
  }

  it('stops a stair against a wall at the wall, as the 3D hole does', () => {
    // The raw hole (5 cm margin) would run to x = 4.05, past the 4 m wall.
    const layout = building([flight({ position: { x: 3.4, z: 0 } })]);
    const { outlines, labels } = drawn(layout);
    expect(outlines).toHaveLength(1);
    expect(Math.max(...outlines[0]!.map(([x]) => x))).toBeLessThan(W / 2);
    expect(labels).toBe(1);
    expect(disagreements(layout)).toEqual([]);
  });

  it('draws two overlapping stairs as the one void the 3D floor cuts, with one label', () => {
    const layout = building([flight({ id: 'a' }), flight({ id: 'b', position: { x: 0.8, z: 0.4 } })]);
    const { outlines, labels } = drawn(layout);
    expect(outlines).toHaveLength(1);
    expect(labels).toBe(1);
    expect(disagreements(layout)).toEqual([]);
  });

  it('agrees for a winder turned a quarter beside a flight, and by the notch of an L', () => {
    const winderAndFlight = building([
      flight({ id: 'a' }),
      flight({ id: 'w', width: 2, depth: 2.6, stairsShape: 'winder', rotation: Math.PI / 2, position: { x: 1.4, z: 0.6 } }),
    ]);
    expect(disagreements(winderAndFlight)).toEqual([]);
    const byNotch = building([flight({ position: { x: 0.9, z: -2.4 } })], { corner: 'ne', width: 3, depth: 3 });
    expect(disagreements(byNotch)).toEqual([]);
  });
});
