import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { DEFAULT_FLOOR_PLAN_OPACITY, MAX_ITEM_DIMENSION, ROOF_STYLE_DEFAULT_COLORS } from '../lib/constants';
import { clampDormer, type DormerPatch } from '../lib/dormers';
import { parseStoredLayout } from '../lib/schema';
import { ENTRANCE_DOOR_ID, ENTRANCE_WALL_ID, windowSillHeight } from '../lib/street';
import { layoutReducer, type LayoutAction, type LayoutState } from './layout-reducer';
import type { FloorLayout, FurnitureItem, RoomLayout, RoomZone } from '../lib/types';

function stateWith(items: FurnitureItem[], floor: Partial<FloorLayout> = {}, layout: Partial<RoomLayout> = {}): LayoutState {
  return { layout: makeLayout({ floors: [makeFloor({ items, ...floor })], ...layout }), activeFloorIndex: 0 };
}

function item(state: LayoutState, id: string, floor = state.activeFloorIndex): FurnitureItem {
  const found = state.layout.floors[floor]!.items.find((entry) => entry.id === id);
  if (!found) throw new Error(`no item ${id}`);
  return found;
}

function reduce(state: LayoutState, ...actions: LayoutAction[]): LayoutState {
  return actions.reduce(layoutReducer, state);
}

/** What the next mount would read back from the autosave. */
function reloads(state: LayoutState): boolean {
  return parseStoredLayout(JSON.parse(JSON.stringify(state.layout))) !== null;
}

const zone = (overrides: Partial<RoomZone> = {}): RoomZone => ({
  id: 'z1',
  name: 'Living',
  color: '#ff0000',
  x: -4,
  z: -4,
  w: 8,
  d: 8,
  ...overrides,
});

