import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { drawOpeningSymbol } from '../canvas-2d/opening-symbol';
import { iconForItem } from '../plotcraft/icon';
import { createDoorSwinger } from '../three/door-leaves';
import { FURNITURE_REVISION_KEY } from '../three/drag-handlers';
import { createFurnitureModel } from '../three/furniture-builders';
import { REVEAL_FILL_KEY, setBackOpening, WALL_FACE_KEY } from '../three/reveals';
import { ROOM_OBJECT_TAGS } from '../three/room-builder';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { FURNITURE_CATALOG } from './constants';
import { contactBlob } from './contact-shadow';
import { doorSwingBlockedBy } from './door-clearance';
import { DOOR_LEAF_NAME, DOOR_LEAF_PARTS } from './door-swing';
import { isNightLit } from './night-lights';
import { INTERIOR_WALL_THICKNESS } from './opening-snap';
import {
  DOOR_FRAME,
  DOOR_STYLES,
  WINDOW_STYLES,
  doorLeafSpans,
  doorWalkNarrowed,
  doorWalkSpan,
  hasDoorSwing,
  openingStyleEntry,
  openingStyleFits,
  openingStylePatch,
  sidelightLeafWidth,
} from './opening-style';
import { layoutToDxf } from './plan-export/dxf';
import { doorSwings, openingPlanMarks, type PlacedItem } from './plan-export/plan-geometry';
import { layoutToSvg } from './plan-export/svg';
import { parseStoredLayout } from './schema';
import type { CatalogItem, DoorStyle, FurnitureItem, OpeningStyle, WindowStyle } from './types';

/** Catalogue II, track 4 (#1034): doors, windows and the hearth. */
const NEW_DOORS: readonly DoorStyle[] = ['french', 'glazed', 'barn', 'pocket', 'bifold', 'garage', 'sidelights'];
const NEW_WINDOWS: readonly WindowStyle[] = ['round', 'casement', 'arched', 'strip', 'shuttered'];
const NEW_TYPES = ['fireplace', 'wood-stove', 'column', 'room-divider'] as const;

const entries = (): CatalogItem[] =>
  FURNITURE_CATALOG.filter(
    (entry: CatalogItem) =>
      (NEW_TYPES as readonly string[]).includes(entry.type) ||
      (entry.openingStyle !== undefined && ([...NEW_DOORS, ...NEW_WINDOWS] as readonly string[]).includes(entry.openingStyle))
  );

// A door in the north wall at z = −2, facing +z.
const door = (style: DoorStyle, patch: Partial<FurnitureItem> = {}): PlacedItem => {
  const entry = openingStyleEntry('door', style)!;
  return makeItem({ ...entry, id: `door-${style}`, position: { x: 0, z: -2 }, rotation: 0, ...patch }) as PlacedItem;
};
const windowOf = (style: WindowStyle, patch: Partial<FurnitureItem> = {}): PlacedItem => {
  const entry = openingStyleEntry('window', style)!;
  return makeItem({ ...entry, id: `window-${style}`, position: { x: 0, z: -2 }, rotation: 0, ...patch }) as PlacedItem;
};

const build = (item: FurnitureItem, storeyHeight?: number): THREE.Group => {
  const group = createFurnitureModel(THREE, item, false, storeyHeight);
  group.updateMatrixWorld(true);
  return group;
};

const leaves = (group: THREE.Object3D): THREE.Object3D[] => {
  const found: THREE.Object3D[] = [];
  group.traverse((node) => {
    if (node.name === DOOR_LEAF_NAME) found.push(node);
  });
  return found;
};

const meshes = (group: THREE.Object3D): THREE.Mesh[] => {
  const found: THREE.Mesh[] = [];
  group.traverse((node) => {
    if (node instanceof THREE.Mesh) found.push(node);
  });
  return found;
};

