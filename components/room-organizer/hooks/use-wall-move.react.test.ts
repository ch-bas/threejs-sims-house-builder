// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeFloor, makeLayout } from '../lib/__testfixtures__/fixtures';
import { paintWallGhosts, useWallMove, type UseWallMoveOptions } from './use-wall-move';
import type { UseWallEditParams } from './use-wall-edit';

const captured = vi.hoisted(() => ({ params: null as unknown }));

vi.mock('./use-wall-edit', () => ({
  useWallEdit: (params: unknown) => {
    captured.params = params;
    return { grabWall: vi.fn(), wallMovePreview: () => null, isHoldingWall: () => false, cancelWallHold: () => false };
  },
}));

const params = () => captured.params as UseWallEditParams;

function setup(overrides: Partial<UseWallMoveOptions> = {}) {
  const floor = makeFloor();
  const options: UseWallMoveOptions = {
    enabled: true,
    pressDrags: true,
    layout: makeLayout({ floors: [floor] }),
    activeFloor: floor,
    activeFloorIndex: 0,
    selectedWall: { id: 'w1', kind: 'interior' },
    actions: { updateInteriorWalls: vi.fn() },
    commitStepRef: { current: vi.fn() },
    playCue: vi.fn(),
    onRefused: vi.fn(),
    ...overrides,
  };
  const hook = renderHook((props: UseWallMoveOptions) => useWallMove(props), { initialProps: options });
  return { ...hook, options };
}

describe('useWallMove', () => {
  it('moves only a selected partition', () => {
    const { result, rerender, options } = setup();
    expect(result.current.interiorSelectedWallId).toBe('w1');
    expect(params().selectedWallId).toBe('w1');
    rerender({ ...options, selectedWall: { id: 'north', kind: 'exterior' } });
    expect(result.current.interiorSelectedWallId).toBeNull();
    expect(params().selectedWallId).toBeNull();
  });

  it('a move is its own undo step, with one place cue', () => {
    const { options } = setup();
    const patches = [{ id: 'w1', x1: 0, z1: 0, x2: 1, z2: 0 }] as unknown as Parameters<UseWallEditParams['onMove']>[0];
    params().onMove(patches);
    expect(options.commitStepRef.current).toHaveBeenCalledTimes(1);
    expect(options.actions.updateInteriorWalls).toHaveBeenCalledWith(patches);
    expect(options.playCue).toHaveBeenCalledWith('place');
  });

  it('hands the gesture the ghosts ref it returns', () => {
    const { result } = setup();
    expect(params().ghostsRef).toBe(result.current.ghostsRef);
  });
});

describe('paintWallGhosts', () => {
  it('does nothing before the scene exists', () => {
    const invalidate = vi.fn();
    paintWallGhosts(null, { threeModuleRef: { current: null }, sceneRef: { current: null }, invalidate, floorY: 0, floor: makeFloor() });
    expect(invalidate).not.toHaveBeenCalled();
  });
});
