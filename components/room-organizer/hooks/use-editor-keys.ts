'use client';

import { useCallback, useMemo } from 'react';
import { useAnnouncedKeys, type UseAnnouncedKeysOptions } from './use-announced-keys';
import { useEvent } from './use-event';
import { useKeyboardShortcuts, type KeyboardShortcutHandlers } from './use-keyboard-shortcuts';
import { useShortcutHandlers, type UseShortcutHandlersOptions } from './use-shortcut-handlers';
import { useUpdatePrompt, type UseUpdatePromptOptions } from './use-update-prompt';
import type { FurnitureItem } from '../lib/types';
import type { SelectedWall } from '../lib/wall-sides';

export interface UseEditorKeysOptions
  extends Omit<UseShortcutHandlersOptions, 'announcedKeys' | 'changeFloor'>,
    Omit<UseAnnouncedKeysOptions, 'selectedItemId'>,
    Pick<UseUpdatePromptOptions, 'flushSave' | 'playCue'> {
  /** The active storey's items: the Wi-Fi and camera keys need one to act on. */
  items: readonly FurnitureItem[];
  selectedWall: SelectedWall | null;
  walkthroughActive: boolean;
  exploring: boolean;
  floorCount: number;
  activeFloorIndex: number;
  setActiveFloorIndex: (index: number) => void;
  /** An item drag under way. */
  isDragActive: () => boolean;
  /** A wall gesture under way (#718). */
  isHoldingWall: () => boolean;
  /** Nothing under way that an update offer may interrupt (#933). */
  calm: boolean;
}

export interface EditorKeys {
  shortcutHandlers: KeyboardShortcutHandlers;
  /** PgUp / PgDn, and the touch walk HUD's floor buttons (#688). */
  changeFloor: (delta: number) => void;
}

/**
 * The editor's keyboard: what each key does, the status line for keyboard
 * edits (#929), the floor keys, and the update prompt (#933), which like the
 * keys waits out a drag or a wall gesture.
 */
export function useEditorKeys({
  items,
  selectedWall,
  walkthroughActive,
  exploring,
  floorCount,
  activeFloorIndex,
  setActiveFloorIndex,
  isDragActive,
  isHoldingWall,
  calm,
  flushSave,
  playCue,
  keepOut,
  allSelectedIds,
  nudgeItem,
  rotateItem,
  rotateItemBy,
  toggleLock,
  ...shortcuts
}: UseEditorKeysOptions): EditorKeys {
  const hasSignalItems = useMemo(() => items.some((item) => item.isWiFiAccessPoint || item.isCCTV), [items]);

  // PgUp / PgDn, and the touch walk HUD's floor buttons (#688).
  const changeFloor = useEvent((delta: number) => {
    const next = activeFloorIndex + delta;
    if (next < 0 || next >= floorCount) return;
    setActiveFloorIndex(next);
  });
  // Keyboard edits say what they did in the status line (#929).
  const announcedKeys = useAnnouncedKeys({
    keepOut,
    selectedItemId: shortcuts.selectedItem?.id ?? null,
    allSelectedIds,
    nudgeItem,
    rotateItem,
    rotateItemBy,
    toggleLock,
  });
  const shortcutHandlers = useShortcutHandlers({ ...shortcuts, announcedKeys, changeFloor });

  // The wall gesture commits on release, like an item drag: what would change
  // the house under it waits.
  const isAnyHoldActive = useCallback(() => isDragActive() || isHoldingWall(), [isDragActive, isHoldingWall]);
  // The update prompt (#933): never over a drag or anything else under way.
  useUpdatePrompt({ calm, isHoldActive: isAnyHoldActive, flushSave, playCue });
  useKeyboardShortcuts({
    selectedItem: shortcuts.selectedItem,
    selectedWall,
    hasSignalItems,
    walkthroughActive,
    exploring,
    isDragActive: isAnyHoldActive,
    isHoldingWall,
    handlers: shortcutHandlers,
  });
  return { shortcutHandlers, changeFloor };
}