describe('layoutReducer — no-op edits keep state identity (#416)', () => {
  const base = (): LayoutState => {
    const state = stateWith(
      [
        makeItem({ id: 'sofa', type: 'sofa', sofaShape: 'standard', signalRange: 5, color: '#111111', locked: true }),
        makeItem({ id: 'chair', position: { x: 1, z: 1 } }),
      ],
      {
        name: 'F0',
        floorColor: '#c9a57d',
        floorPattern: 'wood',
        wallPattern: 'brick',
        wallColors: { north: '#222222' },
        interiorWalls: [{ id: 'w1', x1: 0, z1: -2, x2: 0, z2: 2, color: '#333333' }],
      },
      { floorPlanOpacity: 0.5, floorPlanFitMode: 'stretch', roof: { style: 'gable', color: '#5d3a23' } }
    );
    return { ...state, layout: { ...state.layout, floors: [...state.layout.floors, makeFloor({ id: 'f1', name: 'F1' })] } };
  };

  const noOps: [string, LayoutAction][] = [
    ['setName with the same name', { type: 'setName', name: 'My Home' }],
    ['setFloorColor with the active colour', { type: 'setFloorColor', color: '#c9a57d' }],
    ['setFloorPattern with the active pattern', { type: 'setFloorPattern', pattern: 'wood' }],
    ['setWallPattern with the active pattern', { type: 'setWallPattern', pattern: 'brick' }],
    ['setWallColor with the same colour', { type: 'setWallColor', wall: 'north', color: '#222222' }],
    ['setWallColor resetting an unset wall', { type: 'setWallColor', wall: 'south', color: null }],
    ['setInteriorWallColor with an unknown id', { type: 'setInteriorWallColor', id: 'nope', color: '#000000' }],
    ['setInteriorWallColor with the same colour', { type: 'setInteriorWallColor', id: 'w1', color: '#333333' }],
    ['setFloorPlan clearing no image', { type: 'setFloorPlan', image: null }],
    ['setFloorPlanOpacity with the same value', { type: 'setFloorPlanOpacity', opacity: 0.5 }],
    ['setFloorPlanFitMode with the same mode', { type: 'setFloorPlanFitMode', mode: 'stretch' }],
    ['setRoofStyle with the same style', { type: 'setRoofStyle', style: 'gable' }],
    ['setRoofColor with the same colour', { type: 'setRoofColor', color: '#5d3a23' }],
    ['setRoofPitch with the default pitch', { type: 'setRoofPitch', pitch: 1 }],
    ['setRoofRidge with the ridge it has', { type: 'setRoofRidge', ridge: null }],
    ['removeItem with an unknown id', { type: 'removeItem', id: 'nope' }],
    ['updateItem with unchanged fields', { type: 'updateItem', id: 'chair', patch: { position: { x: 1, z: 1 }, color: '#ffffff' } }],
    ['updateItem with an unknown id', { type: 'updateItem', id: 'nope', patch: { color: '#000000' } }],
    ['setSofaShape with the same shape', { type: 'setSofaShape', id: 'sofa', shape: 'standard' }],
    ['setSignalRange with the same range', { type: 'setSignalRange', id: 'sofa', range: 5 }],
    ['setColor with the same colour', { type: 'setColor', id: 'sofa', color: '#111111' }],
    ['setLocked on a locked item', { type: 'setLocked', id: 'sofa', locked: true }],
    ['moveItem to where the item already is', { type: 'moveItem', id: 'chair', x: 1, z: 1 }],
    ['bulkSetPositions to where the items already are', { type: 'bulkSetPositions', positions: new Map([['chair', { x: 1, z: 1 }]]) }],
    ['rotateSelection of locked items only', { type: 'rotateSelection', ids: new Set(['sofa']), radians: Math.PI / 2 }],
    ['removeInteriorWall with an unknown id', { type: 'removeInteriorWall', id: 'nope' }],
    ['renameFloor with the same name', { type: 'renameFloor', index: 0, name: 'F0' }],
    ['renameFloor with an out-of-range index', { type: 'renameFloor', index: 7, name: 'X' }],
    ['removeFloor with an out-of-range index', { type: 'removeFloor', index: 7 }],
    ['setActiveFloorIndex with the active index', { type: 'setActiveFloorIndex', index: 0 }],
  ];

  it.each(noOps)('%s', (_label, action) => {
    const state = base();
    expect(layoutReducer(state, action)).toBe(state);
  });

  it('setLockAll, clearItems and clearInteriorWalls are no-ops when there is nothing to change', () => {
    const locked = stateWith([makeItem({ id: 'a', locked: true })]);
    expect(layoutReducer(locked, { type: 'setLockAll', locked: true })).toBe(locked);
    const empty = stateWith([]);
    expect(layoutReducer(empty, { type: 'clearItems' })).toBe(empty);
    expect(layoutReducer(empty, { type: 'clearInteriorWalls' })).toBe(empty);
  });

  const unsetNoOps: [string, LayoutAction][] = [
    ['setFloorPattern with the Solid default', { type: 'setFloorPattern', pattern: 'solid' }],
    ['setWallPattern with the Solid default', { type: 'setWallPattern', pattern: 'solid' }],
  ];

  it.each(unsetNoOps)('%s on a floor with no stored pattern (#1324)', (_label, action) => {
    const state = stateWith([]);
    expect(layoutReducer(state, action)).toBe(state);
  });

  it('choosing another pattern and returning to Solid still creates undo steps (#1324)', () => {
    const state = stateWith([]);
    const tiled = layoutReducer(state, { type: 'setFloorPattern', pattern: 'tile' });
    expect(tiled).not.toBe(state);
    expect(tiled.layout.floors[0]!.floorPattern).toBe('tile');
    const solidFloor = layoutReducer(tiled, { type: 'setFloorPattern', pattern: 'solid' });
    expect(solidFloor).not.toBe(tiled);
    expect(solidFloor.layout.floors[0]!.floorPattern).toBe('solid');

    const brick = layoutReducer(state, { type: 'setWallPattern', pattern: 'brick' });
    expect(brick).not.toBe(state);
    expect(brick.layout.floors[0]!.wallPattern).toBe('brick');
    const solidWall = layoutReducer(brick, { type: 'setWallPattern', pattern: 'solid' });
    expect(solidWall).not.toBe(brick);
    expect(solidWall.layout.floors[0]!.wallPattern).toBe('solid');
  });

  // The paint panel rings this swatch on a house that never painted its walls.
  const UNPAINTED = '#e8dcc4';

  it('setWallColor with the colour an unpainted wall already shows', () => {
    const state = stateWith([], { wallColors: { east: '#222222' } });
    for (const wall of ['north', 'south', 'west'] as const) {
      expect(layoutReducer(state, { type: 'setWallColor', wall, color: UNPAINTED })).toBe(state);
    }
    const bare = stateWith([]);
    expect(layoutReducer(bare, { type: 'setWallColor', wall: 'north', color: UNPAINTED })).toBe(bare);
    expect(bare.layout.floors[0]!.wallColors).toBeUndefined();
  });

  it('painting a wall and returning to the unpainted colour still creates undo steps', () => {
    const state = stateWith([]);
    const red = layoutReducer(state, { type: 'setWallColor', wall: 'north', color: '#c93b3b' });
    expect(red).not.toBe(state);
    const back = layoutReducer(red, { type: 'setWallColor', wall: 'north', color: UNPAINTED });
    expect(back).not.toBe(red);
    expect(back.layout.floors[0]!.wallColors).toEqual({ north: UNPAINTED });
    // A stored colour that happens to be the unpainted one stays stored, and resets as before.
    expect(layoutReducer(back, { type: 'setWallColor', wall: 'north', color: UNPAINTED })).toBe(back);
    const reset = layoutReducer(back, { type: 'setWallColor', wall: 'north', color: null });
    expect(reset.layout.floors[0]!.wallColors).toEqual({});
  });

  it('setSofaShape with Standard on a sofa that stores no shape', () => {
    // A template's or an old save's sofa: the popover shows Standard as the active choice.
    const state = stateWith([makeItem({ id: 'sofa', type: 'sofa' })]);
    expect(layoutReducer(state, { type: 'setSofaShape', id: 'sofa', shape: 'standard' })).toBe(state);
    const corner = layoutReducer(state, { type: 'setSofaShape', id: 'sofa', shape: 'L-shape' });
    expect(item(corner, 'sofa').sofaShape).toBe('L-shape');
    const back = layoutReducer(corner, { type: 'setSofaShape', id: 'sofa', shape: 'standard' });
    expect(back).not.toBe(corner);
    expect(item(back, 'sofa').sofaShape).toBe('standard');
  });

  // Controls that show a default for a field the house does not store.
  const shownDefaults: [string, LayoutAction][] = [
    ['setRoofColor with the colour its style gives', { type: 'setRoofColor', color: ROOF_STYLE_DEFAULT_COLORS.gable }],
    ['setFloorPlanOpacity with the default opacity', { type: 'setFloorPlanOpacity', opacity: DEFAULT_FLOOR_PLAN_OPACITY }],
    ['setFloorPlanFitMode with Stretch', { type: 'setFloorPlanFitMode', mode: 'stretch' }],
    ['setSillHeight with the default sill', { type: 'setSillHeight', id: 'window', sillHeight: windowSillHeight({}) }],
    ['setLocked unlocking an item that was never locked', { type: 'setLocked', id: 'window', locked: false }],
  ];

  it.each(shownDefaults)('%s on a house that stores none', (_label, action) => {
    const state = stateWith([makeItem({ id: 'window', type: 'window' })], {}, { roof: { style: 'gable' } });
    expect(layoutReducer(state, action)).toBe(state);
  });

  it('a default picked after another value is still stored', () => {
    const state = stateWith([makeItem({ id: 'window', type: 'window' })], {}, { roof: { style: 'gable' } });
    const roof = reduce(state, { type: 'setRoofColor', color: '#112233' }, { type: 'setRoofColor', color: ROOF_STYLE_DEFAULT_COLORS.gable });
    expect(roof.layout.roof).toEqual({ style: 'gable', color: ROOF_STYLE_DEFAULT_COLORS.gable });
    const plan = reduce(
      state,
      { type: 'setFloorPlanOpacity', opacity: 0.8 },
      { type: 'setFloorPlanOpacity', opacity: DEFAULT_FLOOR_PLAN_OPACITY },
      { type: 'setFloorPlanFitMode', mode: 'cover' },
      { type: 'setFloorPlanFitMode', mode: 'stretch' }
    );
    expect(plan.layout.floorPlanOpacity).toBe(DEFAULT_FLOOR_PLAN_OPACITY);
    expect(plan.layout.floorPlanFitMode).toBe('stretch');
    const sill = reduce(state, { type: 'setSillHeight', id: 'window', sillHeight: 1.2 }, { type: 'setSillHeight', id: 'window', sillHeight: windowSillHeight({}) });
    expect(item(sill, 'window').sillHeight).toBe(windowSillHeight({}));
    const lock = reduce(state, { type: 'setLocked', id: 'window', locked: true }, { type: 'setLocked', id: 'window', locked: false });
    expect(item(lock, 'window').locked).toBe(false);
  });

  it('a roof-less house takes no roof from the colour it would show (#428)', () => {
    const { roof: _none, ...bare } = stateWith([]).layout;
    const state: LayoutState = { layout: bare, activeFloorIndex: 0 };
    expect(layoutReducer(state, { type: 'setRoofColor', color: ROOF_STYLE_DEFAULT_COLORS.none })).toBe(state);
  });

  // The swatches ring a colour whatever its case, and the pipette hands colours over in lower case.
  const otherCase: [string, LayoutAction][] = [
    ['setFloorColor', { type: 'setFloorColor', color: '#c9a57d' }],
    ['setWallColor', { type: 'setWallColor', wall: 'north', color: '#aabbcc' }],
    ['setWallColor on an unpainted wall', { type: 'setWallColor', wall: 'south', color: '#E8DCC4' }],
    ['setRoofColor', { type: 'setRoofColor', color: '#5d3a23' }],
    ['setColor', { type: 'setColor', id: 'sofa', color: '#4a5568' }],
  ];

  it.each(otherCase)('%s with the stored colour in another case keeps the house as stored', (_label, action) => {
    const state = stateWith(
      [makeItem({ id: 'sofa', type: 'sofa', color: '#4A5568' })],
      { floorColor: '#C9A57D', wallColors: { north: '#AABBCC' } },
      { roof: { style: 'gable', color: '#5D3A23' } }
    );
    expect(layoutReducer(state, action)).toBe(state);
  });

  // The paint panel rings this swatch on a partition nobody painted.
  const partitionNoOps: [string, LayoutAction][] = [
    ['both faces of an unpainted partition with its default', { type: 'setInteriorWallColor', id: 'plain', color: '#e0e0e0' }],
    ['one face of an unpainted partition with its default', { type: 'setInteriorWallColor', id: 'plain', color: '#e0e0e0', side: 'a' }],
    ['the other face of an unpainted partition with its default in capitals', { type: 'setInteriorWallColor', id: 'plain', color: '#E0E0E0', side: 'b' }],
    ['a painted face with its colour in another case', { type: 'setInteriorWallColor', id: 'two', color: '#aa3333', side: 'a' }],
    ['the other painted face with its colour in another case', { type: 'setInteriorWallColor', id: 'two', color: '#00FF00', side: 'b' }],
  ];

  it.each(partitionNoOps)('setInteriorWallColor on %s is no edit', (_label, action) => {
    const state = stateWith([], {
      interiorWalls: [
        { id: 'plain', x1: 0, z1: -2, x2: 0, z2: 2 },
        { id: 'two', x1: 1, z1: -2, x2: 1, z2: 2, color: '#AA3333', colorB: '#00ff00' },
      ],
    });
    expect(layoutReducer(state, action)).toBe(state);
  });

  it('painting a partition and returning to its default still creates undo steps', () => {
    const state = stateWith([], { interiorWalls: [{ id: 'plain', x1: 0, z1: -2, x2: 0, z2: 2 }] });
    const red = layoutReducer(state, { type: 'setInteriorWallColor', id: 'plain', color: '#ff0000' });
    expect(red).not.toBe(state);
    const back = layoutReducer(red, { type: 'setInteriorWallColor', id: 'plain', color: '#e0e0e0' });
    expect(back).not.toBe(red);
    expect(back.layout.floors[0]!.interiorWalls![0]!.color).toBe('#e0e0e0');
  });

  it('updateZone with the stored colours in another case keeps the zone as stored', () => {
    const state = stateWith([], { zones: [zone({ color: '#FF0000', floorColor: '#ABCDEF', floorPattern: 'wood' })] });
    expect(layoutReducer(state, { type: 'updateZone', id: 'z1', patch: { color: '#ff0000' } })).toBe(state);
    expect(layoutReducer(state, { type: 'updateZone', id: 'z1', patch: { floorColor: '#abcdef' } })).toBe(state);
    expect(layoutReducer(state, { type: 'updateZone', id: 'z1', patch: { color: '#ff0001' } })).not.toBe(state);
    expect(layoutReducer(state, { type: 'updateZone', id: 'z1', patch: { floorColor: '#abcdee' } })).not.toBe(state);
  });

  const dormerNoOps: [string, LayoutAction][] = [
    ['an empty patch', { type: 'updateDormer', id: 'd1', patch: {} }],
    ['the width it has', { type: 'updateDormer', id: 'd1', patch: { width: 2 } }],
    ['the offset it has and a height it never had', { type: 'updateDormer', id: 'd1', patch: { offset: 10, height: undefined } }],
    ['a width that clamps to the one it has', { type: 'updateDormer', id: 'wide', patch: { width: 999 } }],
    ['its colour in another case', { type: 'updateDormer', id: 'd1', patch: { color: '#abcdef' } }],
    ['openings equal to its own', { type: 'updateDormer', id: 'd1', patch: { openings: [{ kind: 'casement', from: 0.1, to: 0.5 }] } }],
    ['the side and front it has', { type: 'updateDormer', id: 'wide', patch: { side: 'north', window: true, balcony: undefined } }],
  ];

  const dormerState = (): LayoutState =>
    stateWith([], {}, {
      roof: {
        style: 'gable',
        dormers: [
          { id: 'd1', side: 'south', width: 2, offset: 10, color: '#ABCDEF', openings: [{ kind: 'casement', from: 0.1, to: 0.5 }] },
          clampDormer({ id: 'wide', side: 'north', width: 999, window: true }),
        ],
      },
    });

  it.each(dormerNoOps)('updateDormer with %s is no edit', (_label, action) => {
    const state = dormerState();
    expect(layoutReducer(state, action)).toBe(state);
  });

  it('updateDormer still takes every real change', () => {
    const state = dormerState();
    const changes: DormerPatch[] = [
      { width: 2.5 },
      { side: 'north' },
      { offset: 11 },
      { height: 1.5 },
      { setback: 0.5 },
      { window: true },
      { balcony: true },
      { color: '#abcdee' },
      { color: undefined },
      { openings: undefined },
      { openings: [{ kind: 'french', from: 0.1, to: 0.5 }] },
      { openings: [{ kind: 'casement', from: 0.1, to: 0.6 }] },
      { openings: [{ kind: 'casement', from: 0.1, to: 0.5 }, { kind: 'casement', from: 0.6, to: 0.9 }] },
    ];
    for (const patch of changes) {
      const next = layoutReducer(state, { type: 'updateDormer', id: 'd1', patch });
      expect(next, JSON.stringify(patch)).not.toBe(state);
      expect(next.layout.roof!.dormers![1]).toBe(state.layout.roof!.dormers![1]);
    }
  });

  it('setLockAll keeps the identity of items already in that state', () => {
    const state = stateWith([makeItem({ id: 'a', locked: true }), makeItem({ id: 'b' })]);
    const next = layoutReducer(state, { type: 'setLockAll', locked: true });
    expect(item(next, 'a')).toBe(item(state, 'a'));
    expect(item(next, 'b').locked).toBe(true);
  });
});