describe('Catalogue II doors, windows and hearth: the entries (#1034)', () => {
  it('adds sixteen entries, each with its own name, a real size and a price', () => {
    const added = entries();
    expect(added).toHaveLength(16);
    expect(new Set(added.map((entry) => entry.name)).size).toBe(16);
    for (const entry of added) {
      expect(entry.width, entry.name).toBeGreaterThan(0);
      expect(entry.depth, entry.name).toBeGreaterThan(0);
      expect(entry.height, entry.name).toBeGreaterThan(0);
      expect(entry.price, entry.name).toBeGreaterThan(0);
      expect(entry.price, entry.name).toBeLessThanOrEqual(3000);
    }
  });

  it('ships one door per new door style and one window per new window style', () => {
    for (const style of NEW_DOORS) {
      expect(DOOR_STYLES).toContain(style);
      const entry = openingStyleEntry('door', style);
      expect(entry?.type, style).toBe('door');
      expect(entry?.category).toBe('structure');
    }
    for (const style of NEW_WINDOWS) {
      expect(WINDOW_STYLES).toContain(style);
      expect(openingStyleEntry('window', style)?.type, style).toBe('window');
    }
    expect(openingStyleFits('door', 'round')).toBe(false);
    expect(openingStyleFits('window', 'garage')).toBe(false);
  });

  it('keeps the window sills inside the storey', () => {
    for (const style of NEW_WINDOWS) {
      const entry = openingStyleEntry('window', style)!;
      expect((entry.sillHeight ?? 0.9) + entry.height, style).toBeLessThanOrEqual(2.2);
    }
  });

  it('gives every new style and type a glyph of its own', () => {
    const doorGlyphs = NEW_DOORS.map((style) => iconForItem('door', 'structure', style));
    expect(new Set([...doorGlyphs, iconForItem('door', 'structure'), iconForItem('door', 'structure', 'double')]).size).toBe(NEW_DOORS.length + 2);
    const windowGlyphs = NEW_WINDOWS.map((style) => iconForItem('window', 'structure', style));
    expect(new Set([...windowGlyphs, iconForItem('window', 'structure')]).size).toBe(NEW_WINDOWS.length + 1);
    for (const type of NEW_TYPES) expect(iconForItem(type), type).not.toBe('box');
  });

  it('loads every new style from a save', () => {
    const items = [...NEW_DOORS.map((style) => door(style)), ...NEW_WINDOWS.map((style) => windowOf(style))];
    const loaded = parseStoredLayout(JSON.parse(JSON.stringify(makeLayout({ floors: [makeFloor({ items })] }))));
    expect(loaded?.floors[0]?.items.map((item) => item.openingStyle)).toEqual([...NEW_DOORS, ...NEW_WINDOWS]);
  });

  it('changes a door\'s or window\'s type to a new one with its catalogue name, price and size', () => {
    const plain = makeItem({ ...FURNITURE_CATALOG.find((entry: CatalogItem) => entry.type === 'door')!, id: 'd' });
    expect(openingStylePatch(plain, 'garage')).toEqual({ openingStyle: 'garage', width: 2.4, height: 2.2, price: 1400, name: 'Garage Door' });
    const pane = makeItem({ ...FURNITURE_CATALOG.find((entry: CatalogItem) => entry.type === 'window')!, id: 'w' });
    const strip = openingStylePatch(pane, 'strip');
    expect(strip).toMatchObject({ openingStyle: 'strip', name: 'High Strip Window', sillHeight: 1.7 });
    // And back: the strip's sill goes with it.
    const back = openingStylePatch({ ...pane, ...strip, openingStyle: 'strip', sillHeight: 1.7, name: 'High Strip Window' } as FurnitureItem, 'standard' as OpeningStyle);
    expect(back).toHaveProperty('sillHeight', undefined);
  });
});

