import { describe, expect, it } from 'vitest';
import { layoutReducer, type LayoutState } from '../hooks/layout-reducer';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import {
  BALCONY_MAX_DEPTH,
  BALCONY_SLAB,
  COVER_CLEARANCE,
  balconyMisfit,
  balconyRails,
  balconyRect,
  balconyRefusal,
  balconiesSceneKey,
  balconyStates,
  balconyWallFrame,
  coverBuildUp,
  coverFrame,
  coverMisfit,
  coverPostSpots,
  coverPosts,
  coversFromSceneKey,
  coversSceneKey,
  repairBalconies,
  shownBalconies,
  standingCovers,
  withCoverPosts,
} from './extensions';
import { collisionReason } from './geometry';
import { DECK_RISE, groundsSceneKey, laidGrounds, repairGrounds } from './grounds';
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
  const paving: GroundPatch = { id: 'g1', kind: 'paving', x: 5, z: -2, w: 3, d: 5 };
  const site = makeLayout({ width: 8, height: 6, grounds: [paving] });

  it('stands posts round the surface, a beam span apart at most', () => {
    const posts = coverPosts(paving, site);
    expect(posts.length).toBe(6); // 2 along x, 3 along z (5 m > 3.6 m span)
    for (const post of posts) {
      expect(post.x).toBeGreaterThan(paving.x);
      expect(post.x).toBeLessThan(paving.x + paving.w);
      expect(post.z).toBeGreaterThan(paving.z);
      expect(post.z).toBeLessThan(paving.z + paving.d);
    }
    const frame = coverFrame({ ...paving, cover: 'pergola' }, site);
    expect(typeof frame === 'string' ? frame : frame.topY).toBeCloseTo(COVER_CLEARANCE);
  });

  it('fixes its beam to the wall it stands against: no post there, nor in front of a door', () => {
    // Against the south wall (z = 3), 6 m wide: three posts on each long edge, none on the wall's.
    const terrace: GroundPatch = { id: 't', kind: 'paving', x: -3, z: 3, w: 6, d: 3 };
    const open = makeLayout({ width: 8, height: 6, grounds: [terrace] });
    expect(coverPostSpots(terrace).filter((post) => post.z < 3.3)).toHaveLength(3);
    expect(coverPosts(terrace, open).filter((post) => post.z < 3.3)).toHaveLength(0);
    // A little way off the wall (5 cm) is still against it.
    expect(coverPosts({ ...terrace, z: 3.05 }, open).filter((post) => post.z < 3.4)).toHaveLength(0);
    // A garden door on the south wall: the posts out in front of it, within its swing, go too.
    const door = makeItem({ id: 'd', type: 'door', width: 0.9, depth: 0.1, position: { x: 0, z: 3 } });
    const away: GroundPatch = { id: 'a', kind: 'paving', x: -3, z: 3.4, w: 6, d: 2 };
    const withDoor = makeLayout({ width: 8, height: 6, grounds: [away], floors: [makeFloor({ items: [door] })] });
    const near = coverPosts(away, withDoor).filter((post) => post.z < 3.7);
    expect(near.some((post) => Math.abs(post.x) < 0.6)).toBe(false);
    expect(coverPosts(away, makeLayout({ width: 8, height: 6, grounds: [away] })).filter((post) => post.z < 3.7).some((post) => Math.abs(post.x) < 0.6)).toBe(true);
  });

  it('sets, keeps and clears a cover in one undoable step each', () => {
    const start: LayoutState = { layout: site, activeFloorIndex: 0 };
    const covered = layoutReducer(start, { type: 'setGroundCover', id: 'g1', cover: 'carport' });
    expect(covered.layout.grounds?.[0]?.cover).toBe('carport');
    expect(layoutReducer(covered, { type: 'setGroundCover', id: 'g1', cover: 'carport' })).toBe(covered);
    const open = layoutReducer(covered, { type: 'setGroundCover', id: 'g1', cover: null });
    expect(open.layout.grounds?.[0]).toEqual(paving);
    // Too small for a cover.
    const tiny: LayoutState = { layout: makeLayout({ grounds: [{ ...paving, w: 0.5 }] }), activeFloorIndex: 0 };
    expect(layoutReducer(tiny, { type: 'setGroundCover', id: 'g1', cover: 'pergola' })).toBe(tiny);
  });

  it('drops an unknown cover in the schema and keeps the surface; the scene key carries the posts and height', () => {
    expect(repairGrounds([{ ...paving, cover: 'pergola' }])?.[0]?.cover).toBe('pergola');
    expect(repairGrounds([{ ...paving, cover: 'awning' }])).toEqual([paving]);
    const parsed = parseStoredLayout(JSON.parse(JSON.stringify(makeLayout({ width: 8, height: 6, grounds: [{ ...paving, cover: 'tent' } as unknown as GroundPatch] }))));
    expect(parsed?.grounds).toEqual([paving]);
    const layout = makeLayout({ width: 8, height: 6, grounds: [{ ...paving, kind: 'deck', cover: 'pergola' }] });
    const [standing] = coversFromSceneKey(coversSceneKey(layout));
    expect(standing).toMatchObject({ cover: 'pergola', x: 5, z: -2, w: 3, d: 5 });
    expect(standing?.posts).toHaveLength(6);
    // The surfaces' own key is as it was before covers.
    expect(groundsSceneKey(makeLayout({ width: 8, height: 6, grounds: [{ ...paving, cover: 'carport' }] }))).toBe(JSON.stringify([['paving', 5, -2, 3, 5]]));
    expect(parseStoredLayout(JSON.parse(JSON.stringify(layout)))?.grounds?.[0]?.cover).toBe('pergola');
  });

  it('is lowered under a balcony over it, and refused where that leaves too little headroom', () => {
    const deck: GroundPatch = { id: 'g', kind: 'deck', x: -2, z: 3, w: 4, d: 2, cover: 'pergola' };
    const layout = makeLayout({ width: 8, height: 6, grounds: [deck], floors: [makeFloor({ height: 2.7 }), makeFloor({ id: 'up', balconies: [south] })] });
    const [shown] = shownBalconies(layout, 1);
    const frame = coverFrame({ ...deck, cover: 'pergola' }, layout);
    expect(typeof frame).not.toBe('string');
    if (typeof frame === 'string') return;
    expect(frame.topY).toBeLessThan(DECK_RISE + COVER_CLEARANCE);
    expect(frame.topY + coverBuildUp('pergola')).toBeLessThan(shown!.y - BALCONY_SLAB);
    // Under a 2.4 m ground storey the beams would be under 2 m: no cover.
    const low = makeLayout({ width: 8, height: 6, grounds: [deck], floors: [makeFloor({ height: 2.4 }), makeFloor({ id: 'up', balconies: [south] })] });
    expect(coverMisfit(low, 'g')).toBe('too-low');
    expect(standingCovers(low)).toEqual([]);
    const { cover: _cover, ...bare } = deck;
    const lowState: LayoutState = { layout: { ...low, grounds: [bare] }, activeFloorIndex: 0 };
    expect(layoutReducer(lowState, { type: 'setGroundCover', id: 'g', cover: 'carport' })).toBe(lowState);
    // Under the eaves of a low single-storey house with a roof, the same.
    const eaves = makeLayout({ width: 8, height: 6, roof: { style: 'gable' }, grounds: [{ ...deck, z: 3.1 }], floors: [makeFloor({ height: 2.2 })] });
    expect(coverMisfit(eaves, 'g')).toBe('too-low');
    expect(coverMisfit({ ...eaves, roof: { style: 'none' } }, 'g')).toBeNull();
  });

  it('keeps furniture off its posts', () => {
    const layout = makeLayout({ width: 8, height: 6, grounds: [{ ...paving, cover: 'carport' }] });
    const keepOut = withCoverPosts([], layout, 0);
    expect(keepOut.length).toBe(6);
    expect(withCoverPosts([], layout, 1)).toEqual([]);
    const [post] = standingCovers(layout)[0]!.posts;
    const planter = makeItem({ id: 'p', type: 'planter', category: 'outdoor', width: 0.5, depth: 0.5, position: { x: post!.x, z: post!.z } });
    expect(collisionReason(planter, [planter], 8, 6, { keepOut })).toEqual({ kind: 'post' });
    expect(collisionReason({ ...planter, position: { x: post!.x + 1, z: post!.z + 1 } }, [planter], 8, 6, { keepOut })).toBeNull();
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
    expect(colliders[0]!.filter((box) => box.outdoor && box.hw < 0.1).length).toBe(coverPosts(paving, layout).length);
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

  it('keeps off the neighbours’ side of the lot from the L’s inner walls, and off the pavement', () => {
    const notch: Balcony = { id: 'n', wall: 'notch-z', at: -2, width: 1.2, depth: 2.4 };
    const ell = makeLayout({ width: 8, height: 6, cutout: { corner: 'ne', width: 1, depth: 2 }, floors: [makeFloor(), makeFloor({ id: 'up', balconies: [notch] })] });
    expect(shownBalconies(ell, 1)).toHaveLength(1);
    const besideNeighbour = { ...ell, neighbours: { east: true } };
    expect(balconyMisfit(notch, besideNeighbour, 1, [])).toBe('neighbour');
    expect(shownBalconies(besideNeighbour, 1)).toEqual([]);
    const front: Balcony = { id: 'f', wall: 'north', at: 0, width: 2.4, depth: 2.4 };
    const street = makeLayout({ width: 8, height: 6, frontage: 'pavement', floors: [makeFloor(), makeFloor({ id: 'up', balconies: [front] })] });
    expect(balconyMisfit(front, street, 1, [])).toBe('street');
    expect(shownBalconies(street, 1)).toEqual([]);
    expect(shownBalconies({ ...street, frontage: undefined }, 1)).toHaveLength(1);
  });

  it('needs a storey tall enough for a door, walls built in 3D and shown', () => {
    const low = makeLayout({ width: 8, height: 6, floors: [makeFloor(), makeFloor({ id: 'up', height: 1.8, balconies: [south] })] });
    expect(balconyMisfit(south, low, 1, [])).toBe('too-low');
    const loft = makeLayout({ width: 8, height: 6, roof: { style: 'gable' }, floors: [makeFloor(), makeFloor({ id: 'up', height: 2.1, balconies: [south] })] });
    expect(balconyMisfit(south, loft, 1, [])).toBe('too-low');
    expect(balconyMisfit(south, { ...loft, roof: { style: 'flat' } }, 1, [])).toBeNull();
    const hidden = makeLayout({ width: 8, height: 6, floors: [makeFloor(), makeFloor({ id: 'up', hiddenWalls: ['south'], balconies: [south] })] });
    expect(balconyMisfit(south, hidden, 1, [])).toBe('hidden-wall');
    const traced = makeLayout({ width: 8, height: 6, floors: [makeFloor(), makeFloor({ id: 'up', floorPlanImage: 'data:image/png;base64,AA', balconies: [south] })] });
    expect(balconyMisfit(south, traced, 1, [])).toBe('traced');
    expect(balconyMisfit(south, { ...traced, floors: [traced.floors[0]!, { ...traced.floors[1]!, floorPlanMode: 'underlay' }] }, 1, [])).toBeNull();
  });

  it('gives the panel its reasons from the scene’s loop, and a hidden one can’t later win its spot', () => {
    const a: Balcony = { id: 'a', wall: 'south', at: -2, width: 2, depth: 1.2 };
    const b: Balcony = { id: 'b', wall: 'south', at: -0.5, width: 2, depth: 1.2 };
    const layout = makeLayout({ width: 8, height: 6, floors: [makeFloor(), makeFloor({ id: 'up', balconies: [a, b] })] });
    expect(balconyStates(layout, 1)).toEqual([
      { balcony: a, misfit: null },
      { balcony: b, misfit: 'overlap' },
    ]);
    // Clear of the shown one but on the hidden one, which would win once the first goes: refused now.
    const c: Balcony = { id: 'c', wall: 'south', at: 1.2, width: 2, depth: 1.2 };
    expect(balconyRefusal(layout, 1, c)).toBe('overlap');
    const start: LayoutState = { layout, activeFloorIndex: 1 };
    expect(layoutReducer(start, { type: 'addBalcony', balcony: c })).toBe(start);
    expect(balconyRefusal(layout, 1, { ...c, at: 2.5 })).toBeNull();
  });

  it('gets fresh ids when its storey is duplicated', () => {
    const layout = twoStoreys([south]);
    const copy = layoutReducer({ layout, activeFloorIndex: 1 }, { type: 'duplicateFloor', sourceIndex: 1, newId: 'up2', idSuffix: 'x' });
    expect(copy.layout.floors[2]?.balconies).toEqual([{ ...south, id: 'balcony-x-0' }]);
    expect(copy.layout.floors[1]?.balconies).toEqual([south]);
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