describe('layoutReducer — the lock refuses mirroring (#408)', () => {
  it('toggleMirror refuses a locked item', () => {
    const state = stateWith([makeItem({ id: 'stairs', type: 'stairs', stairsShape: 'winder', locked: true })]);
    expect(layoutReducer(state, { type: 'toggleMirror', id: 'stairs' })).toBe(state);
    const unlocked = layoutReducer(state, { type: 'setLocked', id: 'stairs', locked: false });
    expect(item(layoutReducer(unlocked, { type: 'toggleMirror', id: 'stairs' }), 'stairs').mirrored).toBe(true);
  });
});

describe('layoutReducer — resizeItem re-seats wall-mounted items (#408)', () => {
  it('a deeper flush camera keeps its back face on the wall', () => {
    // 8×8 room: the north wall is z = −4, a flush camera sits depth/2 + 0.02 in.
    const camera = makeItem({ id: 'cam', type: 'security-camera', depth: 0.2, position: { x: 0, z: -3.88 }, rotation: 0 });
    const next = layoutReducer(stateWith([camera]), { type: 'resizeItem', id: 'cam', dimension: 'depth', value: 0.5 });
    expect(item(next, 'cam').depth).toBe(0.5);
    expect(item(next, 'cam').position!.z).toBeCloseTo(-4 + 0.25 + 0.02);
  });

  it('a door widened past the end of its interior wall slides back onto it', () => {
    const wall = { id: 'w1', x1: 0, z1: 0, x2: 2, z2: 0 };
    const door = makeItem({ id: 'door', type: 'door', width: 0.8, position: { x: 1.5, z: 0 }, rotation: 0 });
    const next = layoutReducer(stateWith([door], { interiorWalls: [wall] }), {
      type: 'resizeItem',
      id: 'door',
      dimension: 'width',
      value: 1.4,
    });
    expect(item(next, 'door').position).toEqual({ x: 1.3, z: 0 });
  });

  it('a height change never moves the item', () => {
    const camera = makeItem({ id: 'cam', type: 'security-camera', depth: 0.2, position: { x: 0, z: -3.88 }, rotation: 0 });
    const next = layoutReducer(stateWith([camera]), { type: 'resizeItem', id: 'cam', dimension: 'height', value: 0.6 });
    expect(item(next, 'cam').position).toEqual({ x: 0, z: -3.88 });
  });
});