describe('how the new doors open (#1034)', () => {
  it('swings only the hinged ones', () => {
    for (const style of ['french', 'glazed', 'sidelights'] as const) expect(hasDoorSwing(door(style)), style).toBe(true);
    for (const style of ['barn', 'pocket', 'bifold', 'garage'] as const) {
      expect(hasDoorSwing(door(style)), style).toBe(false);
      expect(doorSwings(door(style))).toEqual([]);
    }
  });

  it('hangs a French door\'s two leaves, a glazed door\'s one, and a front door\'s one inside its side lights', () => {
    expect(doorLeafSpans(door('french'))).toEqual([
      { hinge: -1, width: 0.75 },
      { hinge: 1, width: 0.75 },
    ]);
    expect(doorLeafSpans(door('glazed'))).toEqual([{ hinge: -1, width: 0.9 }]);
    const leaf = sidelightLeafWidth(1.6);
    const [front] = doorLeafSpans(door('sidelights'));
    expect(front).toEqual({ hinge: -1, width: leaf, inset: (1.6 - leaf) / 2 });
    const [swing] = doorSwings(door('sidelights'));
    expect(swing!.hinge.x).toBeCloseTo(-leaf / 2);
    expect(swing!.strike.x).toBeCloseTo(leaf / 2);
    expect(swing!.leafTip.z).toBeCloseTo(-2 + leaf);
    const [mirrored] = doorSwings(door('sidelights', { mirrored: true }));
    expect(mirrored!.hinge.x).toBeCloseTo(leaf / 2);
  });

  it('warns about what stands in a French door\'s or front door\'s swing, never a barn, pocket, bi-fold or garage door\'s', () => {
    const stool = makeItem({ id: 'stool', name: 'Stool', width: 0.3, depth: 0.3, height: 0.5, position: { x: 0.3, z: -1.7 } });
    for (const style of ['french', 'sidelights'] as const) expect(doorSwingBlockedBy(door(style), [stool]).map((i) => i.id), style).toEqual(['stool']);
    for (const style of ['barn', 'pocket', 'bifold', 'garage'] as const) expect(doorSwingBlockedBy(door(style), [stool]), style).toEqual([]);
  });

  it('leaves the whole opening to walk through, but for a bi-fold\'s stack and a front door\'s side lights', () => {
    for (const style of ['french', 'glazed', 'barn', 'pocket', 'garage'] as const) {
      const item = door(style);
      expect(doorWalkNarrowed(item), style).toBe(false);
      expect(doorWalkSpan(item), style).toEqual([-item.width / 2, item.width / 2]);
    }
    const bifold = door('bifold');
    expect(doorWalkNarrowed(bifold)).toBe(true);
    const inner = bifold.width - 2 * DOOR_FRAME;
    const [from, to] = doorWalkSpan(bifold);
    expect(from).toBeCloseTo(-inner / 2 + 0.12);
    expect(to).toBeCloseTo(inner / 2);
    expect(doorWalkSpan(door('bifold', { mirrored: true })).map((v) => +v.toFixed(3))).toEqual([-to, -from].map((v) => +v.toFixed(3)));
    // Still wide enough to pass.
    expect(to - from).toBeGreaterThan(0.6);
    const leaf = sidelightLeafWidth(1.6);
    expect(doorWalkSpan(door('sidelights'))).toEqual([-leaf / 2, leaf / 2]);
  });
});

