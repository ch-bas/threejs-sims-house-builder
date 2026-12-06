import { describe, expect, it, vi } from 'vitest';
import { USDZ_TABLE_SCALE } from '../three/usdz-export';
import { makeFloor, makeItem, makeLayout, makeUnplacedItem } from './__testfixtures__/fixtures';
import {
  AR_TABLE_SCALE,
  AR_TURN_STEP,
  arItemFor,
  arModeFront,
  arModeScale,
  arSessionInit,
  immersiveArSupported,
  isUpwardSurface,
  normaliseAngle,
  placeAt,
  posePosition,
  yawFacingViewer,
} from './webxr-ar';

/** A column-major pose: rotation about x by `tilt`, then a translation. */
function pose(x: number, y: number, z: number, tilt = 0): number[] {
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  // Columns: x axis, y axis (the surface normal), z axis, translation.
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, x, y, z, 1];
}

describe('scales', () => {
  it('puts the house at table size, the same as the USDZ, and an item life-size', () => {
    expect(AR_TABLE_SCALE).toBe(USDZ_TABLE_SCALE);
    expect(arModeScale('house')).toBe(1 / 50);
    expect(arModeScale('item')).toBe(1);
    // A 10 m house is 20 cm on the table.
    expect(10 * arModeScale('house')).toBeCloseTo(0.2, 10);
  });

  it('knows which way each model looks: the street side (north, −z) or the item front (+z)', () => {
    expect(arModeFront('house')).toBe(-1);
    expect(arModeFront('item')).toBe(1);
  });
});

