import { describe, expect, it } from 'vitest';
import { layoutReducer, type LayoutState } from '../hooks/layout-reducer';
import { makeFloor, makeLayout } from './__testfixtures__/fixtures';
import {
  BALCONY_MAX_DEPTH,
  balconyMisfit,
  balconyRails,
  balconyRect,
  balconiesSceneKey,
  balconyWallFrame,
  coverFrame,
  coverPosts,
  repairBalconies,
  shownBalconies,
} from './extensions';
import { groundsFromSceneKey, groundsSceneKey, laidGrounds, raisedGroundsKey, repairGrounds } from './grounds';
import { svgExtensions, dxfExtensions } from './plan-export/extensions-export';
import { planContentBounds } from './plan-export/plan-geometry';
import { parseStoredLayout } from './schema';
import { buildWalkerColliders } from './walk-collision';
import { buildWalkWorld, walkSurfaceAt, type WalkSurface } from './walk-world';
import type { Balcony, GroundPatch, RoomLayout } from './types';

const twoStoreys = (balconies: Balcony[] = []): RoomLayout =>
  makeLayout({
    width: 8,
    height: 6,
    floors: [makeFloor(), makeFloor({ id: 'up', name: 'Upstairs', ...(balconies.length ? { balconies } : {}) })],
  });

const south: Balcony = { id: 'b1', wall: 'south', at: 0, width: 2.4, depth: 1.2 };

describe('covers over garden surfaces (#1117)', () => {
  const paving: GroundPatch = { id: 'g1', kind: 'paving', x: 4, z: -2, w: 3, d: 5 };

  it('stands posts round the surface, a beam span apart at most', () => {
    const posts = coverPosts(paving);
    expect(posts.length).toBe(6); // 2 along x, 3 along z (5 m > 3.6 m span)
    for (const post of posts) {
      expect(post.x).toBeGreaterThan(paving.x);
      expect(post.x).toBeLessThan(paving.x + paving.w);
      expect(post.z).toBeGreaterThan(paving.z);
      expect(post.z).toBeLessThan(paving.z + paving.d);
    }
    const { topY } = coverFrame({ ...paving, cover: 'pergola' }, undefined, 3);
    expect(topY).toBeGreaterThan(1.9);
  });

  it('sets, keeps and clears a cover in one undoable step each', () => {
    const start: LayoutState = { layout: makeLayout({ width: 8, height: 6, grounds: [paving] }), activeFloorIndex: 0 };
    const covered = layoutReducer(start, { type: 'setGroundCover', id: 'g1', cover: 'carport' });
    expect(covered.layout.grounds?.[0]?.cover).toBe('carport');
    expect(layoutReducer(covered, { type: 'setGroundCover', id: 'g1', cover: 'carport' })).toBe(covered);
    const open = layoutReducer(covered, { type: 'setGroundCover', id: 'g1', cover: null });
    expect(open.layout.grounds?.[0]).toEqual(paving);
    // Too small for a cover.
    const tiny: LayoutState = { layout: makeLayout({ grounds: [{ ...paving, w: 0.5 }] }), activeFloorIndex: 0 };
    expect(layoutReducer(tiny, { type: 'setGroundCover', id: 'g1', cover: 'pergola' })).toBe(tiny);
  });

  it('carries the cover through the schema and the scene key; the raised key ignores it', () => {
    expect(repairGrounds([{ ...paving, cover: 'pergola' }])?.[0]?.cover).toBe('pergola');
    expect(repairGrounds([{ ...paving, cover: 'tent' }])).toBeUndefined();
    const layout = makeLayout({ width: 8, height: 6, grounds: [{ ...paving, kind: 'deck', cover: 'pergola' }] });
    const key = groundsSceneKey(layout);
    expect(groundsFromSceneKey(key)[0]?.cover).toBe('pergola');
    expect(raisedGroundsKey(key)).not.toContain('pergola');
    // An old key without covers reads as before.
    expect(groundsSceneKey(makeLayout({ width: 8, height: 6, grounds: [paving] }))).toBe(JSON.stringify([['paving', 4, -2, 3, 5]]));
    const parsed = parseStoredLayout(JSON.parse(JSON.stringify(layout)));
    expect(parsed?.grounds?.[0]?.cover).toBe('pergola');
  });

  it('is drawn in the SVG and the DXF and blocks the walker at its posts only', () => {
    const layout = makeLayout({ width: 8, height: 6, grounds: [{ ...paving, cover: 'carport' }] });
    const floor = layout.floors[0]!;
    const svg = svgExtensions(layout, floor, (x) => String(x * 10), (z) => String(z * 10), 10, '#000');
    expect(svg).toContain('data-cover="carport"');
    const lines: string[] = [];
    dxfExtensions(
      { polyline: (layer) => void lines.push(layer), text: (layer, _at, _h, value) => void lines.push(`${layer}:${value}`) },
      layout,
      floor,
      (x, z) => [x, z],
      0.2
    );
    expect(lines).toContain('GROUNDS:Carport');
    const colliders = buildWalkerColliders({ width: 8, depth: 6, floors: layout.floors, ...(layout.grounds ? { grounds: layout.grounds } : {}) });
    expect(colliders[0]!.filter((box) => box.outdoor && box.hw < 0.1).length).toBe(coverPosts(paving).length);
    expect(laidGrounds(layout)[0]?.cover).toBe('carport');
  });
});

