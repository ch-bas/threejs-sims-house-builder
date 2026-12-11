import { describe, expect, it } from 'vitest';
import { makeFloor, makeLayout } from '../lib/__testfixtures__/fixtures';
import { describeLayoutChange } from '../lib/history-label';
import { MAX_NOTES_PER_FLOOR } from '../lib/plan-notes';
import { layoutReducer, type LayoutState } from './layout-reducer';
import type { PlanNote } from '../lib/types';

const note = (id: string, x = 0, z = 0, text = 'check socket height'): PlanNote => ({ id, x, z, text });

function state(notes?: PlanNote[]): LayoutState {
  return {
    layout: makeLayout({ width: 10, height: 8, roof: { style: 'flat', color: '#555555' }, floors: [makeFloor({ ...(notes ? { notes } : {}) }), makeFloor({ id: 'upper', name: 'Upper' })] }),
    activeFloorIndex: 0,
  };
}

describe('plan notes in the reducer (#1181)', () => {
  it('adds on the active floor only, edits, moves and removes', () => {
    const added = layoutReducer(state(), { type: 'addNote', note: note('n1', 1, 1, '  paint:\nsage ') });
    expect(added.layout.floors[0]!.notes).toEqual([note('n1', 1, 1, 'paint: sage')]);
    expect(added.layout.floors[1]!.notes).toBeUndefined();
    const edited = layoutReducer(added, { type: 'updateNote', id: 'n1', patch: { text: 'paint: grey' } });
    expect(edited.layout.floors[0]!.notes![0]!.text).toBe('paint: grey');
    const moved = layoutReducer(edited, { type: 'updateNote', id: 'n1', patch: { x: -2, z: 3 } });
    expect(moved.layout.floors[0]!.notes![0]).toEqual(note('n1', -2, 3, 'paint: grey'));
    const removed = layoutReducer(moved, { type: 'removeNote', id: 'n1' });
    expect('notes' in removed.layout.floors[0]!).toBe(false);
  });

  it.each([
    ['empty text', note('n9', 0, 0, '   ')],
    ['an anchor outside the walls', note('n9', 6, 0)],
    ['a NaN anchor', note('n9', Number.NaN, 0)],
    ['an id already there', note('n1', 1, 1)],
  ])('returns the same state for %s', (_name, refused) => {
    const before = state([note('n1')]);
    expect(layoutReducer(before, { type: 'addNote', note: refused })).toBe(before);
  });

  it('returns the same state past the cap, for an unknown id, a blank edit, a move outside and no change', () => {
    const full = state(Array.from({ length: MAX_NOTES_PER_FLOOR }, (_, index) => note(`n${index}`)));
    expect(layoutReducer(full, { type: 'addNote', note: note('extra') })).toBe(full);
    const before = state([note('n1')]);
    expect(layoutReducer(before, { type: 'removeNote', id: 'nope' })).toBe(before);
    expect(layoutReducer(before, { type: 'updateNote', id: 'nope', patch: { text: 'x' } })).toBe(before);
    expect(layoutReducer(before, { type: 'updateNote', id: 'n1', patch: { text: ' ' } })).toBe(before);
    expect(layoutReducer(before, { type: 'updateNote', id: 'n1', patch: { x: 20 } })).toBe(before);
    expect(layoutReducer(before, { type: 'updateNote', id: 'n1', patch: { text: 'check socket height', x: 0 } })).toBe(before);
  });

  it('brings notes inside in the same step as a resize or a corner cut', () => {
    const before = state([note('in', 1, 1), note('edge', 4.5, -3.5)]);
    const narrower = layoutReducer(before, { type: 'setWidth', width: 8 });
    expect(narrower.layout.floors[0]!.notes).toEqual([note('in', 1, 1), note('edge', 4, -3.5)]);
    const cut = layoutReducer(before, { type: 'setCutout', cutout: { corner: 'ne', width: 3, depth: 2 } });
    const edge = cut.layout.floors[0]!.notes![1]!;
    expect(edge.x <= 2 || edge.z >= -2).toBe(true);
    // A resize that leaves every note inside keeps the list as it was.
    const deeper = layoutReducer(before, { type: 'setHeight', height: 9 });
    expect(deeper.layout.floors[0]!.notes).toBe(before.layout.floors[0]!.notes);
  });

  it('gives a duplicated storey fresh note ids', () => {
    const before = state([note('n1')]);
    const copied = layoutReducer(before, { type: 'duplicateFloor', sourceIndex: 0, newId: 'copy', idSuffix: 'x' });
    const copy = copied.layout.floors.find((floor) => floor.id === 'copy');
    expect(copy?.notes).toEqual([{ ...note('n1'), id: 'note-x-0' }]);
  });

  it('labels the undo step', () => {
    const before = state();
    const after = layoutReducer(before, { type: 'addNote', note: note('n1') });
    expect(describeLayoutChange(before.layout, after.layout)).toContain('plan note');
  });
});
