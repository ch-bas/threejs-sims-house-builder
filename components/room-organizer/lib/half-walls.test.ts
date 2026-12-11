import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { collisionReason } from './geometry';
import {
  HALF_WALL_DEFAULT_HEIGHT,
  HALF_WALL_MAX_HEIGHT,
  HALF_WALL_MIN_HEIGHT,
  decorAboveHalfWall,
  isHalfWallHeight,
  partitionHeight,
  splitsRooms,
  withWallHeight,
} from './half-walls';
import { settleWallMountedItem, snapOpeningToWall, wallItemTop } from './opening-snap';
import { detectRooms } from './room-detect';
import { parseStoredLayout } from './schema';
import { ENTRANCE_WALL_ID } from './street';
import { buildWalkColliders } from './walk-collision';
import { planWallHeight } from './wall-edit';
import type { InteriorWall } from './types';

const wall = (id: string, x1: number, z1: number, x2: number, z2: number, extra: Partial<InteriorWall> = {}): InteriorWall => ({ id, x1, z1, x2, z2, ...extra });
const CONTEXT = { roomWidth: 10, roomDepth: 8, porch: null };
/** A closed 4 × 3 room; 'e' runs north–south at x = 2. */
const room = [wall('n', -2, -1, 2, -1), wall('e', 2, -1, 2, 2), wall('s', 2, 2, -2, 2), wall('w', -2, 2, -2, -1)];
const door = makeItem({ id: 'door', type: 'door', name: 'Door', width: 0.9, depth: 0.1, height: 2.05, position: { x: 2, z: 0.5 }, rotation: -Math.PI / 2 });
const painting = makeItem({ id: 'pic', type: 'painting', name: 'Painting', width: 0.8, depth: 0.05, height: 0.6, position: { x: 1.9, z: 0.5 }, rotation: -Math.PI / 2 });

describe('the stored height (#1178)', () => {
  it('accepts the half-wall range only', () => {
    expect(isHalfWallHeight(HALF_WALL_DEFAULT_HEIGHT)).toBe(true);
    expect(isHalfWallHeight(HALF_WALL_MIN_HEIGHT)).toBe(true);
    expect(isHalfWallHeight(HALF_WALL_MAX_HEIGHT)).toBe(true);
    for (const bad of [0, 0.29, 2.01, Number.NaN, Infinity, '1.1', null]) expect(isHalfWallHeight(bad)).toBe(false);
  });

  it('is set and cleared spreading the wall, so every finish survives', () => {
    const painted = wall('a', 0, 0, 2, 0, { color: '#111111', colorB: '#222222', pattern: 'brick', image: { ref: 'img', w: 0.6, h: 0.6 } });
    const half = withWallHeight(painted, 1.1);
    expect(half).toEqual({ ...painted, height: 1.1 });
    const full = withWallHeight(half, null);
    expect(full).toEqual(painted);
    expect('height' in full).toBe(false);
  });

  it('returns the same wall when nothing changes, and clamps out-of-range heights', () => {
    const plain = wall('a', 0, 0, 2, 0);
    expect(withWallHeight(plain, null)).toBe(plain);
    const half = withWallHeight(plain, 1.2);
    expect(withWallHeight(half, 1.2)).toBe(half);
    expect(withWallHeight(plain, 9).height).toBe(HALF_WALL_MAX_HEIGHT);
    expect(withWallHeight(plain, 0.01).height).toBe(HALF_WALL_MIN_HEIGHT);
  });

  it('is built at its own height, never above the storey’s partitions', () => {
    expect(partitionHeight({}, 2.6)).toBe(2.6);
    expect(partitionHeight({ height: 1.1 }, 2.6)).toBe(1.1);
    expect(partitionHeight({ height: 2 }, 1.4)).toBe(1.4);
  });
});

describe('saves (#1178)', () => {
  const withWalls = (walls: unknown[]) => ({ ...makeLayout({ floors: [makeFloor()] }), floors: [{ ...makeFloor(), interiorWalls: walls }] });

  it('keeps a half wall’s height through a load', () => {
    const loaded = parseStoredLayout(withWalls([wall('a', 0, 0, 2, 0, { height: 1.1 })]));
    expect(loaded?.floors[0]?.interiorWalls?.[0]?.height).toBe(1.1);
  });

  it('loads an old save unchanged: no height key appears', () => {
    const loaded = parseStoredLayout(withWalls([wall('a', 0, 0, 2, 0)]));
    expect(loaded?.floors[0]?.interiorWalls?.[0]).toEqual(wall('a', 0, 0, 2, 0));
  });

  it('loads a wall with an out-of-range height at full height', () => {
    const loaded = parseStoredLayout(withWalls([wall('a', 0, 0, 2, 0, { height: 40 })]));
    expect(loaded?.floors[0]?.interiorWalls?.[0]).toEqual(wall('a', 0, 0, 2, 0));
  });

  it('refuses a height that is not a number', () => {
    expect(parseStoredLayout(withWalls([{ ...wall('a', 0, 0, 2, 0), height: 'low' }]))).toBeNull();
  });
});

