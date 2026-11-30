import { describe, expect, it } from 'vitest';
import {
  SETTLE_BLEND_FRAMES,
  SETTLE_MAX_QUIET_MS,
  SETTLE_QUIET_MS,
  aoTargetSize,
  createSettleSchedule,
  occludes,
  withSwappedMaterials,
} from './settled-frame';

/** Drive the loop at 60 Hz: a normal frame while `moving(t)`, otherwise ask the schedule. Returns the settled steps. */
function run(schedule: ReturnType<typeof createSettleSchedule>, from: number, to: number, moving: (t: number) => boolean, reducedMotion = false) {
  const steps: Array<{ t: number; computeAo: boolean; strength: number }> = [];
  for (let t = from; t < to; t += 1000 / 60) {
    if (moving(t)) schedule.noteFrame(t);
    else {
      const step = schedule.next(t, reducedMotion);
      if (step) steps.push({ t, ...step });
    }
  }
  return steps;
}

describe('settled frame schedule (#760)', () => {
  it('never draws a settled frame while anything moves', () => {
    const schedule = createSettleSchedule();
    expect(run(schedule, 0, 5000, () => true)).toEqual([]);
  });

  it('waits for the quiet time, computes once, fades in, then draws nothing', () => {
    const schedule = createSettleSchedule();
    const steps = run(schedule, 0, 3000, (t) => t < 1000);
    expect(steps).toHaveLength(SETTLE_BLEND_FRAMES);
    expect(steps[0]!.t - 1000).toBeGreaterThanOrEqual(SETTLE_QUIET_MS - 17);
    expect(steps[0]!.t - 1000).toBeLessThan(SETTLE_QUIET_MS + 17);
    expect(steps.map((s) => s.computeAo)).toEqual([true, ...Array(SETTLE_BLEND_FRAMES - 1).fill(false)]);
    expect(steps.at(-1)!.strength).toBe(1);
    for (let i = 1; i < steps.length; i++) expect(steps[i]!.strength).toBeGreaterThan(steps[i - 1]!.strength);
    // Settled: idle frames ask and get nothing.
    expect(schedule.isDue(10_000)).toBe(false);
  });

  it('cuts straight to full strength under reduced motion', () => {
    const steps = run(createSettleSchedule(), 0, 2000, (t) => t < 500, true);
    expect(steps).toEqual([expect.objectContaining({ computeAo: true, strength: 1 })]);
  });

  it('goes straight back to the normal path on any movement, mid-fade too', () => {
    const schedule = createSettleSchedule();
    run(schedule, 0, 1000, (t) => t < 100);
    // Moving again: no settled steps while it moves.
    const during = run(schedule, 1000, 2000, () => true);
    expect(during).toEqual([]);
    // And a fresh, computed settle after it stops.
    const after = run(schedule, 2000, 4000, (t) => t < 2100);
    expect(after[0]!.computeAo).toBe(true);
  });

  it('backs off when the scene keeps redrawing itself just slower than the quiet time, until the next input', () => {
    const schedule = createSettleSchedule();
    // A redraw every 250 ms (an auto-cycling sun): each settle is broken soon after.
    const steps = run(schedule, 0, 20_000, (t) => Math.floor(t / 250) !== Math.floor((t - 1000 / 60) / 250));
    const computes = steps.filter((s) => s.computeAo).length;
    expect(computes).toBeLessThanOrEqual(2);
    expect(schedule.quietMs).toBeGreaterThan(250);
    expect(schedule.quietMs).toBeLessThanOrEqual(SETTLE_MAX_QUIET_MS);
    schedule.noteInput();
    expect(schedule.quietMs).toBe(SETTLE_QUIET_MS);
  });

  it('waits while the camera still drifts between drawn frames', () => {
    const schedule = createSettleSchedule();
    schedule.noteFrame(0);
    for (let t = 0; t <= 600; t += 50) schedule.noteMotion(t);
    expect(schedule.isDue(700)).toBe(false);
    expect(schedule.isDue(600 + SETTLE_QUIET_MS)).toBe(true);
  });

  it('does not back off when the person broke the settle', () => {
    const schedule = createSettleSchedule();
    run(schedule, 0, 400, (t) => t < 100);
    schedule.noteInput();
    schedule.noteFrame(450);
    expect(schedule.quietMs).toBe(SETTLE_QUIET_MS);
  });

  it('keeps the quiet time when a settled frame lasted past the backoff window', () => {
    const schedule = createSettleSchedule();
    run(schedule, 0, 3000, (t) => t < 100);
    schedule.noteFrame(5000);
    expect(schedule.quietMs).toBe(SETTLE_QUIET_MS);
  });
});

