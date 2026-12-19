import { describe, expect, it } from 'vitest';
import { type BuilderVisitConditions, builderVisitWanted, wallToVisit } from './builder-trigger';
import type { InteriorWall } from './types';

// #1207: when the builder comes.

const ALL_SET: BuilderVisitConditions = {
  ready: true,
  walkers: true,
  drawingWalls: true,
  plan: false,
  reducedMotion: false,
  photo: false,
  exploring: false,
  moveIn: false,
  peopleStage: 1,
};

describe('builderVisitWanted', () => {
  it('comes with the wall tool on in 3D, the walkers on and the first people file in', () => {
    expect(builderVisitWanted(ALL_SET)).toBe(true);
    expect(builderVisitWanted({ ...ALL_SET, peopleStage: 3 })).toBe(true);
  });

  it.each([
    ['the scene not up', { ready: false }],
    ['the walkers off', { walkers: false }],
    ['the wall tool off', { drawingWalls: false }],
    ['the 2D plan', { plan: true }],
    ['reduced motion', { reducedMotion: true }],
    ['photo mode', { photo: true }],
    ['EXPLORE or a tour', { exploring: true }],
    ['a move-in', { moveIn: true }],
    ['no people file yet', { peopleStage: 0 }],
  ] as const)('not with %s', (_, change) => {
    expect(builderVisitWanted({ ...ALL_SET, ...change })).toBe(false);
  });
});

const wall = (id: string): InteriorWall => ({ id, x1: 0, z1: 0, x2: 1, z2: 0 });

describe('wallToVisit', () => {
  it('brings no one for the walls there when the tool opens', () => {
    const first = wallToVisit(null, 'ground', [wall('a')], false);
    expect(first.wall).toBeNull();
    expect(first.left).toBe(false);
    expect([...first.seen.ids]).toEqual(['a']);
  });

  it('brings the builder to a drawn wall, the newest of a stamp', () => {
    const seen = wallToVisit(null, 'ground', [wall('a')], false).seen;
    expect(wallToVisit(seen, 'ground', [wall('a'), wall('b')], false).wall?.id).toBe('b');
    expect(wallToVisit(seen, 'ground', [wall('a'), wall('b'), wall('c'), wall('d')], false).wall?.id).toBe('d');
    // A wall removed: no one.
    expect(wallToVisit(seen, 'ground', [], false).wall).toBeNull();
  });

  it('not for walls a loaded house, an undo or a redo brings back (#1207 review)', () => {
    const seen = wallToVisit(null, 'ground', [wall('a')], false).seen;
    const redo = wallToVisit(seen, 'ground', [wall('a'), wall('b')], true);
    expect(redo.wall).toBeNull();
    // Seen again from there: the next drawn wall still brings them.
    expect(wallToVisit(redo.seen, 'ground', [wall('a'), wall('b'), wall('c')], false).wall?.id).toBe('c');
  });

  it('on another storey: no one, and the builder leaves', () => {
    const seen = wallToVisit(null, 'ground', [wall('a')], false).seen;
    const upstairs = wallToVisit(seen, 'first', [wall('x'), wall('y')], false);
    expect(upstairs.wall).toBeNull();
    expect(upstairs.left).toBe(true);
  });
});
