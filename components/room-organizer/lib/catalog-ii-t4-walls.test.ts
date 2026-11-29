import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { layoutReducer, type LayoutState } from '../hooks/layout-reducer';
import { createFurnitureModel } from '../three/furniture-builders';
import { openingSetback, revealBoxes, WALL_FACE_PARTS } from '../three/reveals';
import { computeWallOpenings } from '../three/wall-openings';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { FURNITURE_CATALOG } from './constants';
import { doorSwingBlockedBy, doorSweeps, swingBlockerIds, swingClearanceNote } from './door-clearance';
import { openingStyleEntry, opensToASide } from './opening-style';
import { BARN_SHELL_TRIM, doorTrackRefusal, doorTrackRefusalIn, droppedShutters, openingOutsideSide, openingWallContext, shutterSides } from './opening-walls';
import { openingPlanMarks, type PlacedItem } from './plan-export/plan-geometry';
import { buildWalkColliders } from './walk-collision';
import type { CatalogItem, DoorStyle, FurnitureItem, InteriorWall, WindowStyle } from './types';

/** Catalogue II, track 4, review fixes (#1034): what the wall an opening is in decides. */

const HOUSE = { width: 8, height: 8 };
/** A partition across the middle, z = 0. */
const PARTITION: InteriorWall = { id: 'mid', x1: -4, z1: 0, x2: 4, z2: 0 };

const door = (style: DoorStyle, patch: Partial<FurnitureItem> = {}): PlacedItem =>
  makeItem({ ...openingStyleEntry('door', style)!, id: `door-${style}`, position: { x: 0, z: -4 }, rotation: 0, ...patch }) as PlacedItem;
const windowOf = (style: WindowStyle, patch: Partial<FurnitureItem> = {}): PlacedItem =>
  makeItem({ ...openingStyleEntry('window', style)!, id: `window-${style}`, position: { x: 0, z: -4 }, rotation: 0, ...patch }) as PlacedItem;

const worldBox = (object: THREE.Object3D): THREE.Box3 => {
  object.updateWorldMatrix(true, true);
  return new THREE.Box3().setFromObject(object);
};

/** A built opening placed in the world as the furniture effect places it. */
function placed(item: PlacedItem, setback: number): THREE.Group {
  const group = createFurnitureModel(THREE, item, false, 3, setback, openingOutsideSide(item, HOUSE));
  group.position.set(item.position.x, 0, item.position.z);
  group.rotation.y = item.rotation ?? 0;
  group.scale.x = item.mirrored ? -1 : 1;
  return group;
}

const faceParts = (group: THREE.Object3D, part: string): THREE.Object3D[] => group.children.filter((child) => WALL_FACE_PARTS.get(child) === part);

describe('shutters go on the outside of an outer wall, whichever way the window faces', () => {
  it.each([
    ['facing in', 0],
    ['facing out', Math.PI],
  ])('%s: in 3D and on the plan, on the wall plane, set back or not', (_label, rotation) => {
    const item = windowOf('shuttered', { rotation });
    expect(openingOutsideSide(item, HOUSE)).toBe(rotation === 0 ? -1 : 1);
    for (const setback of [0.12, -0.12, 0]) {
      const group = placed(item, setback);
      const [shutters] = faceParts(group, 'shutters');
      expect(shutters!.visible).toBe(true);
      const box = worldBox(shutters!);
      // Outdoors is z < −4, and they stand on the plane, not 10 cm off it.
      expect(box.max.z).toBeLessThan(-4);
      expect(box.min.z).toBeGreaterThan(-4 - 0.05);
    }
    for (const line of openingPlanMarks(item, 0.12, HOUSE).solid) expect(Math.max(line.from.z, line.to.z)).toBeLessThan(-4);
  });

  it('has none in a partition', () => {
    const item = windowOf('shuttered', { position: { x: 0, z: 0 } });
    expect(openingOutsideSide(item, HOUSE)).toBe(0);
    expect(faceParts(placed(item, 0), 'shutters')[0]!.visible).toBe(false);
    expect(openingPlanMarks(item, 0.12, HOUSE)).toEqual({ solid: [], overhead: [] });
  });

  it('keeps the shutters and barn parts out of userData, so the GLB carries no extras for them', () => {
    for (const item of [windowOf('shuttered'), door('barn')]) {
      placed(item, 0.12).traverse((node) => expect(Object.keys(node.userData)).not.toContain('wallFace'));
    }
  });
});

