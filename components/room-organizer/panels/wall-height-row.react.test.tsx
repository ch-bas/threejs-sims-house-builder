// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RoomEditorProvider, type RoomEditorContextValue } from '../contexts/room-editor-context';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { ENTRANCE_WALL_ID } from '../lib/street';
import { WallHeightRow } from './wall-height-row';
import type { FloorLayout } from '../lib/types';

function setup(floor: FloorLayout, wallId = 'iw') {
  const actions = { setInteriorWallHeight: vi.fn() };
  const playCue = vi.fn();
  const value = { layout: makeLayout({ floors: [floor] }), activeFloor: floor, activeFloorIndex: 0, actions, playCue } as unknown as RoomEditorContextValue;
  render(
    <RoomEditorProvider value={value}>
      <WallHeightRow wallId={wallId} />
    </RoomEditorProvider>
  );
  return { actions, playCue };
}

const wall = { id: 'iw', x1: -2, z1: 0, x2: 2, z2: 0 };

describe('WallHeightRow (#1178)', () => {
  afterEach(cleanup);

  it('shows Full checked for a full wall, and Half sets the breakfast-bar height', () => {
    const { actions } = setup(makeFloor({ interiorWalls: [wall] }));
    expect(screen.getByRole('radio', { name: 'Full' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByRole('slider')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Half' }));
    expect(actions.setInteriorWallHeight).toHaveBeenCalledWith('iw', 1.1);
  });

  it('shows a half wall’s top on the slider, and Full takes it back', () => {
    const { actions } = setup(makeFloor({ interiorWalls: [{ ...wall, height: 0.9 }] }));
    expect(screen.getByRole('radio', { name: 'Half' }).getAttribute('aria-checked')).toBe('true');
    expect((screen.getByRole('slider') as HTMLInputElement).value).toBe('0.9');
    fireEvent.click(screen.getByRole('radio', { name: 'Full' }));
    expect(actions.setInteriorWallHeight).toHaveBeenCalledWith('iw', null);
  });

  it('refuses a height a door on the wall would rise above, with the cue', () => {
    const door = makeItem({ id: 'door', type: 'door', name: 'Door', width: 0.9, depth: 0.1, height: 2.05, position: { x: 0, z: 0 }, rotation: 0 });
    const { actions, playCue } = setup(makeFloor({ interiorWalls: [wall], items: [door] }));
    fireEvent.click(screen.getByRole('radio', { name: 'Half' }));
    expect(actions.setInteriorWallHeight).not.toHaveBeenCalled();
    expect(playCue).toHaveBeenCalledWith('refused');
  });

  it('on a low storey, stops the slider at its partitions and reads a wall over them as Full', () => {
    // A 2 m storey's partitions stand 1.6 m.
    setup(makeFloor({ height: 2, interiorWalls: [{ ...wall, height: 1.2 }] }));
    expect((screen.getByRole('slider') as HTMLInputElement).max).toBe('1.6');
    cleanup();
    setup(makeFloor({ height: 2, interiorWalls: [{ ...wall, height: 1.8 }] }));
    expect(screen.getByRole('radio', { name: 'Full' }).getAttribute('aria-checked')).toBe('true');
  });

  it('offers nothing for the porch’s back wall', () => {
    setup(makeFloor({ interiorWalls: [{ ...wall, id: ENTRANCE_WALL_ID }] }), ENTRANCE_WALL_ID);
    expect(screen.queryByRole('radio')).toBeNull();
  });
});
