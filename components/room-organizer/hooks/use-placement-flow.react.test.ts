// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeCatalogItem, makeFloor, makeLayout } from '../lib/__testfixtures__/fixtures';
import { usePlacementFlow, type UsePlacementFlowOptions } from './use-placement-flow';
import type { UseItemPlacementParams } from './use-item-placement';
import type { UseKeyboardPlacementParams } from './use-keyboard-placement';
import type { CatalogItem } from '../lib/types';

const mocks = vi.hoisted(() => ({
  placement: null as unknown,
  keyboard: null as unknown,
  ghost: null as unknown,
  placeCatalogItem: vi.fn(() => 'new-1'),
  placeRun: vi.fn(() => 'run-1'),
  adoptDeferredPlacement: vi.fn(() => true),
}));

vi.mock('./use-item-placement', () => ({
  useItemPlacement: (params: unknown) => {
    mocks.placement = params;
    return {
      snapPosition: (_id: string, x: number, z: number) => ({ x, z }),
      lastSnapWall: () => null,
      getDragPlaneY: () => 0,
      snapCatalogPlacement: vi.fn(),
      placeCatalogItem: mocks.placeCatalogItem,
      placeRun: mocks.placeRun,
    };
  },
}));

vi.mock('./use-keyboard-placement', () => ({
  useKeyboardPlacement: (params: unknown) => {
    mocks.keyboard = params;
    return {
      placingId: null,
      placeCatalogItem: vi.fn(),
      confirmPlacement: vi.fn(),
      cancelPlacement: vi.fn(),
      ghost: mocks.ghost,
      endGhost: vi.fn(),
      adoptDeferredPlacement: mocks.adoptDeferredPlacement,
    };
  },
}));

const placementParams = () => mocks.placement as UseItemPlacementParams;
const keyboardParams = () => mocks.keyboard as UseKeyboardPlacementParams;

function setup(overrides: Partial<UsePlacementFlowOptions> = {}) {
  const floor = makeFloor();
  const options: UsePlacementFlowOptions = {
    layout: makeLayout({ floors: [floor] }),
    activeFloor: floor,
    activeFloorY: 0,
    actions: {} as UsePlacementFlowOptions['actions'],
    view: { snapToGrid: false, snapToWall: false, snapToItems: false, hapticsEnabled: false },
    allSelectedIds: new Set(),
    frontGap: null,
    history: { commitNow: vi.fn(), truncateTo: vi.fn() },
    commitHistoryNow: vi.fn(),
    chimePlacement: vi.fn((id: string) => id),
    refuseOverBudget: vi.fn(() => false),
    refuseOpening: vi.fn(),
    exploring: false,
    selectedItemId: null,
    selectOnly: vi.fn(),
    setSelectedItemId: vi.fn(),
    setExtraSelectedIds: vi.fn(),
    setSidebarCollapsed: vi.fn(),
    handleDragStart: vi.fn(),
    handleDrag: vi.fn(),
    ...overrides,
  };
  const hook = renderHook((props: UsePlacementFlowOptions) => usePlacementFlow(props), { initialProps: options });
  return { ...hook, options };
}

describe('usePlacementFlow', () => {
  beforeEach(() => {
    mocks.ghost = null;
    mocks.placeCatalogItem.mockClear();
    mocks.adoptDeferredPlacement.mockClear();
  });

  it('drops drag starts and moves in EXPLORE', () => {
    const { result, options, rerender } = setup({ exploring: true });
    result.current.startItemDrag('a');
    result.current.guardedDrag('a', 1, 1);
    expect(options.handleDragStart).not.toHaveBeenCalled();
    expect(options.handleDrag).not.toHaveBeenCalled();
    rerender({ ...options, exploring: false });
    result.current.startItemDrag('a');
    result.current.guardedDrag('a', 1, 1);
    expect(options.handleDragStart).toHaveBeenCalledWith('a');
    expect(options.handleDrag).toHaveBeenCalledWith('a', 1, 1, undefined);
  });

  it('a catalogue add is one undo step and one cue, and the keyboard places through it', () => {
    const { result, options } = setup();
    const item = makeCatalogItem();
    expect(result.current.placeDiscrete(item)).toBe('new-1');
    expect(options.commitHistoryNow).toHaveBeenCalledTimes(1);
    expect(options.chimePlacement).toHaveBeenCalledWith('new-1');
    expect(keyboardParams().placeCatalogItem).toBe(result.current.placeDiscrete);
  });

  it('a laid run is selected whole', () => {
    const { result, options } = setup();
    result.current.selectRun(['a', 'b', 'c']);
    expect(options.setSelectedItemId).toHaveBeenCalledWith('a');
    expect(options.setExtraSelectedIds).toHaveBeenCalledWith(new Set(['b', 'c']));
  });

  it('a soft-budget yes selects the item and starts its keyboard session', () => {
    const { options } = setup();
    const item: CatalogItem = makeCatalogItem();
    placementParams().onPlacedAfterConfirm?.('late-1', item);
    expect(options.chimePlacement).toHaveBeenCalledWith('late-1');
    expect(options.selectOnly).toHaveBeenCalledWith('late-1');
    expect(mocks.adoptDeferredPlacement).toHaveBeenCalledWith('late-1', item);
  });

  it('a soft-budget yes selects nothing while a ghost stays in hand, and nothing on a no', () => {
    mocks.ghost = makeCatalogItem();
    const { options } = setup();
    placementParams().onPlacedAfterConfirm?.('late-1', makeCatalogItem());
    placementParams().onRunPlacedAfterConfirm?.(['r1', 'r2']);
    expect(options.chimePlacement).toHaveBeenCalledTimes(2);
    expect(options.selectOnly).not.toHaveBeenCalled();
    expect(options.setSelectedItemId).not.toHaveBeenCalled();
    mocks.ghost = null;
    const declined = setup({ chimePlacement: vi.fn(() => '') });
    placementParams().onPlacedAfterConfirm?.('', makeCatalogItem());
    expect(declined.options.selectOnly).not.toHaveBeenCalled();
  });

  it('a run agreed to late is selected whole', () => {
    const { options } = setup();
    placementParams().onRunPlacedAfterConfirm?.(['r1', 'r2']);
    expect(options.setSelectedItemId).toHaveBeenCalledWith('r1');
    expect(options.setExtraSelectedIds).toHaveBeenCalledWith(new Set(['r2']));
  });

  it('picking a ghost up folds the drawer away', () => {
    const { options } = setup();
    keyboardParams().onGhostPickUp?.();
    expect(options.setSidebarCollapsed).toHaveBeenCalledWith(true);
  });
});
