import { describe, expect, it } from 'vitest';
import { layoutReducer } from '../hooks/layout-reducer';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { buildPasteItems, clearClipboard, copyToClipboard } from './clipboard';
import { FURNITURE_CATALOG } from './constants';
import {
  cleanLinkIds,
  duplicatedSwitchLinks,
  electricalPlan,
  hasElectricalPlan,
  linkedLampEnds,
  MAX_SWITCH_LINKS,
  pruneSwitchLinks,
  relinkedSwitch,
  remapSwitchLinks,
  switchLamps,
  switchTurnsOn,
  wiredLamps,
} from './electrical';
import { isElectricalFitting, SOCKET_MOUNT_Y, SWITCH_MOUNT_Y } from './electrical-types';
import { collisionReason, hasCollisions } from './geometry';
import { mountBand } from './mount-band';
import { seatWallFitting, settleWallMountedItem } from './opening-snap';
import { layoutToDxf } from './plan-export/dxf';
import { layoutToSvg } from './plan-export/svg';
import { parseStoredLayout } from './schema';
import { keptBySurprise } from './surprise';
import { buildShellColliders } from './walk-collision';
import { findInteractable } from './walk-interact';
import type { FurnitureItem, RoomLayout } from './types';

const entry = (type: string) => FURNITURE_CATALOG.find((item) => item.type === type)!;
const fitting = (type: string, overrides: Partial<FurnitureItem> = {}): FurnitureItem => {
  const { type: _type, category, name, width, depth, height, color, icon, price } = entry(type);
  return makeItem({ type, category, name, width, depth, height, color, icon, price, ...overrides });
};

const lightSwitch = (links?: string[]): FurnitureItem =>
  fitting('light-switch', { id: 'sw', position: { x: 0, z: -2.97 }, rotation: 0, ...(links ? { controlsLamps: links } : {}) });
const lamp = (id: string, x = 1): FurnitureItem => makeItem({ id, type: 'lamp', name: 'Floor Lamp', position: { x, z: 0 } });
const light = (id: string): FurnitureItem => fitting('ceiling-light', { id, position: { x: -1, z: 1 } });

function house(items: FurnitureItem[]): RoomLayout {
  return makeLayout({ width: 6, height: 6, floors: [makeFloor({ id: 'f0', items })] });
}

describe('electrical fittings in the catalogue (#1112)', () => {
  it('adds a socket, a double socket, a switch and a ceiling light point', () => {
    expect(FURNITURE_CATALOG.filter((item) => isElectricalFitting(item.type)).map((item) => item.type)).toEqual([
      'socket',
      'double-socket',
      'light-switch',
      'ceiling-light',
    ]);
  });

  it('hangs sockets and switches at their standard heights, the light point under the ceiling', () => {
    expect(mountBand(fitting('socket')).bottom).toBeCloseTo(SOCKET_MOUNT_Y);
    expect(mountBand(fitting('double-socket')).bottom).toBeCloseTo(SOCKET_MOUNT_Y);
    expect(mountBand(fitting('light-switch')).bottom).toBeCloseTo(SWITCH_MOUNT_Y);
    const band = mountBand(fitting('ceiling-light'), 2.6);
    expect(band.top).toBeLessThanOrEqual(2.6);
    expect(band.bottom).toBeGreaterThan(2.3);
  });

  it('never collides with furniture against the wall, only with another fitting', () => {
    const socket = fitting('socket', { id: 's', position: { x: 0, z: -2.97 } });
    const sofa = makeItem({ id: 'sofa', type: 'sofa', width: 2, depth: 0.9, height: 0.8, position: { x: 0, z: -2.5 } });
    const desk = makeItem({ id: 'desk', type: 'desk', width: 1.2, depth: 0.6, height: 0.75, position: { x: 0, z: -2.65 } });
    expect(hasCollisions(socket, [socket, sofa, desk], 6, 6)).toBe(false);
    expect(hasCollisions(sofa, [socket, sofa], 6, 6)).toBe(false);
    const second = fitting('double-socket', { id: 's2', position: { x: 0.05, z: -2.97 } });
    expect(hasCollisions(socket, [socket, second], 6, 6)).toBe(true);
    // A switch above the socket shares no height band with it.
    const above = fitting('light-switch', { id: 'sw', position: { x: 0, z: -2.97 } });
    expect(hasCollisions(socket, [socket, above], 6, 6)).toBe(false);
  });
});