describe('a barn door hangs on the inside face of an outer wall', () => {
  it('stands in no reveal and has no lining round it', () => {
    const item = door('barn');
    const context = { width: 8, depth: 8 };
    expect(openingSetback(item, { kind: 'exterior', wall: 'north' }, context)).toBe(0);
    const openings = computeWallOpenings([item], 8, 8);
    const north = openings.get('north')!;
    expect(north[0]!.unlined).toBe(true);
    expect(revealBoxes(north, 8, 3)).toEqual([]);
    // Other doors keep theirs.
    expect(computeWallOpenings([door('glazed')], 8, 8).get('north')![0]!.unlined).toBeUndefined();
  });

  it.each([
    ['facing in', 0],
    ['facing out', Math.PI],
  ])('%s: rail and leaf run indoors close along the wall plane, past a thin trim', (_label, rotation) => {
    const item = door('barn', { rotation });
    const group = placed(item, 0);
    const [hung] = faceParts(group, 'barn');
    const box = worldBox(hung!);
    expect(box.min.z).toBeGreaterThan(-4);
    expect(box.min.z).toBeLessThan(-4 + BARN_SHELL_TRIM);
    expect(box.max.z).toBeLessThan(-4 + 0.12);
    const [trim] = faceParts(group, 'barn-trim');
    const trimBox = worldBox(trim!);
    expect(trimBox.max.z - trimBox.min.z).toBeCloseTo(BARN_SHELL_TRIM, 3);
    // The plan's leaf is indoors too.
    expect(openingPlanMarks(item, 0.12, HOUSE).solid[0]!.from.z).toBeGreaterThan(-4);
  });

  it.each([0, Math.PI / 2, Math.PI])('runs its rail where the plan draws it (rotation %s, mirrored or not)', (rotation) => {
    for (const mirrored of [false, true]) {
      const item = door('barn', { position: { x: 0.5, z: 1 }, rotation, ...(mirrored ? { mirrored: true } : {}) });
      const group = placed(item, 0);
      const rail = faceParts(group, 'barn')[0]!.children.find((child) => (child as THREE.Mesh).geometry instanceof THREE.BoxGeometry)!;
      const box = worldBox(rail);
      const { from, to } = openingPlanMarks(item, 0.12).overhead[0]!;
      // Along the wall: the same run; across it, both on the leaf's side.
      const along = Math.abs(Math.cos(rotation)) > 0.5 ? 'x' : 'z';
      const lo = Math.min(from[along], to[along]);
      const hi = Math.max(from[along], to[along]);
      expect(box.min[along], `${rotation} ${mirrored}`).toBeCloseTo(lo, 2);
      expect(box.max[along], `${rotation} ${mirrored}`).toBeCloseTo(hi, 2);
    }
  });

  it('hangs on a partition\'s +z face', () => {
    const item = door('barn', { position: { x: 0, z: 0 } });
    const box = worldBox(faceParts(placed(item, 0), 'barn')[0]!);
    expect(box.min.z).toBeGreaterThanOrEqual(0.08 - 1e-6);
  });
});

