// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { FURNITURE_CATALOG } from '../lib/constants';
import { dropCatalogItem, hoveredItem, useRoomEditorValue, walkHudFor, type CatalogDropOptions, type WalkHudSource } from './use-editor-chrome';
import type { RoomEditorContextValue } from '../contexts';

const SOFA_KEY = FURNITURE_CATALOG.find((entry) => entry.type === 'sofa')?.type ?? 'sofa';

function drop(overrides: Partial<CatalogDropOptions> = {}): CatalogDropOptions {
  return {
    exploring: false,
    view2D: false,
    clientToWorld2D: vi.fn(() => ({ x: 1, z: 2 })),
    worldPositionFromClient: vi.fn(() => ({ x: 3, z: 4 })),
    placeDiscrete: vi.fn(() => 'new-1'),
    selectOnly: vi.fn(),
    ...overrides,
  };
}

describe('dropCatalogItem', () => {
  it('places a dropped tile where it fell in 3D and selects it', () => {
    const options = drop();
    dropCatalogItem(10, 20, SOFA_KEY, options);
    expect(options.worldPositionFromClient).toHaveBeenCalledWith(10, 20);
    expect(options.placeDiscrete).toHaveBeenCalledWith(expect.objectContaining({ type: 'sofa' }), { x: 3, z: 4 });
    expect(options.selectOnly).toHaveBeenCalledWith('new-1');
  });

  it('reads the plan in 2D', () => {
    const options = drop({ view2D: true });
    dropCatalogItem(10, 20, SOFA_KEY, options);
    expect(options.placeDiscrete).toHaveBeenCalledWith(expect.anything(), { x: 1, z: 2 });
  });

  it('does nothing in EXPLORE, for an unknown key, or selects nothing on a refusal', () => {
    const exploring = drop({ exploring: true });
    dropCatalogItem(0, 0, SOFA_KEY, exploring);
    expect(exploring.placeDiscrete).not.toHaveBeenCalled();
    const unknown = drop();
    dropCatalogItem(0, 0, 'no-such-item', unknown);
    expect(unknown.placeDiscrete).not.toHaveBeenCalled();
    const refused = drop({ placeDiscrete: vi.fn(() => '') });
    dropCatalogItem(0, 0, SOFA_KEY, refused);
    expect(refused.selectOnly).not.toHaveBeenCalled();
  });
});

describe('walkHudFor', () => {
  const source: WalkHudSource = {
    walk: { locked: true, lockRefused: false, seatName: null, lamp: null, seated: false, setStick: vi.fn(), toggleSit: vi.fn() },
    floorName: 'Ground Floor',
    floorCount: 2,
    activeFloorIndex: 0,
    onExit: vi.fn(),
    onChangeFloor: vi.fn(),
    onAdvanceTime: vi.fn(),
  };

  it('is null unless walking', () => {
    expect(walkHudFor(false, source)).toBeNull();
  });

  it('offers the floor buttons by the storeys there are', () => {
    expect(walkHudFor(true, source)).toEqual(expect.objectContaining({ multiFloor: true, canFloorUp: true, canFloorDown: false, floorName: 'Ground Floor' }));
    expect(walkHudFor(true, { ...source, activeFloorIndex: 1 })).toEqual(expect.objectContaining({ canFloorUp: false, canFloorDown: true }));
  });
});

describe('hoveredItem', () => {
  it('finds the hovered item on the storey, and nothing once it is gone', () => {
    const floor = makeFloor({ items: [makeItem({ id: 'a' })] });
    expect(hoveredItem({ id: 'a', clientX: 1, clientY: 2 }, floor)).toEqual({ item: floor.items[0], clientX: 1, clientY: 2 });
    expect(hoveredItem({ id: 'b', clientX: 1, clientY: 2 }, floor)).toBeNull();
    expect(hoveredItem(null, floor)).toBeNull();
  });
});

describe('useRoomEditorValue', () => {
  it('keeps its identity while no field changes', () => {
    const layout = makeLayout();
    const value = {
      layout,
      activeFloor: layout.floors[0],
      activeFloorIndex: 0,
      actions: {},
      collidingIds: new Set<string>(),
      recentColors: [],
      pushColor: vi.fn(),
      playCue: vi.fn(),
      history: {},
      isReady: true,
      error: null,
    } as unknown as RoomEditorContextValue;
    const { result, rerender } = renderHook((props: RoomEditorContextValue) => useRoomEditorValue(props), { initialProps: value });
    const first = result.current;
    rerender({ ...value });
    expect(result.current).toBe(first);
    rerender({ ...value, isReady: false });
    expect(result.current).not.toBe(first);
  });
});