describe('seating a fitting on a wall (#1112)', () => {
  it('puts its back on the nearest shell wall, facing into the room', () => {
    const seated = seatWallFitting({ position: { x: 1, z: 2.6 }, itemWidth: 0.12, itemDepth: 0.05, roomWidth: 6, roomDepth: 6 });
    expect(seated.position.x).toBeCloseTo(1);
    expect(seated.position.z).toBeLessThan(3);
    expect(3 - seated.position.z).toBeCloseTo(0.025 + 0.003);
    // Facing out of the wall: one step forward goes into the room.
    expect(seated.position.z + Math.cos(seated.rotation) * 0.1).toBeLessThan(seated.position.z);
  });

  it('sits on the side of a partition it was dropped on', () => {
    const wall = { id: 'w', x1: 0, z1: -3, x2: 0, z2: 3 };
    const east = seatWallFitting({ position: { x: 0.3, z: 0 }, itemWidth: 0.12, itemDepth: 0.05, roomWidth: 6, roomDepth: 6, interiorWalls: [wall] });
    const west = seatWallFitting({ position: { x: -0.3, z: 0 }, itemWidth: 0.12, itemDepth: 0.05, roomWidth: 6, roomDepth: 6, interiorWalls: [wall] });
    expect(east.position.x).toBeGreaterThan(0.05);
    expect(west.position.x).toBeLessThan(-0.05);
    expect(east.position.x + Math.sin(east.rotation)).toBeGreaterThan(east.position.x);
    expect(west.position.x + Math.sin(west.rotation)).toBeLessThan(west.position.x);
  });

  it('settles back onto a wall after a move', () => {
    const moved = fitting('socket', { id: 's', position: { x: 0.5, z: 0.4 }, rotation: 0 });
    const settled = settleWallMountedItem(moved, moved.position!, 6, 6, []);
    expect(settled?.position?.z ?? settled?.position?.x).toBeDefined();
    const at = settled!.position!;
    expect(Math.max(Math.abs(at.x), Math.abs(at.z))).toBeGreaterThan(2.9);
  });
});

describe('switch links (#1112)', () => {
  it('keeps clean ids: strings, no repeats, not itself, capped', () => {
    const ids = ['a', 'a', 'sw', 'b'];
    expect(cleanLinkIds(ids, 'sw')).toEqual(['a', 'b']);
    const clean = ['a', 'b'];
    expect(cleanLinkIds(clean, 'sw')).toBe(clean);
    expect(cleanLinkIds(Array.from({ length: 40 }, (_, i) => `l${i}`), 'sw')).toHaveLength(MAX_SWITCH_LINKS);
  });

  it('prunes links to lamps that are gone, keeping the array when nothing goes', () => {
    const items = [lightSwitch(['l1', 'l2']), lamp('l1')];
    const pruned = pruneSwitchLinks(items);
    expect(pruned[0]!.controlsLamps).toEqual(['l1']);
    expect(pruneSwitchLinks(pruned)).toBe(pruned);
    const none = pruneSwitchLinks([lightSwitch(['l9'])]);
    expect('controlsLamps' in none[0]!).toBe(false);
  });

  it('drops links from anything but a switch, and to anything but a lamp', () => {
    const sofa = makeItem({ id: 'sofa', type: 'sofa', controlsLamps: ['l1'] });
    const fire = makeItem({ id: 'fire', type: 'fireplace' });
    const items = pruneSwitchLinks([sofa, lightSwitch(['fire', 'l1']), lamp('l1'), fire]);
    expect('controlsLamps' in items[0]!).toBe(false);
    expect(items[1]!.controlsLamps).toEqual(['l1']);
  });

  it('moves links to the copies and drops the ones outside the copied set', () => {
    const sources = [lightSwitch(['l1', 'l2']), lamp('l1')];
    const copies = sources.map((item, index) => ({ ...item, id: `c${index}` }));
    const remapped = remapSwitchLinks(sources, copies);
    expect(remapped[0]!.controlsLamps).toEqual(['c1']);
  });

  it('relinks a switch only to the storey’s lamps, null when unchanged or not a switch', () => {
    const items = [lightSwitch(), lamp('l1'), light('c1')];
    expect(relinkedSwitch(items, 'sw', ['l1', 'c1', 'nope'])?.controlsLamps).toEqual(['l1', 'c1']);
    expect(relinkedSwitch(items, 'sw', [])).toBeNull();
    expect(relinkedSwitch(items, 'l1', ['c1'])).toBeNull();
  });

  it('finds the lamps a switch controls across storeys and lights them only when all are off', () => {
    const floors = [makeFloor({ items: [lamp('x')] }), makeFloor({ items: [lightSwitch(['l1', 'l2']), lamp('l1'), lamp('l2', 2)] })];
    expect(wiredLamps(floors, 'sw')).toEqual(['l1', 'l2']);
    expect(wiredLamps(floors, 'x')).toBeNull();
    expect(switchLamps(floors[1]!.items, 'l1')).toBeNull();
    expect(switchTurnsOn(['l1', 'l2'], () => true)).toBe(true);
    expect(switchTurnsOn(['l1', 'l2'], (id) => id === 'l1')).toBe(false);
  });

  it('is offered to `E` in EXPLORE only when wired and when lamps light', () => {
    // Standing half a metre off the north wall, facing it.
    const reach = (item: FurnitureItem, lamps: boolean) => findInteractable([item], 0, -2.5, 0, -1, undefined, { lamps, tvs: true });
    expect(reach(lightSwitch(['l1']), true)?.kind).toBe('switch');
    expect(reach(lightSwitch(['l1']), false)).toBeNull();
    expect(reach(lightSwitch(), true)).toBeNull();
  });

  it('is in sight on the shell wall, whose walk collider takes in the plate', () => {
    const sw = lightSwitch(['l1']);
    const colliders = buildShellColliders({ width: 6, depth: 6, floors: [makeFloor({ items: [sw] })] }, 0);
    const sight = { colliders, feetY: 0, footprint: { width: 6, depth: 6 } };
    expect(findInteractable([sw], 0, -2.3, 0, -1, sight, { lamps: true })?.kind).toBe('switch');
  });
});