describe('the new doors and windows on the plan, the SVG and the DXF (#1034)', () => {
  it('marks each of them, but a French or glazed door draws only its swing and a round, arched or strip window only its frame', () => {
    for (const style of ['barn', 'pocket', 'bifold', 'garage', 'sidelights'] as const) {
      const { solid, overhead } = openingPlanMarks(door(style), 0.2);
      expect(solid.length + overhead.length, style).toBeGreaterThan(0);
    }
    for (const style of ['french', 'glazed'] as const) expect(openingPlanMarks(door(style), 0.2)).toEqual({ solid: [], overhead: [] });
    for (const style of ['casement', 'shuttered'] as const) {
      const { solid, overhead } = openingPlanMarks(windowOf(style), 0.2);
      expect(solid.length + overhead.length, style).toBe(2);
    }
    for (const style of ['round', 'arched', 'strip', 'standard'] as const) expect(openingPlanMarks(windowOf(style), 0.2)).toEqual({ solid: [], overhead: [] });
  });

  it('runs a barn door\'s rail on past the opening to where it slides, the other way when mirrored', () => {
    const { solid, overhead } = openingPlanMarks(door('barn'), 0.2);
    expect(solid[0]!.from.z).toBeGreaterThan(-2 + 0.1);
    expect(Math.max(overhead[0]!.from.x, overhead[0]!.to.x)).toBeCloseTo(1.5);
    const mirrored = openingPlanMarks(door('barn', { mirrored: true }), 0.2).overhead[0]!;
    expect(Math.min(mirrored.from.x, mirrored.to.x)).toBeCloseTo(-1.5);
  });

  it('folds a bi-fold into the room, out of it when it opens out, and back to the wall line', () => {
    const [a, b] = openingPlanMarks(door('bifold'), 0.2).solid;
    expect(a!.to.z).toBeGreaterThan(-2);
    expect(b!.to.z).toBeCloseTo(-2);
    expect(openingPlanMarks(door('bifold', { swingOut: true }), 0.2).solid[0]!.to.z).toBeLessThan(-2);
  });

  it('puts the shutters and casement sashes outside, on the window\'s −Z side', () => {
    for (const style of ['casement', 'shuttered'] as const) {
      const { solid, overhead } = openingPlanMarks(windowOf(style), 0.2);
      for (const line of [...solid, ...overhead]) expect(Math.max(line.from.z, line.to.z), style).toBeLessThanOrEqual(-2 - 0.1 + 1e-9);
    }
  });

  it('draws the same marks on the 2D plan', () => {
    const strokes: Array<{ dash: number[] }> = [];
    let dash: number[] = [];
    const ctx = {
      save: () => {},
      restore: () => {},
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      arc: () => {},
      fill: () => {},
      stroke: () => strokes.push({ dash }),
      setLineDash: (next: number[]) => {
        dash = next;
      },
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
    } as unknown as CanvasRenderingContext2D;
    const view = { scale: 50, offsetX: 60, offsetY: 60 };
    drawOpeningSymbol(ctx, windowOf('casement'), '#d8c7a8', makeLayout(), view);
    expect(strokes.filter((s) => s.dash.length > 0)).toHaveLength(1);
    strokes.length = 0;
    drawOpeningSymbol(ctx, door('garage'), '#d8c7a8', makeLayout(), view);
    expect(strokes.filter((s) => s.dash.length > 0)).toHaveLength(1);
    expect(strokes.filter((s) => s.dash.length === 0).length).toBeGreaterThan(0);
  });

  const svgOf = (item: PlacedItem) => {
    const floor = makeFloor({ items: [{ ...item, position: { x: 0, z: -4 } }] });
    const svg = layoutToSvg(makeLayout({ floors: [floor] }), floor);
    return svg.slice(svg.indexOf('<g class="opening"'), svg.indexOf('</g>', svg.indexOf('<g class="opening"')));
  };

  it('draws them in the SVG', () => {
    expect(svgOf(door('barn')).match(/stroke-dasharray/g)).toHaveLength(1);
    expect(svgOf(door('garage')).match(/stroke-dasharray/g)).toHaveLength(3);
    expect(svgOf(door('sidelights')).match(/<path /g)).toHaveLength(1);
    expect(svgOf(door('french')).match(/<path /g)).toHaveLength(2);
    expect(svgOf(windowOf('shuttered')).match(/<line /g)).toHaveLength(3);
    expect(svgOf(windowOf('casement')).match(/stroke-dasharray/g)).toHaveLength(2);
  });

  const dxfLines = (item: PlacedItem) => {
    const floor = makeFloor({ items: [{ ...item, position: { x: 0, z: -4 } }] });
    const dxf = layoutToDxf(makeLayout({ floors: [floor] }), floor);
    const records = dxf.split('\n0\n');
    const lines = records.filter((r) => r.startsWith('LINE') && r.includes('\n8\nOPENINGS\n'));
    return { all: lines.length, dashed: lines.filter((r) => /\n6\nDASHED\n/.test(r)).length, arcs: records.filter((r) => r.startsWith('ARC') && r.includes('\n8\nOPENINGS\n')).length };
  };

  it('draws them in the DXF', () => {
    // Two jamb ticks, then each mark.
    expect(dxfLines(door('pocket'))).toEqual({ all: 4, dashed: 1, arcs: 0 });
    expect(dxfLines(door('bifold'))).toEqual({ all: 4, dashed: 0, arcs: 0 });
    expect(dxfLines(door('sidelights'))).toEqual({ all: 5, dashed: 0, arcs: 1 });
    expect(dxfLines(windowOf('casement'))).toEqual({ all: 5, dashed: 2, arcs: 0 });
  });
});

