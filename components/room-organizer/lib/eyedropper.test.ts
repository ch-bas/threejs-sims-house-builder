import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { floorColourAt, normalColour, planSampleTarget, pickStorey, sampledColour, sceneSampleTarget } from './eyedropper';
import type { InteriorWall } from './types';

const partition: InteriorWall = { id: 'w1', x1: -1, z1: 0, x2: 1, z2: 0, color: '#AA0000', colorB: '#00aa00' };
const sofa = makeItem({ id: 'sofa', type: 'sofa', color: '#4A5568', position: { x: 2, z: 2 } });
const upstairsLamp = makeItem({ id: 'lamp', type: 'lamp', color: '#FFD700', position: { x: 0, z: 0 } });
const layout = makeLayout({
  width: 8,
  height: 6,
  floors: [
    makeFloor({ id: 'g', floorColor: '#D4C5B9', items: [sofa], interiorWalls: [partition], wallColors: { north: '#112233' }, facade: { colors: { north: '#445566' } } }),
    makeFloor({ id: 'f', floorColor: '#F5E6D3', items: [upstairsLamp] }),
  ],
});
const building = { width: 8, height: 6 };

describe('the colour eyedropper (#1116)', () => {
  it('reads the colour the house stores for what was picked', () => {
    expect(sampledColour(layout, 0, { kind: 'item', itemId: 'sofa' })).toBe('#4a5568');
    // An item of another storey (a ghosted one) is found too.
    expect(sampledColour(layout, 0, { kind: 'item', itemId: 'lamp' })).toBe('#ffd700');
    expect(sampledColour(layout, 0, { kind: 'item', itemId: 'gone' })).toBeNull();
    expect(sampledColour(layout, 0, { kind: 'partition', wallId: 'w1', side: 'a' })).toBe('#aa0000');
    expect(sampledColour(layout, 0, { kind: 'partition', wallId: 'w1', side: 'b' })).toBe('#00aa00');
    expect(sampledColour(layout, 0, { kind: 'shell', side: 'north', outside: false })).toBe('#112233');
    expect(sampledColour(layout, 0, { kind: 'shell', side: 'north', outside: true })).toBe('#445566');
    // An unpainted side: the cream every wall starts in, inside and out.
    expect(sampledColour(layout, 0, { kind: 'shell', side: 'east', outside: false })).toBe('#e8dcc4');
    expect(sampledColour(layout, 1, { kind: 'shell', side: 'north', outside: true })).toBe('#e8dcc4');
    expect(sampledColour(layout, 1, { kind: 'floor', at: { x: 0, z: 0 } })).toBe('#f5e6d3');
    expect(sampledColour(layout, 5, { kind: 'floor', at: { x: 0, z: 0 } })).toBeNull();
  });

  it('gives the colour input a #rrggbb colour, or nothing', () => {
    expect(normalColour('#ABC')).toBe('#aabbcc');
    expect(normalColour(' #A1B2C3 ')).toBe('#a1b2c3');
    expect(normalColour('red')).toBeNull();
    expect(normalColour('#12345')).toBeNull();
  });

  it('picks a partition face, an outer wall or the floor on the plan, and nothing outdoors', () => {
    const floor = layout.floors[0]!;
    // Side 'a' faces the normal (−dz, dx) of the wall from (x1, z1) to (x2, z2): here +z.
    expect(planSampleTarget(floor, building, { x: 0, z: 0.05 })).toEqual({ kind: 'partition', wallId: 'w1', side: 'a' });
    expect(planSampleTarget(floor, building, { x: 0, z: -0.05 })).toEqual({ kind: 'partition', wallId: 'w1', side: 'b' });
    expect(planSampleTarget(floor, building, { x: 0, z: 0.3 })).toEqual({ kind: 'floor', at: { x: 0, z: 0.3 } });
    expect(planSampleTarget(floor, building, { x: 0, z: 0.3 }, 0.3)).toEqual({ kind: 'partition', wallId: 'w1', side: 'a' });
    expect(planSampleTarget(floor, building, { x: 0, z: -2.95 })).toEqual({ kind: 'shell', side: 'north', outside: false });
    expect(planSampleTarget(floor, building, { x: 0, z: -3.05 })).toEqual({ kind: 'shell', side: 'north', outside: true });
    expect(planSampleTarget(floor, building, { x: 3.95, z: 1 })).toEqual({ kind: 'shell', side: 'east', outside: false });
    expect(planSampleTarget(floor, building, { x: 0, z: -4 })).toBeNull();
  });

  it('follows the L: a corner cut has walls of its own and no floor', () => {
    const cut = { width: 8, height: 6, cutout: { corner: 'ne' as const, width: 2, depth: 2 } };
    expect(planSampleTarget({}, cut, { x: 3.5, z: -2.5 })).toBeNull();
    expect(planSampleTarget({}, cut, { x: 2, z: -2.5 })?.kind).toBe('shell');
  });

  it('turns a scene pick into the side of the wall the viewer looked at', () => {
    const floor = layout.floors[0]!;
    expect(sceneSampleTarget({ kind: 'partition', wallId: 'w1', probe: { x: 0, z: -0.15 }, normal: { x: 0, z: -1 }, storey: 0 }, floor, building)).toEqual({ kind: 'partition', wallId: 'w1', side: 'b' });
    expect(sceneSampleTarget({ kind: 'partition', wallId: 'w1', probe: { x: 0, z: 0.15 }, normal: { x: 0, z: 1 }, storey: 0 }, floor, building)).toEqual({ kind: 'partition', wallId: 'w1', side: 'a' });
    // The top and the ends are painted in side 'a', whichever side the viewer stands on.
    expect(sceneSampleTarget({ kind: 'partition', wallId: 'w1', probe: { x: 0, z: -0.01 }, normal: { x: 0, z: 0 }, storey: 0 }, floor, building)).toEqual({ kind: 'partition', wallId: 'w1', side: 'a' });
    expect(sceneSampleTarget({ kind: 'partition', wallId: 'w1', probe: { x: 1.15, z: -0.01 }, normal: { x: 1, z: 0 }, storey: 0 }, floor, building)).toEqual({ kind: 'partition', wallId: 'w1', side: 'a' });
    expect(sceneSampleTarget({ kind: 'partition', wallId: 'nope', probe: { x: 0, z: 0.15 }, normal: { x: 0, z: 1 }, storey: 0 }, floor, building)).toBeNull();
    expect(sceneSampleTarget({ kind: 'shell', side: 'south', probe: { x: 0, z: 3.15 }, storey: 0 }, floor, building)).toEqual({ kind: 'shell', side: 'south', outside: true });
    expect(sceneSampleTarget({ kind: 'shell', side: 'south', probe: { x: 0, z: 2.85 }, storey: 0 }, floor, building)).toEqual({ kind: 'shell', side: 'south', outside: false });
    expect(pickStorey({ kind: 'floor', at: { x: 0, z: 0 }, storey: 1 }, 0)).toBe(1);
    expect(pickStorey({ kind: 'floor', at: { x: 0, z: 0 }, storey: null }, 2)).toBe(2);
    expect(sceneSampleTarget({ kind: 'floor', at: { x: 1, z: 2 }, storey: 0 }, floor, building)).toEqual({ kind: 'floor', at: { x: 1, z: 2 } });
    expect(pickStorey({ kind: 'item', itemId: 'x' }, 3)).toBe(3);
  });

  it("reads the floor under a zone in the zone's own finish, the topmost one", () => {
    const zoned = makeFloor({
      floorColor: '#111111',
      zones: [
        { id: 'z1', name: 'Kitchen', x: -2, z: -2, w: 4, d: 4, color: '#ff0000', floorColor: '#222222' },
        { id: 'z2', name: 'Nook', x: 0, z: 0, w: 1, d: 1, color: '#00ff00', floorColor: '#333333' },
        // A pattern of its own, no colour: the storey's colour shows.
        { id: 'z3', name: 'Hall', x: 2.5, z: 2.5, w: 1, d: 1, color: '#0000ff', floorPattern: 'tile' },
        // No finish at all: not laid on the floor.
        { id: 'z4', name: 'Bare', x: -3.5, z: -3.5, w: 1, d: 1, color: '#0000ff', floorColor: '' },
      ],
    });
    expect(floorColourAt(zoned, { x: -1, z: -1 })).toBe('#222222');
    expect(floorColourAt(zoned, { x: 0.5, z: 0.5 })).toBe('#333333');
    expect(floorColourAt(zoned, { x: 3, z: 3 })).toBe('#111111');
    expect(floorColourAt(zoned, { x: -3, z: -3 })).toBe('#111111');
    expect(floorColourAt(zoned, { x: 3, z: -3 })).toBe('#111111');
  });
});