describe('switch links in the reducer (#1112)', () => {
  it('sets links with setSwitchLinks and returns the same state when nothing changes', () => {
    const state = { layout: house([lightSwitch(), lamp('l1')]), activeFloorIndex: 0 };
    const linked = layoutReducer(state, { type: 'setSwitchLinks', id: 'sw', lampIds: ['l1'] });
    expect(linked.layout.floors[0]!.items[0]!.controlsLamps).toEqual(['l1']);
    expect(layoutReducer(linked, { type: 'setSwitchLinks', id: 'sw', lampIds: ['l1'] })).toBe(linked);
    expect(layoutReducer(state, { type: 'setSwitchLinks', id: 'l1', lampIds: ['sw'] })).toBe(state);
  });

  it('prunes a link when its lamp is deleted', () => {
    const state = { layout: house([lightSwitch(['l1', 'l2']), lamp('l1'), lamp('l2', 2)]), activeFloorIndex: 0 };
    const next = layoutReducer(state, { type: 'removeItem', id: 'l1' });
    expect(next.layout.floors[0]!.items.find((item) => item.id === 'sw')!.controlsLamps).toEqual(['l2']);
  });

  it('gives a duplicated storey’s switch the copied lamps’ ids', () => {
    const state = { layout: house([lightSwitch(['l1']), lamp('l1')]), activeFloorIndex: 0 };
    const next = layoutReducer(state, { type: 'duplicateFloor', sourceIndex: 0, newId: 'f1', idSuffix: 'copy' });
    const copy = next.layout.floors[1]!;
    const sw = copy.items.find((item) => item.type === 'light-switch')!;
    const copiedLamp = copy.items.find((item) => item.type === 'lamp')!;
    expect(copiedLamp.id).not.toBe('l1');
    expect(sw.controlsLamps).toEqual([copiedLamp.id]);
  });

  it('pastes a switch and its lamp linked to each other, a switch alone unlinked', () => {
    copyToClipboard([lightSwitch(['l1']), lamp('l1')]);
    const both = buildPasteItems({ roomWidth: 6, roomDepth: 6, idTag: 'a' });
    expect(both[1]!.id).not.toBe('l1');
    expect(both[0]!.controlsLamps).toEqual([both[1]!.id]);
    copyToClipboard([lightSwitch(['l1'])]);
    const alone = buildPasteItems({ roomWidth: 6, roomDepth: 6, idTag: 'b' });
    expect('controlsLamps' in alone[0]!).toBe(false);
    clearClipboard();
  });
});