describe('layoutReducer — values the schema rejects never reach the save (#418)', () => {
  const sensor = () =>
    stateWith([
      makeItem({ id: 'ap', signalRange: 5, visionRange: 4, visionFov: 90, position: { x: 1, z: 1 } }),
    ]);

  const refused: [string, LayoutAction][] = [
    ['updateItem width NaN', { type: 'updateItem', id: 'ap', patch: { width: Number.NaN } }],
    ['updateItem rotation Infinity', { type: 'updateItem', id: 'ap', patch: { rotation: Number.POSITIVE_INFINITY } }],
    ['updateItem visionRange 0', { type: 'updateItem', id: 'ap', patch: { visionRange: 0 } }],
    ['updateItem visionFov −10', { type: 'updateItem', id: 'ap', patch: { visionFov: -10 } }],
    ['updateItem position NaN', { type: 'updateItem', id: 'ap', patch: { position: { x: Number.NaN, z: 0 } } }],
    ['setSignalRange −1', { type: 'setSignalRange', id: 'ap', range: -1 }],
    ['setSignalRange NaN', { type: 'setSignalRange', id: 'ap', range: Number.NaN }],
    ['setRotation NaN', { type: 'setRotation', id: 'ap', rotation: Number.NaN }],
    ['moveItem x NaN', { type: 'moveItem', id: 'ap', x: Number.NaN, z: 0 }],
    ['bulkSetPositions NaN', { type: 'bulkSetPositions', positions: new Map([['ap', { x: 0, z: Number.NaN }]]) }],
    ['rotateSelection NaN', { type: 'rotateSelection', ids: new Set(['ap']), radians: Number.NaN }],
    ['setFloorPlanOpacity NaN', { type: 'setFloorPlanOpacity', opacity: Number.NaN }],
    ['addInteriorWall NaN', { type: 'addInteriorWall', wall: { id: 'w', x1: 0, z1: 0, x2: Number.NaN, z2: 1 } }],
    [
      'addInteriorWalls with one bad wall',
      {
        type: 'addInteriorWalls',
        walls: [
          { id: 'w', x1: 0, z1: 0, x2: 1, z2: 1 },
          { id: 'v', x1: 0, z1: Number.POSITIVE_INFINITY, x2: 1, z2: 1 },
        ],
      },
    ],
  ];

  it.each(refused)('%s is refused with the same state', (_label, action) => {
    const state = sensor();
    expect(layoutReducer(state, action)).toBe(state);
  });

  it('clamps sizes, the field of view and the plan opacity into range, and the result reloads', () => {
    let state = sensor();
    state = reduce(
      state,
      { type: 'updateItem', id: 'ap', patch: { width: 0, depth: MAX_ITEM_DIMENSION * 10 } },
      { type: 'updateItem', id: 'ap', patch: { visionFov: 400 } },
      { type: 'setFloorPlanOpacity', opacity: 3 }
    );
    expect(item(state, 'ap')).toMatchObject({ width: 0.1, depth: MAX_ITEM_DIMENSION, visionFov: 360 });
    expect(state.layout.floorPlanOpacity).toBe(1);
    expect(reloads(state)).toBe(true);
  });
});

