// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeCatalogItem, makeItem } from '../lib/__testfixtures__/fixtures';
import { getGroundDrawKind, setGroundDrawKind } from './ground-draw';
import { useShortcutHandlers, type UseShortcutHandlersOptions } from './use-shortcut-handlers';

function setup(overrides: Partial<UseShortcutHandlersOptions> = {}) {
  const options: UseShortcutHandlersOptions = {
    removeItemOrSelection: vi.fn(),
    removeItem: vi.fn(),
    duplicateSelected: vi.fn(),
    copySelectionToClipboard: vi.fn(() => true),
    pasteFromClipboard: vi.fn(() => true),
    announcedKeys: { moveItem: vi.fn(), rotateItem: vi.fn(), rotateItemBy: vi.fn(), toggleLock: vi.fn() },
    refuseLockedItem: vi.fn(),
    removeInteriorWall: vi.fn(),
    toggleExteriorWall: vi.fn(),
    toggle: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    selectedItem: null,
    focusOnItem: vi.fn(),
    advanceTime: vi.fn(),
    changeFloor: vi.fn(),
    setSidebarCollapsed: vi.fn(),
    cancelWallHold: vi.fn(() => false),
    repaintPlan: vi.fn(),
    escapeDraft: vi.fn(() => false),
    drawWallMode: false,
    measurementMode: false,
    drawZoneMode: false,
    measuredPinId: null,
    selectMeasuredPin: vi.fn(),
    clearItemSelection: vi.fn(),
    setSelectedWall: vi.fn(),
    placingId: null,
    confirmPlacement: vi.fn(),
    cancelPlacement: vi.fn(),
    ghost: null,
    placementGhost: { confirm: vi.fn(), cancel: vi.fn(), runRoundLot: vi.fn() } as unknown as UseShortcutHandlersOptions['placementGhost'],
    ...overrides,
  };
  const hook = renderHook((props: UseShortcutHandlersOptions) => useShortcutHandlers(props), { initialProps: options });
  return { ...hook, options };
}

describe('useShortcutHandlers: Escape steps back one thing at a time', () => {
  afterEach(() => setGroundDrawKind(null));

  it('puts a held wall back first and repaints the plan', () => {
    const { result, options } = setup({ cancelWallHold: vi.fn(() => true), drawWallMode: true });
    result.current.deselect();
    expect(options.repaintPlan).toHaveBeenCalled();
    expect(options.escapeDraft).not.toHaveBeenCalled();
    expect(options.toggle).not.toHaveBeenCalled();
  });

  it('drops the wall draft before leaving the wall tool', () => {
    const { result, options } = setup({ escapeDraft: vi.fn(() => true), drawWallMode: true });
    result.current.deselect();
    expect(options.toggle).not.toHaveBeenCalled();
  });

  it('a second Escape leaves the wall tool', () => {
    const { result, options } = setup({ drawWallMode: true });
    result.current.deselect();
    expect(options.toggle).toHaveBeenCalledWith('drawWallMode');
    expect(options.clearItemSelection).not.toHaveBeenCalled();
  });

  it('lets a picked pin go before leaving the distance tool', () => {
    const { result, options, rerender } = setup({ measurementMode: true, measuredPinId: 'pin' });
    result.current.deselect();
    expect(options.selectMeasuredPin).toHaveBeenCalledWith(null);
    expect(options.toggle).not.toHaveBeenCalled();
    rerender({ ...options, measuredPinId: null });
    result.current.deselect();
    expect(options.toggle).toHaveBeenCalledWith('measurementMode');
  });

  it('folds the garden-surface tool away, then zone drawing, then the selection', () => {
    setGroundDrawKind('lawn');
    const { result, options } = setup({ drawZoneMode: true });
    result.current.deselect();
    expect(getGroundDrawKind()).toBeNull();
    expect(options.toggle).not.toHaveBeenCalled();
    result.current.deselect();
    expect(options.toggle).toHaveBeenCalledWith('drawZoneMode');
    const plain = setup();
    plain.result.current.deselect();
    expect(plain.options.clearItemSelection).toHaveBeenCalled();
    expect(plain.options.setSelectedWall).toHaveBeenCalledWith(null);
  });
});

describe('useShortcutHandlers: placement keys', () => {
  it('Enter and Escape place only while a placement is pending, the ghost first', () => {
    const { result, options, rerender } = setup();
    expect(result.current.confirmPlacement).toBeUndefined();
    rerender({ ...options, placingId: 'a' });
    result.current.confirmPlacement?.();
    expect(options.confirmPlacement).toHaveBeenCalled();
    rerender({ ...options, placingId: 'a', ghost: makeCatalogItem() });
    result.current.confirmPlacement?.();
    expect(options.placementGhost.confirm).toHaveBeenCalled();
    expect(result.current.cancelPlacement).toBe(options.placementGhost.cancel);
  });

  it('F focuses the selected item; the handlers keep their identity across renders', () => {
    const item = makeItem();
    const { result, options, rerender } = setup({ selectedItem: item });
    result.current.focusOnSelection();
    expect(options.focusOnItem).toHaveBeenCalledWith(item);
    const first = result.current;
    rerender({ ...options });
    expect(result.current).toBe(first);
  });
});