describe('switch links in a save (#1112)', () => {
  it('keeps valid links and drops the rest', () => {
    const layout = house([lightSwitch(['l1', 'gone', 'l1']), lamp('l1')]);
    const parsed = parseStoredLayout(JSON.parse(JSON.stringify(layout)));
    expect(parsed!.floors[0]!.items[0]!.controlsLamps).toEqual(['l1']);
  });

  it('refuses an item whose links are not a list of ids', () => {
    const layout = JSON.parse(JSON.stringify(house([lightSwitch(), lamp('l1')]))) as { floors: { items: Record<string, unknown>[] }[] };
    layout.floors[0]!.items[0]!.controlsLamps = 'l1';
    const parsed = parseStoredLayout(layout);
    expect(parsed?.floors[0]!.items.some((item) => item.id === 'sw') ?? false).toBe(false);
  });
});

describe('the electrical plan (#1112)', () => {
  it('draws a symbol per fitting, a link per switched lamp and a legend', () => {
    const floor = makeFloor({ items: [lightSwitch(['l1', 'c1']), lamp('l1'), light('c1'), fitting('socket', { id: 's', position: { x: 2, z: -2.97 } })] });
    expect(hasElectricalPlan(floor)).toBe(true);
    const plan = electricalPlan(floor);
    expect(plan.symbols.map((symbol) => symbol.kind).sort()).toEqual(['light', 'socket', 'switch']);
    expect(plan.links).toHaveLength(2);
    expect(plan.legend).toEqual([
      { kind: 'socket', count: 1 },
      { kind: 'switch', count: 1 },
      { kind: 'light', count: 1 },
      { kind: 'link', count: 2 },
    ]);
    // A floor lamp is no light point: the plan marks the end of its link with a dot.
    expect(linkedLampEnds(plan)).toEqual([{ x: 1, z: 0 }]);
  });

  it('has nothing to draw on a storey without fittings', () => {
    expect(hasElectricalPlan(makeFloor({ items: [lamp('l1')] }))).toBe(false);
    expect(electricalPlan(makeFloor({ items: [] })).legend).toEqual([]);
  });
});

describe('the electrical layer in the exports (#1112)', () => {
  const wired = (): RoomLayout => house([lightSwitch(['l1', 'c1']), lamp('l1'), light('c1'), fitting('socket', { id: 's', position: { x: 2, z: -2.97 } })]);
  const electricalEntities = (dxf: string): number =>
    dxf.split('\n').filter((line, index, lines) => line.trim() === 'ELECTRICAL' && lines[index - 1]?.trim() === '8').length;

  it('draws symbols, links and a legend on the SVG sheet, and nothing without fittings', () => {
    const layout = wired();
    const svg = layoutToSvg(layout, layout.floors[0]!);
    expect(svg).toContain('class="electrical"');
    expect(svg).toContain('class="electrical-legend"');
    expect(svg).toContain('Switch to light');
    expect(layoutToSvg(layout, layout.floors[0]!, { electrical: false })).not.toContain('class="electrical');
    const bare = house([lamp('l1')]);
    expect(layoutToSvg(bare, bare.floors[0]!)).not.toContain('class="electrical');
  });

  it('puts the marks and the legend on the DXF ELECTRICAL layer', () => {
    const layout = wired();
    const dxf = layoutToDxf(layout, layout.floors[0]!);
    expect(electricalEntities(dxf)).toBeGreaterThan(10);
    expect(dxf).toContain('Light point');
    const bare = house([lamp('l1')]);
    const plain = layoutToDxf(bare, bare.floors[0]!);
    expect(electricalEntities(plain)).toBe(0);
    // The layer is listed only when used: a drawing without fittings keeps its old bytes.
    expect(dxf).toContain('AcDbLayerTableRecord\n2\nELECTRICAL\n');
    expect(plain).not.toContain('ELECTRICAL');
  });
});

