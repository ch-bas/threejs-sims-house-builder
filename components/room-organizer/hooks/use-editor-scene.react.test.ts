// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFloor } from '../lib/__testfixtures__/fixtures';
import { useEditorScene, type UseEditorSceneOptions } from './use-editor-scene';
import type { UseThreeSceneOptions } from './use-three-scene';

const seen = vi.hoisted(() => ({ options: null as unknown, worker: vi.fn(), visit: vi.fn(), ready: false }));

vi.mock('./use-three-scene', () => ({
  useThreeScene: (options: unknown) => {
    seen.options = options;
    return { isReady: seen.ready, shadersWarming: false };
  },
}));
vi.mock('./use-service-worker', () => ({ useServiceWorker: seen.worker }));
vi.mock('./use-visit-count', () => ({ useVisitCount: seen.visit }));

const passed = () => seen.options as UseThreeSceneOptions;

function setup(overrides: Partial<UseEditorSceneOptions> = {}) {
  const options: UseEditorSceneOptions = {
    canvasRef: { current: null },
    walkthroughActive: false,
    onItemSelect: vi.fn(),
    onItemDrag: vi.fn(),
    snapPosition: (_id: string, x: number, z: number) => ({ x, z }),
    exploring: false,
    history: { holdGesture: vi.fn(), releaseGesture: vi.fn() },
    rotateItemBy: vi.fn(),
    walkerCards: { select: vi.fn(), close: vi.fn() },
    activeFloor: makeFloor({ interiorWalls: [{ id: 'w1', x1: -1, z1: 0, x2: 1, z2: 0 }] as never }),
    setSelectedWall: vi.fn(),
    drawWallMode: false,
    onFloorPointerMove: vi.fn(),
    ...overrides,
  };
  renderHook(() => useEditorScene(options));
  return options;
}

describe('useEditorScene', () => {
  beforeEach(() => {
    seen.worker.mockClear();
    seen.visit.mockClear();
    seen.ready = false;
  });

  it('presses select only in EXPLORE, where a wall press opens nothing', () => {
    const options = setup({ exploring: true });
    expect(passed().selectOnly).toBe(true);
    passed().onWallSelect?.({ wallId: 'w1', kind: 'interior', from: { x: 0, z: 1 } });
    expect(options.setSelectedWall).not.toHaveBeenCalled();
  });

  it('a wall press selects the wall, a partition with the face pressed', () => {
    const options = setup();
    passed().onWallSelect?.({ wallId: 'north', kind: 'exterior', from: { x: 0, z: 1 } });
    expect(options.setSelectedWall).toHaveBeenLastCalledWith({ id: 'north', kind: 'exterior' });
    passed().onWallSelect?.({ wallId: 'w1', kind: 'interior', from: { x: 0, z: 1 } });
    expect(options.setSelectedWall).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'w1', kind: 'interior', side: expect.any(String) }));
  });

  it('a twist is one held gesture', () => {
    const options = setup();
    passed().onItemTwistStart?.('a');
    passed().onItemTwist?.('a', 0.1, true);
    passed().onItemTwistEnd?.('a', true);
    expect(options.history.holdGesture).toHaveBeenCalled();
    expect(options.rotateItemBy).toHaveBeenCalledWith('a', 0.1, true);
    expect(options.history.releaseGesture).toHaveBeenCalledWith(true);
  });

  it('a walker tap opens its card, a tap on empty floor closes it', () => {
    const options = setup();
    passed().onWalkerTap?.(3, { x: 1, y: 2 });
    expect(options.walkerCards.select).toHaveBeenCalledWith(3, { x: 1, y: 2 });
    passed().onWalkerTap?.(null, { x: 0, y: 0 });
    expect(options.walkerCards.close).toHaveBeenCalled();
  });

  it('tracks the floor pointer only while the wall tool is on', () => {
    setup();
    expect(passed().onFloorPointerMove).toBeUndefined();
    const options = setup({ drawWallMode: true });
    expect(passed().onFloorPointerMove).toBe(options.onFloorPointerMove);
  });

  it('starts the offline worker and the visit count once the first frame is up', () => {
    setup();
    expect(seen.worker).toHaveBeenLastCalledWith(false);
    seen.ready = true;
    setup();
    expect(seen.worker).toHaveBeenLastCalledWith(true);
    expect(seen.visit).toHaveBeenLastCalledWith(true);
  });
});
