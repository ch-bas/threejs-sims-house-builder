import { useCallback, useMemo, useRef } from 'react';
import { askConfirm } from '../lib/confirm-dialog';
import { CURRENCY_SYMBOL, DEFAULT_BUDGET, GRID_SIZE_METERS } from '../lib/constants';
import { requestDelivery, runSendsDelivery } from '../lib/delivery-request';
import { isWallFitting } from '../lib/electrical-types';
import { formatNumber } from '../lib/format';
import {
  snapToGrid as snapValueToGrid,
  snapToNeighbors,
  snapToWall as snapPositionToWall,
} from '../lib/geometry';
import { NO_WALLS, wallContact, wallLineKey, type WallContact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { runPrice } from '../lib/item-run';
import { isOpening, seatWallFitting, settleWallMountedItem, snapOpeningToWall, snapWallMountedItem, wallItemTop, type WallGap } from '../lib/opening-snap';
import { doorTrackRefusal } from '../lib/opening-walls';
import { ghostItem } from '../lib/placement-ghost';
import { layoutStore } from './use-layout-store';
import type { LayoutActions } from './use-layout-state';
import type { CatalogItem, FloorLayout, FootprintCutout, FurnitureItem, ViewSettings } from '../lib/types';

export interface UseItemPlacementParams {
  activeFloor: FloorLayout;
  /** World-space Y of the active floor — the drag plane. */
  activeFloorY: number;
  roomWidth: number;
  roomDepth: number;
  /** Current furniture value across the whole building, for the budget guard. */
  buildingCost: number;
  /** The house's funds (#609); the soft confirm asks past them. Default DEFAULT_BUDGET. */
  budget?: number;
  /**
   * Hard budget (#463e): true, after telling the player, when a purchase of
   * `price` is over what's left. It is refused before the soft confirm.
   */
  refusePurchase?(price: number): boolean;
  /** Say why an opening can't go where it was dropped (#1034, `doorTrackRefusal`); nothing is placed. */
  refuseOpening?(message: string): void;
  actions: LayoutActions;
  view: Pick<ViewSettings, 'snapToGrid' | 'snapToWall' | 'snapToItems'>;
  /**
   * The multi-selection. A drag on one of its items moves its unlocked
   * members together, so snap-to-items must not target their stale
   * pre-drag positions (#380).
   */
  allSelectedIds?: ReadonlySet<string>;
  /**
   * The span the recessed entrance cuts out of the active storey's north
   * wall (`entrancePlanOutline`): openings snap onto the piers beside it (#394).
   */
  frontGap?: WallGap | null;
  /** The corner cut out of the building (#727). */
  cutout?: FootprintCutout | undefined;
  /**
   * A soft-budget purchase the player agreed to in the in-app question
   * (#649). The question doesn't block, so `placeCatalogItem` has already
   * returned '' by then: the caller's after-place steps (the cue, the
   * selection, a keyboard session) run here, with the new id ('' if nothing
   * was added) and the entry it was asked about.
   */
  onPlacedAfterConfirm?(id: string, catalogItem: CatalogItem): void;
  /** The same for a run (#915): its sections' ids ([] if nothing was added). */
  onRunPlacedAfterConfirm?(ids: string[]): void;
}

export interface UseItemPlacementResult {
  /**
   * Adjust a candidate drop position before it's applied (snap-to-grid/-wall/
   * -items). `rotation` is present when an opening has to turn to sit on the
   * wall it snapped to, as the drop will settle it (#601).
   */
  snapPosition(itemId: string, x: number, z: number): { x: number; z: number; rotation?: number };
  /**
   * The walls the last `snapPosition` left the item against, with snap to
   * wall on, or the wall an opening settled on; none otherwise (#687).
   */
  lastSnapWall(): WallContact;
  getDragPlaneY(): number;
  /**
   * Where a catalogue entry dropped at x/z would land, for the placement
   * ghost (#463 d): openings and cameras on their wall, facing the room;
   * anything else through the same snaps as a drag.
   */
  snapCatalogPlacement(
    catalogItem: CatalogItem,
    x: number,
    z: number,
    rotation: number
  ): { position: { x: number; z: number }; rotation: number };
  /**
   * Wall-aware catalog placement (snaps doors/windows/cameras to walls).
   * `rotation` turns anything that isn't wall-mounted (the ghost's R).
   * '' when nothing was added: refused, or over the soft budget, which asks
   * first and places through `onPlacedAfterConfirm` on a yes.
   */
  placeCatalogItem(catalogItem: CatalogItem, position?: { x: number; z: number }, rotation?: number): string;
  /**
   * Lay a run of garden items (#915, `layRun`) in one dispatch: one undo
   * step. Bought as a whole: the hard budget refuses all of it, the soft one
   * asks once, and `onRunPlacedAfterConfirm` gets the sections' ids on a
   * yes. The first section's id, or '' when nothing was added.
   */
  placeRun(items: FurnitureItem[]): string;
}

export function useItemPlacement({
  activeFloor,
  activeFloorY,
  roomWidth,
  roomDepth,
  buildingCost,
  budget = DEFAULT_BUDGET,
  actions,
  view,
  allSelectedIds,
  frontGap,
  cutout,
  refusePurchase,
  refuseOpening,
  onPlacedAfterConfirm,
  onRunPlacedAfterConfirm,
}: UseItemPlacementParams): UseItemPlacementResult {
  // Keyed on the numbers, so a fresh outline object each render doesn't
  // rebuild the callbacks.
  const gapX0 = frontGap?.x0;
  const gapX1 = frontGap?.x1;
  const gap = useMemo(
    () => ({ cutout, ...(gapX0 !== undefined && gapX1 !== undefined ? { frontGap: { x0: gapX0, x1: gapX1 } } : {}) }),
    [gapX0, gapX1, cutout]
  );

  // The walls the last snapPosition left the item against, for the snap haptic (#687).
  const snapWallRef = useRef<WallContact>(NO_WALLS);

  /** Grid, neighbour and wall snaps for a free-standing item, as the toggles ask. */
  const snapFree = useCallback(
    (item: FurnitureItem, x: number, z: number, excludeIds?: ReadonlySet<string>) => {
      let result = { x, z };
      if (view.snapToGrid) {
        result = {
          x: snapValueToGrid(result.x, GRID_SIZE_METERS),
          z: snapValueToGrid(result.z, GRID_SIZE_METERS),
        };
      }
      if (view.snapToItems) {
        result = snapToNeighbors({
          position: result,
          movingItem: item,
          otherItems: activeFloor.items,
          ...(excludeIds ? { excludeIds } : {}),
        });
      }
      if (view.snapToWall) {
        result = snapPositionToWall({
          position: result,
          item,
          roomWidth,
          roomDepth,
          cutout,
          interiorWalls: activeFloor.interiorWalls,
          items: activeFloor.items,
        });
        // Against the face, whichever snap put it there: the grid can land
        // it flush before the wall snap has anything to move.
        snapWallRef.current = wallContact(result, item, { width: roomWidth, height: roomDepth, cutout }, activeFloor.interiorWalls, activeFloor.items);
      }
      return result;
    },
    [view.snapToGrid, view.snapToItems, view.snapToWall, activeFloor.items, activeFloor.interiorWalls, roomWidth, roomDepth, cutout]
  );

  const snapPosition = useCallback(
    (itemId: string, x: number, z: number) => {
      const result = { x, z };
      const item = activeFloor.items.find((entry) => entry.id === itemId);
      snapWallRef.current = NO_WALLS;

      // Doors and windows have to live on a wall — there's no such thing as
      // a "free-floating" opening. Force-snap them regardless of the toggle.
      if (item && isOpening(item.type)) {
        const settled = settleWallMountedItem(item, result, roomWidth, roomDepth, activeFloor.interiorWalls ?? [], gap.frontGap, gap.cutout);
        if (settled) {
          const wall = wallLineKey(settled.position, settled.rotation ?? item.rotation ?? 0);
          snapWallRef.current = { touching: [wall], near: [wall] };
          return { ...settled.position, ...(settled.rotation === undefined ? {} : { rotation: settled.rotation }) };
        }
      }

      // Security cameras follow the cursor freely while dragging (no per-frame
      // wall-snap — that made them teleport/flip between walls). They snap onto
      // the nearest wall and orient into the room on release, in handleDragEnd.
      if (!item) {
        return view.snapToGrid
          ? { x: snapValueToGrid(x, GRID_SIZE_METERS), z: snapValueToGrid(z, GRID_SIZE_METERS) }
          : result;
      }

      // Same membership as use-item-drag's session: locked co-selected
      // items stay put, so they remain valid targets.
      const group =
        allSelectedIds && allSelectedIds.size > 1 && allSelectedIds.has(itemId)
          ? new Set(
              activeFloor.items
                .filter((entry) => allSelectedIds.has(entry.id) && !entry.locked)
                .map((entry) => entry.id)
            )
          : undefined;
      return snapFree(item, result.x, result.z, group);
    },
    [view.snapToGrid, activeFloor.items, activeFloor.interiorWalls, allSelectedIds, gap, roomWidth, roomDepth, snapFree]
  );

  const snapCatalogPlacement = useCallback(
    (catalogItem: CatalogItem, x: number, z: number, rotation: number) => {
      const interiorWalls = activeFloor.interiorWalls ?? [];
      if (isOpening(catalogItem.type)) {
        const snapped = snapOpeningToWall({ position: { x, z }, itemWidth: catalogItem.width, roomWidth, roomDepth, interiorWalls, ...gap, itemTop: wallItemTop(catalogItem) });
        return { position: snapped.position, rotation: snapped.rotation };
      }
      // A socket or a switch (#1112) goes flush on the nearest wall, facing out of it.
      if (isWallFitting(catalogItem.type)) {
        return seatWallFitting({ position: { x, z }, itemWidth: catalogItem.width, itemDepth: catalogItem.depth, roomWidth, roomDepth, interiorWalls, ...gap, itemTop: wallItemTop(catalogItem) });
      }
      if (catalogItem.type === 'security-camera') {
        const snapped = snapWallMountedItem({
          position: { x, z },
          itemWidth: catalogItem.width,
          itemDepth: catalogItem.depth,
          roomWidth,
          roomDepth,
          interiorWalls,
          ...gap,
          itemTop: wallItemTop(catalogItem),
        });
        return { position: snapped.position, rotation: snapped.rotation };
      }
      return { position: snapFree(ghostItem(catalogItem, { x, z }, rotation), x, z), rotation };
    },
    [activeFloor.interiorWalls, gap, roomWidth, roomDepth, snapFree]
  );

  const getDragPlaneY = useCallback(() => activeFloorY, [activeFloorY]);

  /**
   * Add an item from the catalog. For doors and windows, the requested
   * position is force-snapped to the nearest wall (exterior or interior)
   * and a default rotation aligned with that wall is applied — these
   * openings only make sense embedded in a wall.
   */
  const placeNow = useCallback(
    (catalogItem: CatalogItem, position?: { x: number; z: number }, rotation?: number): string => {
      if (isOpening(catalogItem.type)) {
        const snapped = snapOpeningToWall({
          position: position ?? { x: 0, z: 0 },
          itemWidth: catalogItem.width,
          roomWidth,
          roomDepth,
          interiorWalls: activeFloor.interiorWalls ?? [],
          ...gap,
          itemTop: wallItemTop(catalogItem),
        });
        // A barn or pocket door needs room along its wall, and nothing may stand in one's track (#1034).
        const refusal = doorTrackRefusal(
          { ...catalogItem, id: '', position: snapped.position, rotation: snapped.rotation } as FurnitureItem,
          activeFloor.items,
          { width: roomWidth, height: roomDepth, cutout, porch: gap.frontGap ?? null },
          activeFloor.interiorWalls ?? []
        );
        if (refusal !== null) {
          refuseOpening?.(refusal);
          return '';
        }
        const id = actions.addCatalogItem(catalogItem, snapped.position);
        // updateItem, not setRotation: catalog items are born locked (#11)
        // and the reducer refuses setRotation on locked items (#209).
        actions.updateItem(id, { rotation: snapped.rotation });
        return id;
      }
      if (isWallFitting(catalogItem.type)) {
        const seated = seatWallFitting({
          position: position ?? { x: 0, z: 0 },
          itemWidth: catalogItem.width,
          itemDepth: catalogItem.depth,
          roomWidth,
          roomDepth,
          interiorWalls: activeFloor.interiorWalls ?? [],
          ...gap,
          itemTop: wallItemTop(catalogItem),
        });
        const id = actions.addCatalogItem(catalogItem, seated.position);
        // updateItem: the item is born locked, and setRotation refuses that (#209).
        actions.updateItem(id, { rotation: seated.rotation });
        return id;
      }
      if (catalogItem.type === 'security-camera') {
        const snapped = snapWallMountedItem({
          position: position ?? { x: 0, z: 0 },
          itemWidth: catalogItem.width,
          itemDepth: catalogItem.depth,
          roomWidth,
          roomDepth,
          interiorWalls: activeFloor.interiorWalls ?? [],
          ...gap,
          itemTop: wallItemTop(catalogItem),
        });
        const id = actions.addCatalogItem(catalogItem, snapped.position);
        actions.updateItem(id, { rotation: snapped.rotation, wallRotation: snapped.rotation });
        return id;
      }
      // Outdoor items belong outside the building on the ground. `addCatalogItem`
      // targets the ACTIVE floor, so placing one while an upper floor is active
      // lands it on that floor's ring hovering mid-air past the wall (#73c).
      // The drag-plane Y is 0 only on the ground floor, so a non-zero Y means an
      // upper floor is active — block the placement rather than float the item.
      // (Re-homing it onto the ground floor would need a reducer change, which a
      // sibling branch owns, so we no-op instead.)
      if (catalogItem.category === 'outdoor' && activeFloorY > 0) {
        return '';
      }
      // Outdoor items belong outside the building — default them just past
      // the south wall instead of the room centre when no position is given.
      if (catalogItem.category === 'outdoor' && !position) {
        const outsidePos = { x: 0, z: roomDepth / 2 + catalogItem.depth / 2 + 0.5 };
        return actions.addCatalogItem(catalogItem, outsidePos);
      }
      const id = actions.addCatalogItem(catalogItem, position);
      // updateItem: the item is born locked, and setRotation refuses that (#209).
      if (rotation) actions.updateItem(id, { rotation });
      return id;
    },
    [actions, activeFloor.items, activeFloor.interiorWalls, activeFloorY, roomWidth, roomDepth, gap, cutout, refuseOpening]
  );

  // The answer comes back after later renders: place with what is current then.
  const latestRef = useRef({ placeNow, refusePurchase, onPlacedAfterConfirm, onRunPlacedAfterConfirm });
  latestRef.current = { placeNow, refusePurchase, onPlacedAfterConfirm, onRunPlacedAfterConfirm };

  const placeCatalogItem = useCallback(
    (catalogItem: CatalogItem, position?: { x: number; z: number }, rotation?: number): string => {
      // Budget guard (#136): the budget used to be pure decoration — nothing
      // in the buy flow consulted it. Going over now asks instead of
      // silently proceeding (and instead of hard-blocking: it's a sandbox).
      const price = catalogItem.price ?? 0;
      if (refusePurchase?.(price)) return '';
      if (price > 0 && buildingCost + price > budget) {
        // Asked in the app (#649): nothing is added until the player agrees.
        void askConfirm({
          title: t('notices.overBudgetPurchase', {
            price: `${CURRENCY_SYMBOL}${formatNumber(price)}`,
            budget: `${CURRENCY_SYMBOL}${formatNumber(budget)}`,
          }),
          confirmLabel: t('notices.placeAnyway'),
        }).then((proceed) => {
          if (!proceed) return;
          const latest = latestRef.current;
          if (latest.refusePurchase?.(price)) return;
          latest.onPlacedAfterConfirm?.(latest.placeNow(catalogItem, position, rotation), catalogItem);
        });
        return '';
      }
      return placeNow(catalogItem, position, rotation);
    },
    [buildingCost, budget, refusePurchase, placeNow]
  );

  const layRunNow = useCallback(
    (items: FurnitureItem[]): string => {
      // Garden items stand on the ground, as one placed alone (#73c).
      const first = items[0];
      if (!first || activeFloorY > 0) return '';
      const before = layoutStore.getState().layout;
      actions.addItems(items);
      // #1207: a run bought in bulk brings the delivery to the door; a run the reducer refused buys nothing.
      if (runSendsDelivery(items.length) && layoutStore.getState().layout !== before) requestDelivery();
      return first.id;
    },
    [actions, activeFloorY]
  );
  const layRunRef = useRef(layRunNow);
  layRunRef.current = layRunNow;

  const placeRun = useCallback(
    (items: FurnitureItem[]): string => {
      const price = runPrice(items);
      if (refusePurchase?.(price)) return '';
      if (price > 0 && buildingCost + price > budget) {
        void askConfirm({
          title: t('notices.overBudgetRun', {
            count: items.length,
            price: `${CURRENCY_SYMBOL}${formatNumber(price)}`,
            budget: `${CURRENCY_SYMBOL}${formatNumber(budget)}`,
          }),
          confirmLabel: t('notices.layAnyway'),
        }).then((proceed) => {
          if (!proceed) return;
          if (latestRef.current.refusePurchase?.(price)) return;
          const id = layRunRef.current(items);
          latestRef.current.onRunPlacedAfterConfirm?.(id ? items.map((item) => item.id) : []);
        });
        return '';
      }
      return layRunNow(items);
    },
    [buildingCost, budget, refusePurchase, layRunNow]
  );

  const lastSnapWall = useCallback(() => snapWallRef.current, []);

  return { snapPosition, lastSnapWall, getDragPlaneY, snapCatalogPlacement, placeCatalogItem, placeRun };
}
