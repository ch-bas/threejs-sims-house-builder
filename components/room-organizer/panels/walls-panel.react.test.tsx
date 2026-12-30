// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RoomEditorProvider, type RoomEditorContextValue } from '../contexts/room-editor-context';
import { layoutReducer } from '../hooks/layout-reducer';
import { makeFloor, makeLayout } from '../lib/__testfixtures__/fixtures';
import { outsideColor } from '../lib/facade';
import { WallsPanel } from './walls-panel';
import type { FloorLayout, WallId } from '../lib/types';

function setup(floor: FloorLayout) {
  const actions = { setWallColor: vi.fn(), setFloorPattern: vi.fn(), setWallPattern: vi.fn() };
  const layout = makeLayout({ floors: [floor] });
  const value = { layout, activeFloor: floor, activeFloorIndex: 0, actions } as unknown as RoomEditorContextValue;
  render(
    <RoomEditorProvider value={value}>
      <WallsPanel />
    </RoomEditorProvider>
  );
  return { actions, layout };
}

const input = (name: string): HTMLInputElement => screen.getByLabelText(name);

describe('WallsPanel wall colours', () => {
  afterEach(cleanup);

  it('shows the colour an unpainted wall really has, and a painted wall its own', () => {
    setup(makeFloor({ wallColors: { north: '#224466' } }));
    expect(input('North wall').value).toBe('#224466');
    for (const [name, wall] of [['South wall', 'south'], ['East wall', 'east'], ['West wall', 'west']] as const) {
      expect(input(name).value).toBe(outsideColor({}, wall));
    }
    expect(input('South wall').value).toBe('#e8dcc4');
  });

  it('the shown colour of an unpainted wall, picked again, is no edit', () => {
    const { actions, layout } = setup(makeFloor());
    const state = { layout, activeFloorIndex: 0 };
    for (const [name, wall] of [['North wall', 'north'], ['South wall', 'south'], ['East wall', 'east'], ['West wall', 'west']] as [string, WallId][]) {
      const shown = input(name).value;
      expect(layoutReducer(state, { type: 'setWallColor', wall, color: shown })).toBe(state);
      fireEvent.change(input(name), { target: { value: '#123456' } });
      expect(actions.setWallColor).toHaveBeenLastCalledWith(wall, '#123456');
    }
  });
});