describe('the new door and window meshes (#1034)', () => {
  it('gives every door the leaf parts EXPLORE moves', () => {
    const partsOf = (style: DoorStyle) => leaves(build(door(style))).map((leaf) => DOOR_LEAF_PARTS.get(leaf) ?? {});
    expect(partsOf('french')).toEqual([{}, { sign: -1 }]);
    expect(partsOf('glazed')).toEqual([{}]);
    expect(partsOf('sidelights')).toEqual([{}]);
    const [barn] = partsOf('barn');
    expect(barn!.slide).toBeGreaterThan(0.8);
    const [pocket] = partsOf('pocket');
    expect(pocket!.slide).toBeLessThan(-0.6);
    const [first, second] = partsOf('bifold');
    expect(second!.sign).toBeCloseTo(-2 * first!.sign!);
    const [garage] = partsOf('garage');
    expect(garage!.tilt).toBeLessThan(-1.4);
    // A door set to open out opens its leaves that way.
    expect(leaves(build(door('sidelights', { swingOut: true }))).map((leaf) => DOOR_LEAF_PARTS.get(leaf))).toEqual([{ side: -1 }]);
  });

  it('builds glass that casts no shadow, and lit glass on the new windows', () => {
    for (const style of ['french', 'glazed', 'sidelights'] as const) {
      const glass = meshes(build(door(style))).filter((m) => (m.material as THREE.MeshStandardMaterial).transparent);
      expect(glass.length, style).toBeGreaterThan(0);
      for (const pane of glass) expect(pane.castShadow, style).toBe(false);
    }
    for (const style of NEW_WINDOWS) {
      const lit = meshes(build(windowOf(style))).filter((m) => m.userData.litGlass === true);
      expect(lit.length, style).toBe(1);
      expect(lit[0]!.castShadow).toBe(false);
    }
  });

  it('keeps each door and window to its opening, but for the barn door\'s rail and the shutters on the wall beside it', () => {
    for (const item of [...NEW_DOORS.filter((s) => s !== 'barn').map((s) => door(s)), ...NEW_WINDOWS.filter((s) => s !== 'shuttered').map((s) => windowOf(s))]) {
      const box = new THREE.Box3().setFromObject(build(item));
      // The window sill overhangs 4 cm as it always has.
      expect(box.min.x, item.name).toBeGreaterThanOrEqual(-item.width / 2 - 0.045);
      expect(box.max.x, item.name).toBeLessThanOrEqual(item.width / 2 + 0.045);
      expect(box.max.y, item.name).toBeLessThanOrEqual((item.type === 'window' ? (item.sillHeight ?? 0.9) : 0) + item.height + 0.03);
    }
    const barn = door('barn');
    const box = new THREE.Box3().setFromObject(build(barn));
    expect(box.max.x).toBeCloseTo(barn.width * 1.5, 1);
    expect(box.min.z).toBeGreaterThanOrEqual(-barn.depth / 2 - 1e-6);
  });

  it('opens a garage door up under its head, slides a barn door along the rail and folds a bi-fold flat', () => {
    const items = [door('garage', { position: { x: 0, z: 0 } }), door('barn', { position: { x: 6, z: 0 } }), door('bifold', { position: { x: -6, z: 0 } })];
    const scene = new THREE.Scene();
    for (const item of items) {
      const group = createFurnitureModel(THREE, item, false);
      group.userData.type = ROOM_OBJECT_TAGS.Furniture;
      group.userData.floorIndex = 0;
      group.position.set(item.position!.x, 0, item.position!.z);
      scene.add(group);
    }
    scene.userData[FURNITURE_REVISION_KEY] = 1;
    const swinger = createDoorSwinger(scene);
    for (let i = 0; i < 120; i++) {
      swinger.step(
        items.map((item) => ({ x: item.position!.x, z: item.position!.z - 0.5, floorIndex: 0 })),
        1 / 60,
        false
      );
    }
    const [garage, barn, bifold] = scene.children;
    const garagePivot = leaves(garage!)[0]!;
    expect(garagePivot.rotation.x).toBeLessThan(-1.4);
    expect(garagePivot.rotation.y).toBeCloseTo(0);
    scene.updateMatrixWorld(true);
    // Lifted clear of the doorway: nothing of the panel under 1.9 m.
    expect(new THREE.Box3().setFromObject(garagePivot).min.y).toBeGreaterThan(1.9);
    expect(leaves(barn!)[0]!.position.x).toBeGreaterThan(0.8);
    const [first, second] = leaves(bifold!);
    expect(Math.abs(first!.rotation.y)).toBeGreaterThan(1.3);
    expect(second!.rotation.y).toBeCloseTo(-2 * first!.rotation.y);
    expect(swinger.shutAll()).toBe(true);
    expect(garagePivot.rotation.x).toBeCloseTo(0);
  });

  it('sets the shutters back on the facade in an outer wall, and shapes the reveal of a round or arched window', () => {
    const group = build(windowOf('shuttered'));
    const shutters = group.children.filter((child) => typeof child.userData[WALL_FACE_KEY] === 'number');
    expect(shutters).toHaveLength(2);
    const built = shutters[0]!.position.z;
    expect(built).toBeLessThan(-INTERIOR_WALL_THICKNESS / 2);
    setBackOpening(group, 0.12);
    expect(shutters[0]!.position.z).toBeCloseTo(built + INTERIOR_WALL_THICKNESS / 2);
    // Idempotent, and back again.
    setBackOpening(group, 0.12);
    expect(shutters[0]!.position.z).toBeCloseTo(built + INTERIOR_WALL_THICKNESS / 2);
    setBackOpening(group, 0);
    expect(shutters[0]!.position.z).toBeCloseTo(built);
    for (const style of ['round', 'arched'] as const) {
      const shaped = build(windowOf(style));
      const fills = shaped.children.filter((child) => typeof child.userData[REVEAL_FILL_KEY] === 'number');
      expect(fills, style).toHaveLength(1);
      expect(fills[0]!.visible).toBe(false);
      setBackOpening(shaped, 0.12);
      expect(fills[0]!.visible).toBe(true);
    }
  });
});