describe('a barn or pocket door needs room along its wall', () => {
  const window = windowOf('standard', { id: 'w', name: 'Window', position: { x: 1.8, z: -4 } });

  it('lets a barn door stand with its rail clear', () => {
    expect(doorTrackRefusal(door('barn'), [door('barn')], HOUSE)).toBeNull();
  });

  it('refuses a rail past the end of the wall, either way it runs', () => {
    expect(doorTrackRefusal(door('barn', { position: { x: 2.8, z: -4 } }), [], HOUSE)).toMatch(/past the end of the wall/);
    expect(doorTrackRefusal(door('barn', { position: { x: -2.8, z: -4 }, mirrored: true }), [], HOUSE)).toMatch(/past the end/);
    expect(doorTrackRefusal(door('barn', { position: { x: -2.8, z: -4 } }), [], HOUSE)).toBeNull();
  });

  it('refuses a rail across a window in the same wall, but not one in another wall', () => {
    expect(doorTrackRefusal(door('barn'), [window], HOUSE)).toBe('The barn door’s rail would run across the Window.');
    expect(doorTrackRefusal(door('barn'), [{ ...window, position: { x: 1.8, z: 4 } }], HOUSE)).toBeNull();
  });

  it('refuses a rail into a wall that meets it on the leaf\'s side only', () => {
    const into: InteriorWall = { id: 'cross', x1: 1.2, z1: -4, x2: 1.2, z2: -1 };
    expect(doorTrackRefusal(door('barn'), [], HOUSE, [into])).toBe('The barn door’s rail would run into a wall.');
    // On a partition, a wall meeting it from the far side leaves the rail clear.
    const barn = door('barn', { position: { x: -1, z: 0 } });
    expect(doorTrackRefusal(barn, [], HOUSE, [PARTITION, { id: 'back', x1: 0.3, z1: 0, x2: 0.3, z2: -3 }])).toBeNull();
    expect(doorTrackRefusal(barn, [], HOUSE, [PARTITION, { id: 'front', x1: 0.3, z1: 0, x2: 0.3, z2: 3 }])).toMatch(/into a wall/);
  });

  it('refuses a pocket door in an outer wall, and a pocket past a partition\'s end or into a wall', () => {
    expect(doorTrackRefusal(door('pocket'), [], HOUSE)).toMatch(/inside wall/);
    expect(doorTrackRefusal(door('pocket', { position: { x: 0, z: 0 } }), [], HOUSE, [PARTITION])).toBeNull();
    expect(doorTrackRefusal(door('pocket', { position: { x: -3.3, z: 0 } }), [], HOUSE, [PARTITION])).toMatch(/past the end/);
    expect(doorTrackRefusal(door('pocket', { position: { x: 0, z: 0 } }), [], HOUSE, [PARTITION, { id: 'b', x1: -0.8, z1: 0, x2: -0.8, z2: -3 }])).toMatch(/into a wall/);
  });

  it('refuses in the reducer: moving, mirroring, restyling and copying', () => {
    const barn = door('barn', { id: 'barn', locked: false });
    const base: LayoutState = { layout: makeLayout({ ...HOUSE, floors: [makeFloor({ items: [barn, window] })] }), activeFloorIndex: 0 };
    // Its rail would cross the window: refused, the same state back.
    expect(layoutReducer(base, { type: 'moveItem', id: 'barn', x: 0, z: -4 })).toBe(base);
    const clear: LayoutState = { layout: makeLayout({ ...HOUSE, floors: [makeFloor({ items: [{ ...barn, position: { x: -1.5, z: -4 } }, window] })] }), activeFloorIndex: 0 };
    expect(layoutReducer(clear, { type: 'moveItem', id: 'barn', x: -2.4, z: -4 })).not.toBe(clear);
    expect(layoutReducer(clear, { type: 'moveItem', id: 'barn', x: -0.2, z: -4 })).toBe(clear);
    // Mirrored, its rail would run past the corner.
    const corner: LayoutState = { layout: makeLayout({ ...HOUSE, floors: [makeFloor({ items: [{ ...barn, position: { x: -2.8, z: -4 } }] })] }), activeFloorIndex: 0 };
    expect(layoutReducer(corner, { type: 'toggleMirror', id: 'barn' })).toBe(corner);
    // A plain door by the window can't become a barn door there.
    const plain = { ...door('single', { id: 'plain', locked: false }) };
    const restyle: LayoutState = { layout: makeLayout({ ...HOUSE, floors: [makeFloor({ items: [plain, window] })] }), activeFloorIndex: 0 };
    expect(layoutReducer(restyle, { type: 'setOpeningStyle', id: 'plain', style: 'barn' })).toBe(restyle);
    expect(layoutReducer(restyle, { type: 'setOpeningStyle', id: 'plain', style: 'pocket' })).toBe(restyle);
    expect(layoutReducer(restyle, { type: 'setOpeningStyle', id: 'plain', style: 'garage' })).not.toBe(restyle);
  });
});