describe('layoutReducer — the porch wall and door belong to the entrance (#357)', () => {
  const withEntrance = (): LayoutState =>
    reduce(stateWith([makeItem({ id: 'chair', position: { x: 1, z: 1 } })]), {
      type: 'setEntrance',
      entrance: { width: 1.4, depth: 1.2 },
    });
  const porchWall = (state: LayoutState) => state.layout.floors[0]!.interiorWalls?.find((w) => w.id === ENTRANCE_WALL_ID);

  it('removeInteriorWall refuses the back wall', () => {
    const state = withEntrance();
    expect(layoutReducer(state, { type: 'removeInteriorWall', id: ENTRANCE_WALL_ID })).toBe(state);
  });

  it('clearInteriorWalls keeps the back wall and is a no-op when it is the only wall', () => {
    const state = withEntrance();
    expect(layoutReducer(state, { type: 'clearInteriorWalls' })).toBe(state);
    const drawn = layoutReducer(state, { type: 'addInteriorWall', wall: { id: 'w1', x1: 0, z1: 0, x2: 2, z2: 0 } });
    const cleared = layoutReducer(drawn, { type: 'clearInteriorWalls' });
    expect(cleared.layout.floors[0]!.interiorWalls).toEqual([porchWall(state)]);
  });

  it('the door stays on the porch through every placement channel, locked or not', () => {
    let state = reduce(withEntrance(), { type: 'setLockAll', locked: false });
    const door = item(state, ENTRANCE_DOOR_ID);
    expect(door.locked).toBe(false);
    const placements: LayoutAction[] = [
      { type: 'moveItem', id: ENTRANCE_DOOR_ID, x: 2, z: 2 },
      { type: 'rotateItem', id: ENTRANCE_DOOR_ID },
      { type: 'setRotation', id: ENTRANCE_DOOR_ID, rotation: 1 },
      { type: 'updateItem', id: ENTRANCE_DOOR_ID, patch: { position: { x: 2, z: 4 }, rotation: Math.PI } },
      { type: 'bulkSetPositions', positions: new Map([[ENTRANCE_DOOR_ID, { x: 2, z: 2 }]]) },
      { type: 'rotateSelection', ids: new Set([ENTRANCE_DOOR_ID]), radians: Math.PI / 2 },
    ];
    for (const action of placements) expect(layoutReducer(state, action)).toBe(state);
    // Non-placement edits still apply.
    state = layoutReducer(state, { type: 'setColor', id: ENTRANCE_DOOR_ID, color: '#123456' });
    expect(item(state, ENTRANCE_DOOR_ID)).toMatchObject({ color: '#123456', position: door.position });
    // A group move takes the chair and leaves the door.
    state = layoutReducer(state, {
      type: 'bulkSetPositions',
      positions: new Map([
        ['chair', { x: 2, z: 2 }],
        [ENTRANCE_DOOR_ID, { x: 3, z: 3 }],
      ]),
    });
    expect(item(state, 'chair').position).toEqual({ x: 2, z: 2 });
    expect(item(state, ENTRANCE_DOOR_ID).position).toEqual(door.position);
  });

  it('the porch door is priced as structure (#382)', () => {
    expect(item(withEntrance(), ENTRANCE_DOOR_ID).price).toBe(0);
  });
});

