// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeItem } from '../lib/__testfixtures__/fixtures';
import { useEditorKeys, type UseEditorKeysOptions } from './use-editor-keys';
import type { UseKeyboardShortcutsOptions } from './use-keyboard-shortcuts';
import type { UseUpdatePromptOptions } from './use-update-prompt';

const seen = vi.hoisted(() => ({ keyboard: null as unknown, prompt: null as unknown }));

vi.mock('./use-keyboard-shortcuts', () => ({
  useKeyboardShortcuts: (options: unknown) => {
    seen.keyboard = options;
  },
}));
vi.mock('./use-update-prompt', () => ({
  useUpdatePrompt: (options: unknown) => {
    seen.prompt = options;
  },
}));

const keyboard = () => seen.keyboard as UseKeyboardShortcutsOptions;
const prompt = () => seen.prompt as UseUpdatePromptOptions;

function options(overrides: Partial<UseEditorKeysOptions> = {}): UseEditorKeysOptions {
  const ghost = { held: false } as unknown as UseEditorKeysOptions['placementGhost'];
  return {
    items: [],
    selectedWall: null,
    walkthroughActive: false,
    exploring: false,
    floorCount: 2,
    activeFloorIndex: 0,
    setActiveFloorIndex: vi.fn(),
    isDragActive: () => false,
    isHoldingWall: () => false,
    calm: true,
    flushSave: vi.fn(() => 'saved' as const),
    playCue: vi.fn(),
    keepOut: [],
    allSelectedIds: new Set<string>(),
    nudgeItem: vi.fn(),
    rotateItem: vi.fn(() => true),
    rotateItemBy: vi.fn(),
    toggleLock: vi.fn(),
    removeItemOrSelection: vi.fn(),
    removeItem: vi.fn(),
    duplicateSelected: vi.fn(),
    copySelectionToClipboard: vi.fn(() => false),
    pasteFromClipboard: vi.fn(() => false),
    refuseLockedItem: vi.fn(),
    removeInteriorWall: vi.fn(),
    toggleExteriorWall: vi.fn(),
    toggle: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    selectedItem: null,
    focusOnItem: vi.fn(),
    advanceTime: vi.fn(),
    setSidebarCollapsed: vi.fn(),
    cancelWallHold: () => false,
    repaintPlan: vi.fn(),
    escapeDraft: () => false,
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
    placementGhost: ghost,
    ...overrides,
  };
}

describe('useEditorKeys', () => {
  beforeEach(() => {
    seen.keyboard = null;
    seen.prompt = null;
  });

  it('changes floor only within the storeys there are', () => {
    const setActiveFloorIndex = vi.fn();
    const { result } = renderHook(() => useEditorKeys(options({ setActiveFloorIndex })));
    result.current.changeFloor(-1);
    expect(setActiveFloorIndex).not.toHaveBeenCalled();
    result.current.changeFloor(1);
    expect(setActiveFloorIndex).toHaveBeenCalledWith(1);
    result.current.changeFloor(2);
    expect(setActiveFloorIndex).toHaveBeenCalledTimes(1);
  });

  it('a held wall counts as a drag for the keys and the update prompt', () => {
    let holding = false;
    renderHook(() => useEditorKeys(options({ isHoldingWall: () => holding })));
    expect(keyboard().isDragActive?.()).toBe(false);
    holding = true;
    expect(keyboard().isDragActive?.()).toBe(true);
    expect(prompt().isHoldActive()).toBe(true);
  });

  it('the Wi-Fi and camera keys act only with a signal item on the storey', () => {
    renderHook(() => useEditorKeys(options()));
    expect(keyboard().hasSignalItems).toBe(false);
    renderHook(() => useEditorKeys(options({ items: [makeItem({ isWiFiAccessPoint: true })] })));
    expect(keyboard().hasSignalItems).toBe(true);
  });

  it('passes calm through to the update prompt', () => {
    renderHook(() => useEditorKeys(options({ calm: false })));
    expect(prompt().calm).toBe(false);
  });
});