describe('a barn door\'s slide, a bi-fold\'s fold and a garage door\'s lift are checked for clearance', () => {
  const chair = (x: number, z: number, patch: Partial<FurnitureItem> = {}) =>
    makeItem({ id: 'chair', type: 'chair', name: 'Chair', width: 0.45, depth: 0.45, height: 0.9, position: { x, z }, ...patch });

  it('warns about furniture and hung decor where a barn door slides, on the inside of an outer wall', () => {
    const barn = door('barn');
    expect(doorSwingBlockedBy(barn, [chair(1.3, -3.7)], HOUSE).map((i) => i.id)).toEqual(['chair']);
    expect(doorSwingBlockedBy(barn, [chair(1.3, -2.5)], HOUSE)).toEqual([]);
    const painting = makeItem({ ...FURNITURE_CATALOG.find((entry: CatalogItem) => entry.type === 'painting')!, id: 'art', position: { x: 1.3, z: -3.97 } });
    expect(doorSwingBlockedBy(barn, [painting], HOUSE).map((i) => i.id)).toEqual(['art']);
    expect(swingClearanceNote(barn, [painting], HOUSE)).toBe('The Painting stands where it slides open.');
    expect(swingClearanceNote(painting, [barn, painting], HOUSE)).toBe('It hangs where the Barn Door slides open.');
  });

  it('warns about what stands where a bi-fold folds, on the side it opens to', () => {
    const bifold = door('bifold', { position: { x: 0, z: 0 } });
    expect(doorSwingBlockedBy(bifold, [chair(0, 0.4)]).map((i) => i.id)).toEqual(['chair']);
    expect(doorSwingBlockedBy(bifold, [chair(0, -0.4)])).toEqual([]);
    expect(doorSwingBlockedBy({ ...bifold, swingOut: true }, [chair(0, -0.4)]).map((i) => i.id)).toEqual(['chair']);
    expect(swingClearanceNote(bifold, [chair(0, 0.4)])).toBe('The Chair stands where it folds open.');
  });

  it('warns about what stands taller than a garage door\'s edge as it lifts in', () => {
    const garage = door('garage', { position: { x: 0, z: -4 } });
    expect(doorSwingBlockedBy(garage, [chair(0, -3.2)]).map((i) => i.id)).toEqual(['chair']);
    // Far in, only something tall is under the panel's path.
    expect(doorSwingBlockedBy(garage, [chair(0, -2.1, { height: 0.5 })])).toEqual([]);
    expect(doorSwingBlockedBy(garage, [chair(0, -2.1, { height: 2.1 })]).map((i) => i.id)).toEqual(['chair']);
    expect(swingClearanceNote(garage, [chair(0, -3.2)])).toBe('The Chair stands where it lifts open.');
  });

  it('keeps the swing doors to their swing, and sweeps nothing for them', () => {
    for (const style of ['single', 'double', 'sliding', 'arch', 'french', 'glazed', 'pocket', 'sidelights'] as const) expect(doorSweeps(door(style)), style).toEqual([]);
  });

  it('lets a bi-fold open to either side, as its "Opens" row picks', () => {
    expect(opensToASide(door('bifold'))).toBe(true);
    expect(opensToASide(door('barn'))).toBe(false);
    expect(opensToASide(door('single'))).toBe(true);
  });
});

describe('catalogue placement of the hearth (#1034)', () => {
  it('puts the fireplace and stove in Furnish, and keeps the column with the structure', () => {
    const category = (type: string) => FURNITURE_CATALOG.find((entry: CatalogItem) => entry.type === type)?.category;
    expect(category('fireplace')).toBe('decor');
    expect(category('wood-stove')).toBe('decor');
    expect(category('column')).toBe('structure');
  });

  it('stops a column\'s walk collider at its storey\'s ceiling', () => {
    const column = makeItem({ ...FURNITURE_CATALOG.find((entry: CatalogItem) => entry.type === 'column')!, id: 'c', position: { x: 0, z: 0 } });
    const [collider] = buildWalkColliders([column], [], { storeyHeight: 2.4, baseY: 0 });
    expect(collider!.top).toBeLessThanOrEqual(2.4);
    const [tall] = buildWalkColliders([column], [], { storeyHeight: 3, baseY: 0 });
    expect(tall!.top).toBeCloseTo(2.8);
  });
});