describe('rooms (#1178)', () => {
  const outline = [{ x: -5, z: -4 }, { x: 5, z: -4 }, { x: 5, z: 4 }, { x: -5, z: 4 }];
  const divider = (height?: number) => wall('d', 0, -4, 0, 4, height === undefined ? {} : { height });

  it('a full partition splits the floor in two', () => {
    expect(detectRooms([divider()], outline, [])).toHaveLength(2);
  });

  it('a half wall you see over leaves one room', () => {
    expect(splitsRooms({ height: 1.1 })).toBe(false);
    expect(detectRooms([divider(1.1)], outline, [])).toHaveLength(1);
  });

  it('a tall half wall still splits', () => {
    expect(splitsRooms({ height: 1.8 })).toBe(true);
    expect(detectRooms([divider(1.8)], outline, [])).toHaveLength(2);
  });
});

describe('doors and windows on a half wall (#1178)', () => {
  it('reads an item’s top from the floor', () => {
    expect(wallItemTop({ type: 'door', height: 2.05 })).toBe(2.05);
    expect(wallItemTop({ type: 'window', height: 1.2, sillHeight: 0.9 })).toBeCloseTo(2.1, 9);
  });

  it('a door never seats on a half wall lower than it: it takes the next wall', () => {
    const walls = [wall('low', -3, 0, 3, 0, { height: 1.1 })];
    const at = { position: { x: 0, z: 0.1 }, itemWidth: 0.9, roomWidth: 10, roomDepth: 8, interiorWalls: walls };
    expect(snapOpeningToWall(at).wallKind).toBe('interior');
    expect(snapOpeningToWall({ ...at, itemTop: 2.05 }).wallKind).toBe('exterior');
    const settled = settleWallMountedItem({ ...door, rotation: 0 }, { x: 0, z: 0.1 }, 10, 8, walls);
    expect(Math.abs(settled!.position.z)).toBeGreaterThan(1);
  });

  it('a wall fitting low enough seats on a half wall', () => {
    const walls = [wall('low', -3, 0, 3, 0, { height: 1.1 })];
    const socket = makeItem({ id: 'socket', type: 'socket', width: 0.08, depth: 0.02, height: 0.08, position: { x: 0, z: 0.2 } });
    const settled = settleWallMountedItem(socket, { x: 0, z: 0.2 }, 10, 8, walls);
    expect(Math.abs(settled!.position.z)).toBeLessThan(0.2);
  });
});

describe('planWallHeight (#1178)', () => {
  it('lowers a bare wall and raises it back', () => {
    const floor = makeFloor({ interiorWalls: room });
    const lowered = planWallHeight(floor, 'e', 1.1, CONTEXT);
    expect(lowered && 'walls' in lowered && lowered.walls.find((each) => each.id === 'e')?.height).toBe(1.1);
    const half = makeFloor({ interiorWalls: (lowered as { walls: InteriorWall[] }).walls });
    const raised = planWallHeight(half, 'e', null, CONTEXT);
    expect(raised && 'walls' in raised && raised.walls).toEqual(room);
  });

  it('refuses a height under a door seated on the wall, naming it', () => {
    const floor = makeFloor({ interiorWalls: room, items: [door] });
    const plan = planWallHeight(floor, 'e', 1.1, CONTEXT);
    expect(plan && 'refusal' in plan && plan.refusal).toContain('Door');
    // Another wall is free to go half.
    expect(planWallHeight(floor, 'n', 1.1, CONTEXT)).not.toHaveProperty('refusal');
  });

  it('refuses a height the hung decor would rise above, and allows one it fits under', () => {
    const floor = makeFloor({ interiorWalls: room, items: [painting] });
    expect(planWallHeight(floor, 'e', 1.1, CONTEXT)).toHaveProperty('refusal');
    expect(planWallHeight(floor, 'e', HALF_WALL_MAX_HEIGHT, CONTEXT)).not.toHaveProperty('refusal');
  });

  it('never refuses a raise or going back to full', () => {
    const half = makeFloor({ interiorWalls: room.map((each) => (each.id === 'e' ? { ...each, height: 0.5 } : each)), items: [painting] });
    expect(planWallHeight(half, 'e', null, CONTEXT)).toHaveProperty('walls');
  });

  it('is a no-op for the same height, an unknown wall and the porch’s back wall', () => {
    const floor = makeFloor({ interiorWalls: [...room, wall(ENTRANCE_WALL_ID, -1, -4, 1, -4)] });
    expect(planWallHeight(floor, 'e', null, CONTEXT)).toBeNull();
    expect(planWallHeight(floor, 'nope', 1.1, CONTEXT)).toBeNull();
    expect(planWallHeight(floor, ENTRANCE_WALL_ID, 1.1, CONTEXT)).toBeNull();
  });
});

describe('decor on a half wall (#1178)', () => {
  const halfRoom = room.map((each) => (each.id === 'e' ? { ...each, height: 1.1 } : each));

  it('shows red when it rises above the half wall it hangs on', () => {
    expect(decorAboveHalfWall(painting, halfRoom, 3, 10, 8)?.id).toBe('e');
    expect(collisionReason(painting, [painting], 10, 8, { interiorWalls: halfRoom, storeyHeight: 3 })).toEqual({ kind: 'halfWall' });
  });

  it('stands clear on a full wall', () => {
    expect(decorAboveHalfWall(painting, room, 3, 10, 8)).toBeNull();
    expect(collisionReason(painting, [painting], 10, 8, { interiorWalls: room, storeyHeight: 3 })).toBeNull();
  });
});

describe('walking (#1178)', () => {
  it('a half wall still blocks the walker', () => {
    const colliders = buildWalkColliders([], [wall('low', -3, 0, 3, 0, { height: 0.5 })]);
    expect(colliders.filter((collider) => collider.wall)).toHaveLength(1);
  });
});
