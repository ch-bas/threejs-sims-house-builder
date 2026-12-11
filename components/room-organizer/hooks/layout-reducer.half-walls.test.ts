import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { layoutToDxf } from '../lib/plan-export/dxf';
import { layoutToSvg } from '../lib/plan-export/svg';
import { floorRooms } from '../lib/room-detect';
import { parseStoredLayout } from '../lib/schema';
import { layoutReducer, type LayoutState } from './layout-reducer';
import type { InteriorWall } from '../lib/types';

const wall = (id: string, x1: number, z1: number, x2: number, z2: number): InteriorWall => ({ id, x1, z1, x2, z2 });
/** A divider across an 8 × 8 house, and a 2 m stub. */
const walls = [wall('d', 0, -4, 0, 4), wall('stub', -3, 2, -1, 2)];

function stateWith(items = makeFloor().items): LayoutState {
  return { layout: makeLayout({ floors: [makeFloor({ interiorWalls: walls, items })] }), activeFloorIndex: 0 };
}

const wallOf = (state: LayoutState, id: string) => state.layout.floors[0]!.interiorWalls!.find((each) => each.id === id)!;

describe('setInteriorWallHeight (#1178)', () => {
  it('sets a half wall and back to full, touching only that wall', () => {
    const start = stateWith();
    const half = layoutReducer(start, { type: 'setInteriorWallHeight', id: 'd', height: 1.1 });
    expect(wallOf(half, 'd').height).toBe(1.1);
    expect(wallOf(half, 'stub')).toBe(wallOf(start, 'stub'));
    const full = layoutReducer(half, { type: 'setInteriorWallHeight', id: 'd', height: null });
    expect(wallOf(full, 'd')).toEqual(walls[0]);
  });

  it('returns the same state for a no-op or a refusal', () => {
    const start = stateWith();
    expect(layoutReducer(start, { type: 'setInteriorWallHeight', id: 'd', height: null })).toBe(start);
    expect(layoutReducer(start, { type: 'setInteriorWallHeight', id: 'missing', height: 1 })).toBe(start);
    const door = makeItem({ id: 'door', type: 'door', name: 'Door', width: 0.9, depth: 0.1, height: 2.05, position: { x: 0, z: 1 }, rotation: -Math.PI / 2 });
    const withDoor = stateWith([door]);
    expect(layoutReducer(withDoor, { type: 'setInteriorWallHeight', id: 'd', height: 1.1 })).toBe(withDoor);
  });

  it('opens the two rooms into one, keeping a room zone whole and loadable', () => {
    const outline = [{ x: 0, z: -4 }, { x: 4, z: -4 }, { x: 4, z: 4 }, { x: 0, z: 4 }];
    const zone = { id: 'z', name: 'Kitchen', color: '#ffcc00', x: 0, z: -4, w: 4, d: 8, outline };
    const start: LayoutState = {
      layout: makeLayout({ floors: [makeFloor({ interiorWalls: [walls[0]!], zones: [zone] })] }),
      activeFloorIndex: 0,
    };
    expect(floorRooms(start.layout, 0)).toHaveLength(2);
    const half = layoutReducer(start, { type: 'setInteriorWallHeight', id: 'd', height: 1.1 });
    expect(floorRooms(half.layout, 0)).toHaveLength(1);
    // Like taking a wall down: the name keeps its shape rather than flooding the storey.
    expect(half.layout.floors[0]!.zones).toEqual([zone]);
    expect(parseStoredLayout(JSON.parse(JSON.stringify(half.layout)))).not.toBeNull();
  });

  it('survives a save and reload', () => {
    const half = layoutReducer(stateWith(), { type: 'setInteriorWallHeight', id: 'd', height: 0.9 });
    const loaded = parseStoredLayout(JSON.parse(JSON.stringify(half.layout)));
    expect(loaded?.floors[0]?.interiorWalls?.find((each) => each.id === 'd')?.height).toBe(0.9);
  });
});

describe('half walls in the exports (#1178)', () => {
  const half = layoutReducer(stateWith(), { type: 'setInteriorWallHeight', id: 'd', height: 1.1 });
  const floor = half.layout.floors[0]!;

  it('the SVG draws a half wall in its own style, full walls as before', () => {
    const svg = layoutToSvg(half.layout, floor);
    expect(svg.match(/class="half-wall"/g)).toHaveLength(1);
    expect(svg.match(/class="interior-wall"/g)).toHaveLength(1);
    expect(svg).toContain('stroke-dasharray="4 3"');
    expect(layoutToSvg(stateWith().layout, stateWith().layout.floors[0]!)).not.toContain('half-wall');
  });

  it('the DXF draws a half wall dashed on the INTERIOR layer', () => {
    const dxf = layoutToDxf(half.layout, floor);
    const lines = dxf.split('\nLINE\n').slice(1).filter((entity) => entity.includes('\nINTERIOR\n'));
    expect(lines).toHaveLength(2);
    expect(lines.filter((entity) => entity.includes('\nDASHED\n'))).toHaveLength(1);
  });
});