describe('layoutReducer — a room resize re-fits openings and zones (#431)', () => {
  // 8×6 room: south wall z = 3, west wall x = −4.
  const room = (): LayoutState => {
    const state = stateWith(
      [
        makeItem({ id: 'door', type: 'door', width: 0.9, position: { x: 0, z: 3 }, rotation: Math.PI }),
        makeItem({ id: 'window', type: 'window', width: 1.2, position: { x: -4, z: 0 }, rotation: Math.PI / 2 }),
        makeItem({ id: 'sofa', type: 'sofa', position: { x: 1, z: -1 } }),
      ],
      { zones: [zone(), zone({ id: 'z2', x: 3, z: -3, w: 1, d: 1 })] },
      { width: 8, height: 6 }
    );
    return {
      ...state,
      layout: {
        ...state.layout,
        floors: [
          ...state.layout.floors,
          makeFloor({
            id: 'up',
            items: [makeItem({ id: 'up-window', type: 'window', width: 1, position: { x: 3, z: -3 }, rotation: 0 })],
          }),
        ],
      },
    };
  };

  it('shrinking moves doors and windows onto the new walls, on every floor', () => {
    const state = reduce(room(), { type: 'setWidth', width: 4 }, { type: 'setHeight', height: 4 });
    expect(item(state, 'door').position).toEqual({ x: 0, z: 2 });
    expect(item(state, 'window').position).toEqual({ x: -2, z: 0 });
    // Same wall, clamped along it so the opening still fits.
    expect(item(state, 'up-window', 1).position).toEqual({ x: 1.5, z: -2 });
    // Free-standing furniture is left where it was.
    expect(item(state, 'sofa').position).toEqual({ x: 1, z: -1 });
  });

  it('growing carries an opening out with its wall instead of stranding it mid-room', () => {
    const state = layoutReducer(room(), { type: 'setHeight', height: 12 });
    expect(item(state, 'door').position).toEqual({ x: 0, z: 6 });
    expect(item(state, 'up-window', 1).position).toEqual({ x: 3, z: -6 });
    expect(item(state, 'window').position).toEqual({ x: -4, z: 0 });
  });

  it('a flush camera follows its wall and keeps its inset', () => {
    const camera = makeItem({ id: 'cam', type: 'security-camera', depth: 0.2, position: { x: 0, z: 2.88 }, rotation: Math.PI });
    const state = layoutReducer(stateWith([camera], {}, { width: 8, height: 6 }), { type: 'setHeight', height: 10 });
    expect(item(state, 'cam').position!.z).toBeCloseTo(4.88);
  });

  it('clamps zones to the new footprint and drops the ones left outside', () => {
    const state = reduce(room(), { type: 'setWidth', width: 4 }, { type: 'setHeight', height: 4 });
    expect(state.layout.floors[0]!.zones).toEqual([zone({ x: -2, z: -2, w: 4, d: 4 })]);
    const gone = layoutReducer(
      stateWith([], { zones: [zone({ x: 3, z: 3, w: 1, d: 1 })] }),
      { type: 'setWidth', width: 4 }
    );
    expect('zones' in gone.layout.floors[0]!).toBe(false);
  });

  it('keeps the identity of floors with nothing to re-fit', () => {
    const state = stateWith([makeItem({ id: 'sofa', position: { x: 1, z: 1 } })]);
    const next = layoutReducer(state, { type: 'setWidth', width: 10 });
    expect(next.layout.width).toBe(10);
    expect(next.layout.floors).toBe(state.layout.floors);
  });
});