describe('immersiveArSupported', () => {
  it('says no without WebXR', async () => {
    expect(await immersiveArSupported(undefined)).toBe(false);
    expect(await immersiveArSupported({} as XRSystem)).toBe(false);
  });

  it('asks for immersive-ar and passes the answer on', async () => {
    const isSessionSupported = vi.fn(async () => true);
    expect(await immersiveArSupported({ isSessionSupported })).toBe(true);
    expect(isSessionSupported).toHaveBeenCalledWith('immersive-ar');
    expect(await immersiveArSupported({ isSessionSupported: async () => false })).toBe(false);
  });

  it('says no on a refusal or a probe that never answers', async () => {
    expect(await immersiveArSupported({ isSessionSupported: () => Promise.reject(new Error('SecurityError')) })).toBe(false);
    expect(
      await immersiveArSupported({
        isSessionSupported: () => {
          throw new Error('sync');
        },
      })
    ).toBe(false);
    vi.useFakeTimers();
    try {
      const answer = immersiveArSupported({ isSessionSupported: () => new Promise<boolean>(() => {}) }, 100);
      await vi.advanceTimersByTimeAsync(100);
      expect(await answer).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('arSessionInit', () => {
  it('requires the hit test and asks for the DOM overlay only with a root', () => {
    const root = {} as Element;
    expect(arSessionInit(root)).toEqual({ requiredFeatures: ['hit-test'], optionalFeatures: ['dom-overlay'], domOverlay: { root } });
    expect(arSessionInit(null)).toEqual({ requiredFeatures: ['hit-test'] });
  });
});

describe('hit poses', () => {
  it('reads the position from the translation column', () => {
    expect(posePosition(pose(1, -0.8, -2))).toEqual({ x: 1, y: -0.8, z: -2 });
    expect(posePosition(new Float32Array(pose(0.5, 0, 0)))).toEqual({ x: 0.5, y: 0, z: 0 });
  });

  it('takes floors and table tops, not walls or ceilings', () => {
    expect(isUpwardSurface(pose(0, 0, 0))).toBe(true);
    expect(isUpwardSurface(pose(0, 0, 0, (20 * Math.PI) / 180))).toBe(true);
    expect(isUpwardSurface(pose(0, 0, 0, (30 * Math.PI) / 180))).toBe(false);
    expect(isUpwardSurface(pose(0, 0, 0, Math.PI / 2))).toBe(false);
    expect(isUpwardSurface(pose(0, 0, 0, Math.PI))).toBe(false);
    expect(isUpwardSurface(new Array(16).fill(0))).toBe(false);
  });
});

describe('yawFacingViewer', () => {
  /** Where the front axis (±z) points after a turn by `yaw` about y. */
  const frontAfter = (yaw: number, front: 1 | -1) => ({ x: Math.sin(yaw) * front, z: Math.cos(yaw) * front });

  it.each([
    [{ x: 0, y: 1.5, z: 2 }],
    [{ x: 2, y: 1.5, z: 0 }],
    [{ x: -1, y: 1.5, z: -3 }],
    [{ x: 3, y: 1.5, z: -0.5 }],
  ])('points the model front at a viewer at %o', (viewer) => {
    const at = { x: 0, y: 0, z: 0 };
    for (const front of [1, -1] as const) {
      const yaw = yawFacingViewer(at, viewer, front);
      expect(yaw).toBeGreaterThanOrEqual(0);
      expect(yaw).toBeLessThan(Math.PI * 2);
      const direction = frontAfter(yaw, front);
      const length = Math.hypot(viewer.x, viewer.z);
      expect(direction.x).toBeCloseTo(viewer.x / length, 10);
      expect(direction.z).toBeCloseTo(viewer.z / length, 10);
    }
  });

  it('keeps the model unturned under a viewer straight above', () => {
    expect(yawFacingViewer({ x: 1, y: 0, z: 1 }, { x: 1, y: 2, z: 1 }, 1)).toBe(0);
  });

  it('normalises into [0, 2π)', () => {
    expect(normaliseAngle(-Math.PI / 2)).toBeCloseTo((3 * Math.PI) / 2, 12);
    expect(normaliseAngle(Math.PI * 2)).toBe(0);
    expect(normaliseAngle(Math.PI * 5)).toBeCloseTo(Math.PI, 12);
  });
});

describe('placeAt', () => {
  it('stands the model on the hit, facing the viewer, plus the turns asked for', () => {
    const hit = pose(0.4, -0.7, -1.2);
    const viewer = { x: 0.4, y: 0.6, z: 0 };
    // The viewer is at +z from the hit: an item (front +z) is unturned, the house (front −z) half a turn.
    expect(placeAt(hit, viewer, 'item')).toEqual({ x: 0.4, y: -0.7, z: -1.2, yaw: 0 });
    const house = placeAt(hit, viewer, 'house')!;
    expect(house.yaw).toBeCloseTo(Math.PI, 10);
    const turned = placeAt(hit, viewer, 'item', 3)!;
    expect(turned.yaw).toBeCloseTo(3 * AR_TURN_STEP, 10);
    expect(placeAt(hit, viewer, 'item', 8)!.yaw).toBeCloseTo(0, 10);
  });

  it('places nothing without a surface, or on a wall', () => {
    expect(placeAt(null, { x: 0, y: 0, z: 0 }, 'house')).toBeNull();
    expect(placeAt(pose(0, 0, -1, Math.PI / 2), { x: 0, y: 0, z: 0 }, 'house')).toBeNull();
  });
});

describe('arItemFor', () => {
  const sofa = makeItem({ id: 'sofa', type: 'sofa', name: 'Sofa', position: { x: 1, z: 0 } });
  const chair = makeItem({ id: 'chair', position: { x: -1, z: 0 } });
  const stored = makeUnplacedItem({ id: 'stored' });
  const layout = makeLayout({
    floors: [makeFloor({ items: [sofa, chair, stored] }), makeFloor({ id: 'upper', name: 'First Floor', items: [] })],
  });

  it('offers the one selected placed item on the active storey', () => {
    expect(arItemFor(layout, 0, new Set(['sofa']))).toEqual({ item: sofa, floorIndex: 0 });
  });

  it('offers nothing for no selection, several, an unplaced item or another storey', () => {
    expect(arItemFor(layout, 0, new Set())).toBeNull();
    expect(arItemFor(layout, 0, new Set(['sofa', 'chair']))).toBeNull();
    expect(arItemFor(layout, 0, new Set(['stored']))).toBeNull();
    expect(arItemFor(layout, 1, new Set(['sofa']))).toBeNull();
    expect(arItemFor(layout, 5, new Set(['sofa']))).toBeNull();
  });
});