describe('occlusion buffers', () => {
  it('work in CSS pixels, capped on the long edge', () => {
    expect(aoTargetSize(2880, 1800, 2)).toEqual({ width: 1440, height: 900 });
    expect(aoTargetSize(1280, 720, 1)).toEqual({ width: 1280, height: 720 });
    expect(aoTargetSize(8000, 5000, 1)).toEqual({ width: 2048, height: 1280 });
    expect(aoTargetSize(0, 0, 2)).toEqual({ width: 1, height: 1 });
  });
});

describe('what takes part in the occlusion', () => {
  const lit = { type: 'MeshStandardMaterial', visible: true, transparent: false, depthWrite: true, colorWrite: true, alphaTest: 0, side: 0 };
  it('takes lit, opaque, solid surfaces', () => {
    expect(occludes(lit)).toBe(true);
    expect(occludes({ ...lit, type: 'MeshLambertMaterial', side: 2 })).toBe(true);
  });
  it('leaves out glass, overlays, cut-outs, clipped roofs and unlit glows', () => {
    expect(occludes({ ...lit, transparent: true })).toBe(false);
    expect(occludes({ ...lit, depthWrite: false })).toBe(false);
    expect(occludes({ ...lit, alphaTest: 0.5 })).toBe(false);
    expect(occludes({ ...lit, alphaMap: {} })).toBe(false);
    expect(occludes({ ...lit, clippingPlanes: [{}] })).toBe(false);
    expect(occludes({ ...lit, type: 'MeshBasicMaterial' })).toBe(false);
    expect(occludes({ ...lit, type: 'SpriteMaterial' })).toBe(false);
    expect(occludes({ ...lit, visible: false })).toBe(false);
  });
});

describe('material swap for the depth and normal pass', () => {
  type Obj = { name: string; material?: unknown };
  const sceneOf = (objects: Obj[]) => ({ traverseVisible: (cb: (o: unknown) => void) => objects.forEach(cb) });

  it('puts every material back after the draw, arrays and empty slots too', () => {
    const objects: Obj[] = [{ name: 'a', material: 'A' }, { name: 'b', material: ['B1', undefined, 'B3'] }, { name: 'group' }];
    const seen: unknown[] = [];
    withSwappedMaterials<string>(sceneOf(objects), (m) => `n(${m ?? '-'})`, () => seen.push(...objects.map((o) => o.material)));
    expect(seen).toEqual(['n(A)', ['n(B1)', 'n(-)', 'n(B3)'], undefined]);
    expect(objects.map((o) => o.material)).toEqual(['A', ['B1', undefined, 'B3'], undefined]);
  });

  it('puts every material back when a pick throws mid-traversal', () => {
    const objects: Obj[] = [{ name: 'a', material: 'A' }, { name: 'b', material: 'B' }, { name: 'c', material: 'C' }];
    const pick = (m: string | null | undefined) => {
      if (m === 'B') throw new Error('bad material');
      return 'normal';
    };
    expect(() => withSwappedMaterials<string>(sceneOf(objects), pick, () => {})).toThrow('bad material');
    expect(objects.map((o) => o.material)).toEqual(['A', 'B', 'C']);
  });

  it('puts every material back when the draw throws', () => {
    const objects: Obj[] = [{ name: 'a', material: 'A' }, { name: 'b', material: ['B'] }];
    expect(() => withSwappedMaterials<string>(sceneOf(objects), () => 'normal', () => { throw new Error('lost context'); })).toThrow('lost context');
    expect(objects.map((o) => o.material)).toEqual(['A', ['B']]);
  });

  it('reads an empty material slot as left out', () => {
    expect(occludes(undefined)).toBe(false);
    expect(occludes(null)).toBe(false);
  });
});