describe('fix round 2: the porch, other openings in a track, copies, room scores (#1034)', () => {
  const porchLayout = (items: FurnitureItem[], interiorWalls: InteriorWall[] = []) =>
    makeLayout({ ...HOUSE, entrance: { width: 1.4, depth: 1.2 }, floors: [makeFloor({ items, interiorWalls })] });

  it('knows the storey\'s porch gap in the front wall', () => {
    expect(openingWallContext(porchLayout([]), 0).porch).toEqual({ x0: -0.7, x1: 0.7 });
    expect(openingWallContext(makeLayout({ ...HOUSE }), 0).porch).toBeUndefined();
  });

  it('refuses a barn door whose rail would run across the porch', () => {
    const barn = door('barn', { id: 'barn', position: { x: -1.25, z: -4 } });
    const layout = porchLayout([barn]);
    expect(doorTrackRefusal(barn, [barn], openingWallContext(layout, 0))).toBe('The barn door’s rail would run across the porch.');
    expect(doorTrackRefusalIn(barn, layout)).toMatch(/across the porch/);
    // Without the porch, the same door is fine; mirrored, its rail runs away from it.
    expect(doorTrackRefusal(barn, [barn], HOUSE)).toBeNull();
    expect(doorTrackRefusal({ ...barn, mirrored: true }, [barn], openingWallContext(layout, 0))).toBeNull();
    // The reducer refuses moving one there.
    const state: LayoutState = { layout: porchLayout([{ ...barn, position: { x: -2.6, z: -4 }, locked: false }]), activeFloorIndex: 0 };
    expect(layoutReducer(state, { type: 'moveItem', id: 'barn', x: -1.25, z: -4 })).toBe(state);
  });

  it('leaves off a shutter that would lie across the porch, in 3D and on the plan', () => {
    const shuttered = windowOf('shuttered', { position: { x: -1.5, z: -4 } });
    const context = openingWallContext(porchLayout([shuttered]), 0);
    // Facing in (rotation 0), local +X is world +X: towards the porch.
    expect(shutterSides(shuttered, context)).toEqual([true, false]);
    expect(droppedShutters(shuttered, context)).toEqual([true, false]);
    expect(droppedShutters(shuttered, HOUSE)).toBeUndefined();
    const group = createFurnitureModel(THREE, shuttered, false, 3, 0, -1, droppedShutters(shuttered, context));
    const shutters = faceParts(group, 'shutters')[0]!.children;
    expect(shutters.map((s) => s.visible)).toEqual([true, false]);
    const lines = openingPlanMarks(shuttered, 0.12, context).solid;
    expect(lines).toHaveLength(1);
    expect(Math.max(lines[0]!.from.x, lines[0]!.to.x)).toBeLessThan(-1.5);
  });

  it('refuses a door or window standing in another door\'s rail or pocket, on the same wall', () => {
    const barn = door('barn', { id: 'barn', position: { x: -1.5, z: -4 } });
    const inRail = windowOf('standard', { id: 'w', name: 'Window', position: { x: -0.1, z: -4 } });
    expect(doorTrackRefusal(inRail, [barn], HOUSE)).toBe('The Window would stand in the barn door’s rail.');
    expect(doorTrackRefusal({ ...inRail, position: { x: 1.4, z: -4 } }, [barn], HOUSE)).toBeNull();
    const pocket = door('pocket', { id: 'pocket', position: { x: 0, z: 0 } });
    expect(doorTrackRefusal(door('single', { id: 'd', name: 'Door', position: { x: -1.0, z: 0 } }), [pocket], HOUSE, [PARTITION])).toBe('The Door would stand in the pocket door’s pocket.');
    // The reducer refuses a window moved in.
    const state: LayoutState = { layout: makeLayout({ ...HOUSE, floors: [makeFloor({ items: [barn, { ...inRail, position: { x: 2.5, z: -4 }, locked: false }] })] }), activeFloorIndex: 0 };
    expect(layoutReducer(state, { type: 'moveItem', id: 'w', x: -0.1, z: -4 })).toBe(state);
    expect(layoutReducer(state, { type: 'moveItem', id: 'w', x: 1.6, z: -4 })).not.toBe(state);
  });

  it('gives a barn door\'s copy the same reason when there is no room for it', () => {
    const barn = door('barn', { id: 'barn', position: { x: 0, z: -4 } });
    const layout = makeLayout({ ...HOUSE, floors: [makeFloor({ items: [barn] })] });
    // The copy lands half a metre along, its rail across its source.
    expect(doorTrackRefusalIn({ ...barn, id: 'barn-copy', position: { x: 0.5, z: -4 } }, layout, layout.floors[0])).toMatch(/would run across the Barn Door|would stand in the barn door’s rail/);
    const state: LayoutState = { layout, activeFloorIndex: 0 };
    expect(layoutReducer(state, { type: 'duplicateItem', sourceId: 'barn', newId: 'barn-copy' })).toBe(state);
  });

  it('refuses an ordinary door\'s copy that would land in a barn door\'s rail', () => {
    const barn = door('barn', { id: 'barn', position: { x: -1.5, z: -4 } });
    const near = door('single', { id: 'd', name: 'Door', position: { x: -0.6, z: -4 }, locked: false });
    const far = door('single', { id: 'f', name: 'Door', position: { x: 3, z: -4 }, locked: false });
    const layout = makeLayout({ ...HOUSE, floors: [makeFloor({ items: [barn, near, far] })] });
    const state: LayoutState = { layout, activeFloorIndex: 0 };
    const copied = layoutReducer(state, { type: 'duplicateItem', sourceId: 'd', newId: 'd-copy' });
    const copy = copied.layout.floors[0]!.items.find((item) => item.id === 'd-copy');
    // Wherever the copy would land, it never stands in the rail.
    if (copy) expect(doorTrackRefusal(copy, copied.layout.floors[0]!.items.filter((item) => item.id !== 'd-copy'), HOUSE)).toBeNull();
    expect(layoutReducer(state, { type: 'duplicateItem', sourceId: 'f', newId: 'f-copy' })).not.toBe(state);
  });

  it('scores the room space check with the barn door sliding along an outer wall\'s inside', () => {
    const barn = door('barn', { id: 'barn', position: { x: -2, z: -4 }, rotation: Math.PI });
    // Turned to face out, the leaf still slides indoors: the chair there is in its way.
    const chair = makeItem({ id: 'chair', type: 'chair', name: 'Chair', width: 0.45, depth: 0.45, height: 0.9, position: { x: -2.8, z: -3.76 } });
    expect([...swingBlockerIds([barn, chair], HOUSE)]).toEqual(['chair']);
    expect([...swingBlockerIds([barn, chair])]).toEqual([]);
  });
});