describe('review round (#1112)', () => {
  const opening = (type: 'door' | 'window', x: number, overrides: Partial<FurnitureItem> = {}): FurnitureItem => {
    const base = fitting(type, { id: type, position: { x, z: -2.9 }, rotation: 0, ...overrides });
    const settled = settleWallMountedItem(base, base.position!, 6, 6, []);
    return { ...base, ...(settled ?? {}) };
  };

  it('leaves a switch on its wall when a selection with a sofa turns a quarter', () => {
    const sofa = makeItem({ id: 'sofa', type: 'sofa', width: 2, depth: 0.9, height: 0.8, position: { x: 0.5, z: -2 } });
    const state = { layout: house([lightSwitch(), sofa]), activeFloorIndex: 0 };
    const next = layoutReducer(state, { type: 'rotateSelection', ids: new Set(['sw', 'sofa']), radians: Math.PI / 2 });
    const items = next.layout.floors[0]!.items;
    expect(items.find((item) => item.id === 'sw')).toBe(state.layout.floors[0]!.items[0]);
    expect(items.find((item) => item.id === 'sofa')!.rotation).toBeCloseTo(Math.PI / 2);
    // A switch alone turns nothing: the selection doesn't turn.
    expect(layoutReducer(state, { type: 'rotateSelection', ids: new Set(['sw']), radians: Math.PI / 2 })).toBe(state);
  });

  it('refuses a plate in a door gap, or in a window where their heights meet', () => {
    const door = opening('door', 0);
    expect(hasCollisions(lightSwitch(), [lightSwitch(), door], 6, 6)).toBe(true);
    expect(hasCollisions(door, [door, lightSwitch()], 6, 6)).toBe(true);
    const beside = fitting('light-switch', { id: 'sw', position: { x: 0.8, z: -2.972 }, rotation: 0 });
    expect(hasCollisions(beside, [beside, door], 6, 6)).toBe(false);
    const window = opening('window', 0);
    const under = fitting('socket', { id: 's', position: { x: 0, z: -2.972 }, rotation: 0 });
    expect(hasCollisions(under, [under, window], 6, 6)).toBe(false);
    expect(hasCollisions(lightSwitch(), [lightSwitch(), window], 6, 6)).toBe(true);
  });

  it('hangs the ceiling light point like a pendant: other hung lights, the hung band, the stairwell', () => {
    const point = fitting('ceiling-light', { id: 'c', position: { x: 0, z: 0 } });
    const chandelier = fitting('chandelier', { id: 'ch', position: { x: 0.1, z: 0 } });
    const sofa = makeItem({ id: 'sofa', type: 'sofa', width: 2, depth: 0.9, height: 0.8, position: { x: 0, z: 0 } });
    expect(hasCollisions(point, [point, chandelier], 6, 6, { storeyHeight: 3 })).toBe(true);
    expect(hasCollisions(point, [point, sofa], 6, 6, { storeyHeight: 3 })).toBe(false);
    const hole = { x0: -1, x1: 1, z0: -1, z1: 1, hole: true };
    const porch = { x0: -1, x1: 1, z0: -1, z1: 1 };
    for (const keepOut of [[hole], [porch]]) {
      const alone = { ...chandelier, position: { x: 0, z: 0 } };
      expect(collisionReason(point, [point], 6, 6, { keepOut })).toEqual(collisionReason(alone, [alone], 6, 6, { keepOut }));
    }
  });

  it('keeps the fittings through Surprise', () => {
    for (const type of ['socket', 'double-socket', 'light-switch', 'ceiling-light']) expect(keptBySurprise(fitting(type))).toBe(true);
  });

  it('duplicates a lone switch with its links, and a selection with its lamps remapped', () => {
    const state = { layout: house([lightSwitch(['l1']), lamp('l1')]), activeFloorIndex: 0 };
    const lone = layoutReducer(state, { type: 'duplicateItem', sourceId: 'sw', newId: 'sw2' });
    expect(lone.layout.floors[0]!.items.find((item) => item.id === 'sw2')!.controlsLamps).toEqual(['l1']);
    const sources = [lightSwitch(['l1', 'l2']), lamp('l1')];
    expect(duplicatedSwitchLinks(sources, new Map([['sw', 'sw2'], ['l1', 'l1-copy']]))).toEqual([{ id: 'sw2', lampIds: ['l1-copy'] }]);
    expect(duplicatedSwitchLinks([lamp('l1')], new Map([['l1', 'x']]))).toEqual([]);
  });
});