describe('balconies (#1117)', () => {
  it('lies out from its wall, on an upper storey only', () => {
    const layout = twoStoreys([south]);
    expect(balconyRect(south, layout)).toEqual({ x0: -1.2, x1: 1.2, z0: 3, z1: 4.2 });
    expect(shownBalconies(layout, 1)).toHaveLength(1);
    expect(balconyMisfit(south, layout, 0, [])).toBe('ground-floor');
    expect(balconyMisfit({ ...south, at: 3.5 }, layout, 1, [])).toBe('off-wall');
    expect(balconyMisfit({ ...south, id: 'b2' }, layout, 1, [south])).toBe('overlap');
    expect(balconyMisfit({ ...south, wall: 'east' }, { ...layout, neighbours: { east: true } }, 1, [])).toBe('party-wall');
  });

  it('stands out into the L’s notch from its inner walls, and only on walls that exist', () => {
    const layout = { ...twoStoreys(), cutout: { corner: 'se' as const, width: 3, depth: 1 } };
    expect(balconyWallFrame(layout, 'notch-z')!.out).toBe(1);
    const inner: Balcony = { id: 'n', wall: 'notch-x', at: 2.5, width: 1, depth: 2 };
    expect(balconyRect(inner, layout)).toEqual({ x0: 2, x1: 3, z0: 2, z1: 4 });
    expect(balconyMisfit(inner, layout, 1, [])).toBeNull();
    // The south wall is shortened by the notch: past its end is off the wall.
    expect(balconyMisfit({ ...south, at: 1 }, layout, 1, [])).toBe('off-wall');
    expect(balconyMisfit(inner, twoStoreys(), 1, [])).toBe('off-wall');
  });

  it('has a railing on its three open sides', () => {
    const layout = twoStoreys([south]);
    const [shown] = shownBalconies(layout, 1);
    const runs = balconyRails(shown!.rect, shown!.frame);
    expect(runs).toHaveLength(3);
    expect(runs.every((run) => !(run.z1 === 3 && run.z2 === 3))).toBe(true);
  });

  it('is added, fitted, moved and removed through the reducer on the active storey', () => {
    const start: LayoutState = { layout: twoStoreys(), activeFloorIndex: 1 };
    const added = layoutReducer(start, { type: 'addBalcony', balcony: { ...south, width: 40 } });
    expect(added.layout.floors[1]?.balconies?.[0]).toEqual({ ...south, width: 8 });
    expect(layoutReducer({ ...start, activeFloorIndex: 0 }, { type: 'addBalcony', balcony: south })).toEqual({ ...start, activeFloorIndex: 0 });
    const moved = layoutReducer(added, { type: 'updateBalcony', id: 'b1', patch: { width: 2, at: 3 } });
    expect(moved.layout.floors[1]?.balconies?.[0]).toMatchObject({ width: 2, at: 3 });
    expect(layoutReducer(moved, { type: 'updateBalcony', id: 'b1', patch: { width: 2 } })).toBe(moved);
    const gone = layoutReducer(moved, { type: 'removeBalcony', id: 'b1' });
    expect(gone.layout.floors[1]?.balconies).toBeUndefined();
  });

  it('is repaired by the schema, never refused', () => {
    expect(repairBalconies([south, { ...south }, { id: 'x', wall: 'roof', at: 0, width: 1, depth: 1 }, { ...south, id: 'b3', depth: BALCONY_MAX_DEPTH + 1 }])).toEqual([south]);
    const parsed = parseStoredLayout(JSON.parse(JSON.stringify(twoStoreys([{ ...south, extra: 1 } as Balcony]))));
    expect(parsed?.floors[1]?.balconies).toEqual([south]);
  });

  it('is walked on from its storey, walked under from the lot, and railed in', () => {
    const layout = twoStoreys([south]);
    const world = buildWalkWorld({ width: 8, depth: 6, floors: layout.floors });
    const out: WalkSurface = { y: 0, kind: 'floor', floorIndex: 0 };
    const y = world.elevations[1]!;
    expect(walkSurfaceAt(world, 0, 3.5, y, 'floor', out)).toBe(true);
    expect(out).toEqual({ y, kind: 'floor', floorIndex: 1 });
    expect(walkSurfaceAt(world, 0, 3.5, 0, 'ground', out)).toBe(true);
    expect(out.kind).toBe('ground');
    const colliders = buildWalkerColliders({ width: 8, depth: 6, floors: layout.floors });
    const rails = colliders[1]!.filter((box) => box.outdoor && box.bottom === y);
    expect(rails).toHaveLength(3);
  });

  it('widens its storey’s sheet and changes the scene key', () => {
    const layout = twoStoreys([south]);
    expect(planContentBounds(layout, layout.floors[1]!).maxZ).toBeCloseTo(4.2);
    expect(planContentBounds(layout, layout.floors[0]!).maxZ).toBe(3);
    expect(balconiesSceneKey(twoStoreys())).toBe('');
    expect(balconiesSceneKey(layout)).not.toBe('');
  });
});