describe('the hearth and structure pieces (#1034)', () => {
  const item = (type: (typeof NEW_TYPES)[number]): FurnitureItem => makeItem({ ...FURNITURE_CATALOG.find((entry: CatalogItem) => entry.type === type)!, id: type });

  it.each(NEW_TYPES)('%s: builds its own mesh, inside its catalogue box, on the floor', (type) => {
    const piece = item(type);
    const group = build(piece);
    const parts = meshes(group);
    // Not the fallback block.
    expect(parts.length === 1 && parts[0]!.geometry instanceof THREE.BoxGeometry).toBe(false);
    const box = new THREE.Box3().setFromObject(group);
    const EPS = 0.005;
    expect(box.min.x).toBeGreaterThanOrEqual(-piece.width / 2 - EPS);
    expect(box.max.x).toBeLessThanOrEqual(piece.width / 2 + EPS);
    expect(box.min.z).toBeGreaterThanOrEqual(-piece.depth / 2 - EPS);
    expect(box.max.z).toBeLessThanOrEqual(piece.depth / 2 + EPS);
    expect(box.min.y).toBeGreaterThanOrEqual(-EPS);
    expect(box.max.y).toBeLessThanOrEqual(piece.height + EPS);
  });

  it('keeps a column under a low ceiling', () => {
    const box = new THREE.Box3().setFromObject(build(item('column'), 2.4));
    expect(box.max.y).toBeLessThan(2.4);
    expect(box.max.y).toBeGreaterThan(2.39);
  });

  it('lights the fire in the fireplace and the stove: an emissive flame, and a place in the lamp pool', () => {
    for (const type of ['fireplace', 'wood-stove'] as const) {
      expect(isNightLit(type)).toBe(true);
      const glowing = meshes(build(item(type))).filter((m) => (m.material as THREE.MeshStandardMaterial).emissive.getHex() !== 0);
      expect(glowing.length, type).toBeGreaterThan(0);
      for (const flame of glowing) expect(flame.castShadow).toBe(false);
    }
    expect(isNightLit('column')).toBe(false);
    expect(isNightLit('room-divider')).toBe(false);
  });

  it('casts a contact shadow under each', () => {
    for (const type of NEW_TYPES) expect(contactBlob({ ...item(type), position: { x: 0, z: 0 } }), type).not.toBeNull();
  });

  it('merges parts that share a material', () => {
    // A handful of draw calls each, not a mesh per board.
    for (const type of NEW_TYPES) expect(meshes(build(item(type))).length, type).toBeLessThanOrEqual(5);
  });
});
