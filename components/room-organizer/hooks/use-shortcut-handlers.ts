'use client';

import { useMemo, type Dispatch, type SetStateAction } from 'react';
import { toggleShortcutsOverlay } from '../lib/shortcut-overlay';
import { getGroundDrawKind, setGroundDrawKind } from './ground-draw';
import type { AnnouncedKeys } from './use-announced-keys';
import type { KeyboardShortcutHandlers } from './use-keyboard-shortcuts';
import type { UsePlacementGhostResult } from './use-placement-ghost';
import type { CatalogItem, FurnitureItem, ViewSettings } from '../lib/types';
import type { SelectedWall } from '../lib/wall-sides';

type ToggleKey = 'view2D' | 'showMeasurements' | 'snapToGrid' | 'showWiFiSignals' | 'drawWallMode' | 'measurementMode' | 'drawZoneMode';

export interface UseShortcutHandlersOptions extends Pick<ViewSettings, 'drawWallMode' | 'measurementMode' | 'drawZoneMode'> {
  removeItemOrSelection: (id: string) => void;
  removeItem: (id: string) => void;
  duplicateSelected: (id: string) => void;
  copySelectionToClipboard: () => boolean;
  pasteFromClipboard: () => boolean;
  announcedKeys: AnnouncedKeys;
  refuseLockedItem: (id: string) => void;
  removeInteriorWall: (id: string) => void;
  toggleExteriorWall: (id: string) => void;
  toggle: (key: ToggleKey) => void;
  undo: () => void;
  redo: () => void;
  selectedItem: FurnitureItem | null;
  focusOnItem: (item: FurnitureItem | null) => void;
  advanceTime: (deltaHours: number) => void;
  changeFloor: (delta: number) => void;
  setSidebarCollapsed: Dispatch<SetStateAction<boolean>>;
  /** A wall held mid-move: Escape puts it back first. */
  cancelWallHold: () => boolean;
  repaintPlan: () => void;
  escapeDraft: () => boolean;
  /** The distance tool's picked pin. */
  measuredPinId: string | null;
  selectMeasuredPin: (id: string | null) => void;
  clearItemSelection: () => void;
  setSelectedWall: (wall: SelectedWall | null) => void;
  /** A keyboard placement still being positioned (#168). */
  placingId: string | null;
  confirmPlacement: () => void;
  cancelPlacement: () => void;
  /** The placement ghost in hand (#463 d). */
  ghost: CatalogItem | null;
  placementGhost: UsePlacementGhostResult;
}

/**
 * What each editor key does (use-keyboard-shortcuts reads the keys). Escape
 * steps back one thing at a time: a held wall, the wall draft, each tool in
 * turn, then the selection.
 */
export function useShortcutHandlers({
  removeItemOrSelection,
  removeItem,
  duplicateSelected,
  copySelectionToClipboard,
  pasteFromClipboard,
  announcedKeys,
  refuseLockedItem,
  removeInteriorWall,
  toggleExteriorWall,
  toggle,
  undo,
  redo,
  selectedItem,
  focusOnItem,
  advanceTime,
  changeFloor,
  setSidebarCollapsed,
  cancelWallHold,
  repaintPlan,
  escapeDraft,
  drawWallMode,
  measurementMode,
  drawZoneMode,
  measuredPinId,
  selectMeasuredPin,
  clearItemSelection,
  setSelectedWall,
  placingId,
  confirmPlacement,
  cancelPlacement,
  ghost,
  placementGhost,
}: UseShortcutHandlersOptions): KeyboardShortcutHandlers {
  return useMemo(
    () => ({
      removeItem: removeItemOrSelection,
      removeRow: removeItem,
      duplicateItem: duplicateSelected,
      copySelection: copySelectionToClipboard,
      pasteClipboard: pasteFromClipboard,
      ...announcedKeys,
      refuseLocked: refuseLockedItem,
      toggle2D: () => toggle('view2D'),
      toggleMeasurements: () => toggle('showMeasurements'),
      toggleSnap: () => toggle('snapToGrid'),
      toggleSignals: () => toggle('showWiFiSignals'),
      undo,
      redo,
      deselect: () => {
        if (cancelWallHold()) {
          repaintPlan();
          return;
        }
        if (escapeDraft()) return;
        // A second Escape, with no draft pending, leaves wall-draw mode (#349).
        if (drawWallMode) {
          toggle('drawWallMode');
          return;
        }
        // Likewise for the distance tool (#341), once a picked pin is let go (#921).
        if (measurementMode && measuredPinId !== null) {
          selectMeasuredPin(null);
          return;
        }
        if (measurementMode) {
          toggle('measurementMode');
          return;
        }
        // And for the garden-surface tool (#924), likewise folded away.
        if (getGroundDrawKind()) {
          setGroundDrawKind(null);
          return;
        }
        // And for zone drawing, whose drawer button is folded away (#439).
        if (drawZoneMode) {
          toggle('drawZoneMode');
          return;
        }
        clearItemSelection();
        setSelectedWall(null);
      },
      focusOnSelection: () => focusOnItem(selectedItem),
      advanceTime,
      changeFloor,
      toggleSidebar: () => setSidebarCollapsed((c) => !c),
      // #932: the `?` overlay
      toggleShortcuts: toggleShortcutsOverlay,
      removeInteriorWall,
      toggleExteriorWall,
      // Only while a keyboard placement is pending, so Enter/Escape otherwise
      // keep their ordinary meaning (#168).
      ...(placingId ? { confirmPlacement, cancelPlacement } : {}),
      // A placement ghost (#463 d) takes them the same way.
      ...(ghost ? { confirmPlacement: () => placementGhost.confirm(), cancelPlacement: placementGhost.cancel } : {}),
    }),
    [
      placingId,
      confirmPlacement,
      cancelPlacement,
      ghost,
      placementGhost,
      removeItemOrSelection,
      removeItem,
      duplicateSelected,
      copySelectionToClipboard,
      pasteFromClipboard,
      announcedKeys,
      refuseLockedItem,
      removeInteriorWall,
      toggleExteriorWall,
      toggle,
      undo,
      redo,
      selectedItem,
      focusOnItem,
      advanceTime,
      changeFloor,
      setSidebarCollapsed,
      escapeDraft,
      cancelWallHold,
      repaintPlan,
      drawWallMode,
      measurementMode,
      measuredPinId,
      selectMeasuredPin,
      drawZoneMode,
      clearItemSelection,
      setSelectedWall,
    ]
  );
}
