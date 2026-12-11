'use client';

import { useCallback, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { budgetOf, furnitureSpend } from '../lib/budget';
import { createSnapTicker, haptic } from '../lib/haptics';
import { noteRecentPiece } from './catalogue-picks-store';
import { setGroundDrawKind } from './ground-draw';
import { setPlanNotesArmed } from './plan-note-tool';
import { useItemPlacement, type UseItemPlacementParams, type UseItemPlacementResult } from './use-item-placement';
import { useKeyboardPlacement, type UseKeyboardPlacementParams, type UseKeyboardPlacementResult } from './use-keyboard-placement';
import type { StackDragHint } from '../lib/stacking';
import type { CatalogItem, FurnitureItem, RoomLayout, ViewSettings } from '../lib/types';

export interface UsePlacementFlowOptions extends Pick<UseItemPlacementParams, 'activeFloor' | 'activeFloorY' | 'actions'> {
  allSelectedIds: ReadonlySet<string>;
  frontGap: NonNullable<UseItemPlacementParams['frontGap']> | null;
  layout: RoomLayout;
  view: Pick<ViewSettings, 'snapToGrid' | 'snapToWall' | 'snapToItems' | 'hapticsEnabled'>;
  history: UseKeyboardPlacementParams['history'];
  commitHistoryNow: () => void;
  /** The one place cue per add; '' passes through as nothing added. */
  chimePlacement: (id: string) => string;
  refuseOverBudget: (price: number) => boolean;
  refuseOpening: (message: string) => void;
  exploring: boolean;
  selectedItemId: string | null;
  selectOnly: (id: string | null) => void;
  setSelectedItemId: Dispatch<SetStateAction<string | null>>;
  setExtraSelectedIds: Dispatch<SetStateAction<ReadonlySet<string>>>;
  setSidebarCollapsed: Dispatch<SetStateAction<boolean>>;
  /** The drag session (use-item-drag) the guarded starts and moves feed. */
  handleDragStart: (id: string) => void;
  handleDrag: (id: string, x: number, z: number, hint?: StackDragHint) => void;
}

export interface PlacementFlow
  extends Pick<UseItemPlacementResult, 'getDragPlaneY' | 'snapCatalogPlacement'>,
    Pick<UseKeyboardPlacementResult, 'placingId' | 'confirmPlacement' | 'cancelPlacement' | 'ghost' | 'endGhost'> {
  /** Snaps a dragged item, buzzing once as it lands on a new wall (#687). */
  snapPosition: UseItemPlacementResult['snapPosition'];
  /** Drag start and move, dropped in EXPLORE (#722). */
  startItemDrag: (id: string) => void;
  guardedDrag: (id: string, x: number, z: number, hint?: StackDragHint) => void;
  /** One catalogue add: one undo step, one cue; '' = nothing added. */
  placeDiscrete: (catalogItem: CatalogItem, position?: { x: number; z: number }, rotation?: number) => string;
  /** One run of garden items (#915): one undo step, one cue. */
  placeRunDiscrete: (items: FurnitureItem[]) => string;
  /** Selects a laid run whole. */
  selectRun: (ids: readonly string[]) => void;
  /** A catalogue tile's add, with the keyboard session when the tile asked (#168). */
  placeFromCatalog: UseKeyboardPlacementResult['placeCatalogItem'];
}

/**
 * Catalogue placement as the editor runs it: snapping, the guarded drag,
 * one chime and one undo step per add or run, the keyboard session, and a
 * soft-budget yes that lands after the place call returned (#649).
 */
export function usePlacementFlow({
  layout,
  activeFloor,
  activeFloorY,
  actions,
  view,
  allSelectedIds,
  frontGap,
  history,
  commitHistoryNow,
  chimePlacement,
  refuseOverBudget,
  refuseOpening,
  exploring,
  selectedItemId,
  selectOnly,
  setSelectedItemId,
  setExtraSelectedIds,
  setSidebarCollapsed,
  handleDragStart,
  handleDrag,
}: UsePlacementFlowOptions): PlacementFlow {
  // What the header counts: the porch door is free (#600). The soft-budget
  // confirm reads it, so the hard budget's write-off doesn't matter here.
  const buildingCost = useMemo(() => furnitureSpend({ floors: layout.floors }), [layout.floors]);

  // Set once the keyboard placement and the ghost exist, below.
  const placedAfterConfirmRef = useRef<(id: string, catalogItem: CatalogItem) => void>(() => {});
  const runPlacedAfterConfirmRef = useRef<(ids: string[]) => void>(() => {});

  const { snapPosition: snapPlacement, lastSnapWall, getDragPlaneY, snapCatalogPlacement, placeCatalogItem, placeRun } = useItemPlacement({
    activeFloor,
    activeFloorY,
    roomWidth: layout.width,
    roomDepth: layout.height,
    buildingCost,
    budget: budgetOf(layout),
    actions,
    view,
    allSelectedIds,
    frontGap,
    cutout: layout.cutout,
    refusePurchase: refuseOverBudget,
    refuseOpening,
    // A soft-budget buy agreed to in the in-app question lands after the
    // place call returned '' (#649).
    onPlacedAfterConfirm: (id: string, catalogItem: CatalogItem) => placedAfterConfirmRef.current(id, catalogItem),
    onRunPlacedAfterConfirm: (ids: string[]) => runPlacedAfterConfirmRef.current(ids),
  });

  // A drag, in either view, buzzes once as the item snaps onto a wall (#687):
  // every move's snap goes through here, and every drag starts through
  // startItemDrag, which forgets the last drag's wall.
  const [snapTicker] = useState(createSnapTicker);
  const snapPosition = useCallback(
    (id: string, x: number, z: number) => {
      const snapped = snapPlacement(id, x, z);
      if (snapTicker.next(lastSnapWall()) && view.hapticsEnabled) haptic('snap');
      return snapped;
    },
    [snapPlacement, lastSnapWall, snapTicker, view.hapticsEnabled]
  );
  // A drag that slipped past the views' own gates still edits nothing in
  // EXPLORE (#722): no session opens, and without one a move would dispatch
  // directly, so moves are dropped too.
  const exploringRef = useRef(exploring);
  exploringRef.current = exploring;
  const startItemDrag = useCallback(
    (id: string) => {
      if (exploringRef.current) return;
      snapTicker.reset();
      handleDragStart(id);
    },
    [snapTicker, handleDragStart]
  );
  const guardedDrag = useCallback(
    (id: string, x: number, z: number, hint?: StackDragHint) => {
      if (exploringRef.current) return;
      handleDrag(id, x, z, hint);
    },
    [handleDrag]
  );

  // Every catalog add (tile click, keyboard, drag-drop) comes through here,
  // so each chimes once (#460). '' = declined or refused: nothing was added.
  const placeDiscrete = useCallback(
    (catalogItem: CatalogItem, position?: { x: number; z: number }, rotation?: number): string => {
      commitHistoryNow();
      const placed = chimePlacement(placeCatalogItem(catalogItem, position, rotation));
      // The catalogue's Recent strip (#1116).
      if (placed) noteRecentPiece(catalogItem);
      return placed;
    },
    [commitHistoryNow, placeCatalogItem, chimePlacement]
  );
  // A run of fence, hedge or stones (#915): one undo step, one cue.
  const placeRunDiscrete = useCallback(
    (items: FurnitureItem[]): string => {
      commitHistoryNow();
      return chimePlacement(placeRun(items));
    },
    [commitHistoryNow, placeRun, chimePlacement]
  );
  // A laid run is selected whole, so Demolish takes it back in one go.
  const selectRun = useCallback(
    (ids: readonly string[]) => {
      setSelectedItemId(ids[0] ?? null);
      setExtraSelectedIds(new Set(ids.slice(1)));
    },
    [setSelectedItemId, setExtraSelectedIds]
  );

  // Keyboard placement (#168): Enter on a catalog tile places through the
  // wrapped `placeCatalogItem` and keeps the item unlocked until Enter/Escape.
  const {
    placingId,
    placeCatalogItem: placeFromCatalog,
    confirmPlacement,
    cancelPlacement,
    ghost,
    endGhost,
    adoptDeferredPlacement,
  } = useKeyboardPlacement({
    layout,
    selectedItemId,
    actions,
    history,
    selectOnly,
    placeCatalogItem: placeDiscrete,
    // The drawer's backdrop would take the click meant to place it.
    // Picking an item up ends the garden-surface tool (#924), as starting the
    // tool puts the ghost down.
    onGhostPickUp: useCallback(() => {
      setGroundDrawKind(null);
      setPlanNotesArmed(false);
      setSidebarCollapsed(true);
    }, [setSidebarCollapsed]),
  });

  // The soft-budget yes, placed after the place call returned: the same
  // chime and selection as placeDiscrete, the keyboard session if a tile's
  // Enter asked, and no selection while a Shift-held ghost stays in hand.
  placedAfterConfirmRef.current = (id, catalogItem) => {
    const placed = chimePlacement(id);
    if (!placed) return;
    noteRecentPiece(catalogItem);
    if (ghost) return;
    selectOnly(placed);
    adoptDeferredPlacement(placed, catalogItem);
  };
  // The same for a run (#915): chimed once, the whole run selected.
  runPlacedAfterConfirmRef.current = (ids) => {
    const placed = chimePlacement(ids[0] ?? '');
    if (!placed || ghost) return;
    selectRun(ids);
  };

  return {
    snapPosition,
    getDragPlaneY,
    snapCatalogPlacement,
    startItemDrag,
    guardedDrag,
    placeDiscrete,
    placeRunDiscrete,
    selectRun,
    placingId,
    placeFromCatalog,
    confirmPlacement,
    cancelPlacement,
    ghost,
    endGhost,
  };
}