describe('layoutReducer — duplicates (#345, #353, #422)', () => {
  it('cloning a floor leaves the garden on the ground', () => {
    const state = stateWith([
      makeItem({ id: 'sofa', type: 'sofa' }),
      makeItem({ id: 'tree', type: 'tree', category: 'outdoor', position: { x: 0, z: 6 } }),
    ]);
    const next = layoutReducer(state, { type: 'duplicateFloor', sourceIndex: 0, newId: 'copy', idSuffix: 'x' });
    expect(next.layout.floors[1]!.items.map((i) => i.type)).toEqual(['sofa']);
  });

  it('cloning a floor gives its zones and groups fresh ids', () => {
    const state = stateWith(
      [makeItem({ id: 'a', groupId: 'g1' }), makeItem({ id: 'b', groupId: 'g1' }), makeItem({ id: 'c' })],
      { zones: [zone()] }
    );
    const next = layoutReducer(state, { type: 'duplicateFloor', sourceIndex: 0, newId: 'copy', idSuffix: 'x' });
    const copy = next.layout.floors[1]!;
    expect(copy.zones!.map((z) => z.id)).toEqual(['zone-x-0']);
    const groups = copy.items.map((i) => i.groupId);
    expect(groups[0]).toBeDefined();
    expect(groups[0]).not.toBe('g1');
    expect(groups[1]).toBe(groups[0]);
    expect(groups[2]).toBeUndefined();
    expect(reloads(next)).toBe(true);
  });

  it('duplicating a locked item yields an unlocked copy', () => {
    const state = stateWith([makeItem({ id: 'sofa', locked: true })]);
    const next = layoutReducer(state, { type: 'duplicateItem', sourceId: 'sofa', newId: 'sofa-2' });
    expect(item(next, 'sofa').locked).toBe(true);
    expect('locked' in item(next, 'sofa-2')).toBe(false);
    expect(layoutReducer(next, { type: 'moveItem', id: 'sofa-2', x: 2, z: 2 })).not.toBe(next);
  });
});

describe('layoutReducer — a roof-less house stays roof-less (#428)', () => {
  it('setRoofColor records the colour without adding a roof', () => {
    const state = stateWith([]);
    const { roof: _none, ...roofless } = state.layout;
    const next = layoutReducer({ ...state, layout: roofless }, { type: 'setRoofColor', color: '#abcdef' });
    expect(next.layout.roof).toEqual({ style: 'none', color: '#abcdef' });
  });

  it('setRoofStyle "none" on a roof-less house is a no-op', () => {
    const state = stateWith([]);
    const { roof: _none, ...roofless } = state.layout;
    const before = { ...state, layout: roofless };
    expect(layoutReducer(before, { type: 'setRoofStyle', style: 'none' })).toBe(before);
  });
});