describe('fix round 3: a mirrored shuttered window by the porch leaves off the same shutter in 3D as on the plan (#1034)', () => {
  const layout = makeLayout({ ...HOUSE, entrance: { width: 1.4, depth: 1.2 }, floors: [makeFloor({ items: [] })] });
  const context = openingWallContext(layout, 0);

  it.each([
    [0, false],
    [0, true],
    [Math.PI, false],
    [Math.PI, true],
  ])('rotation %s, mirrored %s', (rotation, mirrored) => {
    for (const x of [-1.5, 1.5]) {
      const item = windowOf('shuttered', { position: { x, z: -4 }, rotation, ...(mirrored ? { mirrored: true } : {}) });
      const group = createFurnitureModel(THREE, item, false, 3, 0, openingOutsideSide(item, HOUSE), droppedShutters(item, context));
      group.position.set(x, 0, -4);
      group.rotation.y = rotation;
      group.scale.x = mirrored ? -1 : 1;
      const kept = faceParts(group, 'shutters')[0]!.children.filter((shutter) => shutter.visible);
      expect(kept).toHaveLength(1);
      const keptX = worldBox(kept[0]!).getCenter(new THREE.Vector3()).x;
      const [line] = openingPlanMarks(item, 0.12, context).solid;
      const planX = (line!.from.x + line!.to.x) / 2;
      // The same side of the window, away from the porch.
      expect(Math.sign(keptX - x)).toBe(Math.sign(planX - x));
      expect(Math.sign(keptX - x)).toBe(Math.sign(x));
    }
  });
});
