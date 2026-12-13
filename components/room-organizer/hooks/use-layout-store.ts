'use client';

// ---------------------------------------------------------------------------
// POC — Zustand layout store (target pattern for issue #3)
// ---------------------------------------------------------------------------
//
// This is the SINGLE SOURCE OF TRUTH for layout state and the pattern the
// maintainer is evaluating before migrating all ~35 panels off React Context.
//
// Key ideas demonstrated here:
//   • The store REUSES the existing `layoutReducer` verbatim — no reducer logic
//     is reimplemented, so behavior is identical and the 153-test reducer suite
//     still fully covers state transitions.
//   • Panels subscribe via ATOMIC selectors (e.g. `useLayoutStore((s) => s.layout.name)`)
//     and therefore re-render ONLY when their own slice changes, not on every
//     unrelated layout mutation (moving furniture no longer re-renders the
//     lot-badge, floor switcher, etc.).
//   • React Context is retained as a passthrough: `use-layout-state.ts` is now a
//     thin adapter that reads from this store, so the ~30 not-yet-migrated panels
//     keep working UNCHANGED. Migration can proceed panel-by-panel.
// ---------------------------------------------------------------------------

import { createStore, useStore } from 'zustand';
import { budgetOf, budgetRemaining } from '../lib/budget';
import { floorIndexAfterRestore } from '../lib/history-floor';
import { randomId, randomSuffix, withHouseId } from '../lib/ids';
import { randomStreetSeed } from '../lib/street-row';
import {
  layoutReducer,
  INITIAL_GROUND_FLOOR,
  INITIAL_LAYOUT,
  type LayoutAction,
  type LayoutState,
} from './layout-reducer';
import type { LayoutActions } from './use-layout-state';
import type {
  CatalogItem,
  FloorLayout,
  FurnitureItem,
  FloorPattern,
  FloorPlanFitMode,
  FloorPlanMode,
  InteriorWall,
  RoofRidge,
  RoofStyle,
  RoomLayout,
  SofaShape,
  WallId,
  WallPattern,
} from '../lib/types';
import type { WallSide } from '../lib/wall-sides';

const nextId = randomId;

interface LayoutStoreState extends LayoutState {
  readonly actions: LayoutActions;
}

// A store (not a hook) so state lives outside the React tree and can be read by
// atomic selectors from any component. The actions facade is created ONCE inside
// the initializer, so `useLayoutActions()` returns a stable reference forever.
export const layoutStore = createStore<LayoutStoreState>()((set) => {
  // Internal dispatch: delegate to the existing reducer, never reimplement it.
  const dispatch = (action: LayoutAction): void => {
    set((state) => layoutReducer(state, action));
  };

  const actions: LayoutActions = {
    setName: (name) => dispatch({ type: 'setName', name }),
    setWidth: (width) => dispatch({ type: 'setWidth', width }),
    setHeight: (height) => dispatch({ type: 'setHeight', height }),
    setFloorColor: (color) => dispatch({ type: 'setFloorColor', color }),
    setFloorPattern: (pattern: FloorPattern) => dispatch({ type: 'setFloorPattern', pattern }),
    setWallPattern: (pattern: WallPattern) => dispatch({ type: 'setWallPattern', pattern }),
    setStoreyHeight: (height) => dispatch({ type: 'setStoreyHeight', height }),
    setWallColor: (wall: WallId, color: string | null) => dispatch({ type: 'setWallColor', wall, color }),
    setInteriorWallColor: (id: string, color: string, side?: WallSide) => dispatch({ type: 'setInteriorWallColor', id, color, side }),
    setInteriorWallPattern: (id, pattern, side) => dispatch({ type: 'setInteriorWallPattern', id, pattern, side }),
    setFacadePattern: (pattern) => dispatch({ type: 'setFacadePattern', pattern }),
    setFacadeColor: (wall, color) => dispatch({ type: 'setFacadeColor', wall, color }),
    clearFacade: () => dispatch({ type: 'clearFacade' }),
    setFloorPlan: (image, floorId) => dispatch({ type: 'setFloorPlan', image, ...(floorId !== undefined ? { floorId } : {}) }),
    setFloorPlanOpacity: (opacity) => dispatch({ type: 'setFloorPlanOpacity', opacity }),
    setFloorPlanFitMode: (mode: FloorPlanFitMode) => dispatch({ type: 'setFloorPlanFitMode', mode }),
    setFloorPlanMode: (mode: FloorPlanMode) => dispatch({ type: 'setFloorPlanMode', mode }),
    setFloorPlanTransform: (transform) => dispatch({ type: 'setFloorPlanTransform', transform }),
    fitHouseToPlan: (width, depth, shift) => dispatch({ type: 'fitHouseToPlan', width, depth, shift }),
    setRoofStyle: (style: RoofStyle) => dispatch({ type: 'setRoofStyle', style }),
    setCutout: (cutout) => dispatch({ type: 'setCutout', cutout }),
    setRoofColor: (color) => dispatch({ type: 'setRoofColor', color }),
    setRoofPitch: (pitch) => dispatch({ type: 'setRoofPitch', pitch }),
    setRoofRidge: (ridge: RoofRidge | null) => dispatch({ type: 'setRoofRidge', ridge }),
    addDormer: (dormer) => {
      const id = nextId('dormer');
      dispatch({ type: 'addDormer', dormer: { ...dormer, id } });
      return id;
    },
    updateDormer: (id, patch) => dispatch({ type: 'updateDormer', id, patch }),
    removeDormer: (id) => dispatch({ type: 'removeDormer', id }),
    setTerrain: (terrain) => dispatch({ type: 'setTerrain', terrain }),
    setNeighbour: (side, present) => dispatch({ type: 'setNeighbour', side, present }),
    shuffleStreet: () => dispatch({ type: 'shuffleStreet', seed: randomStreetSeed() }),
    setEntrance: (entrance) => dispatch({ type: 'setEntrance', entrance }),
    setFrontage: (frontage) => dispatch({ type: 'setFrontage', frontage }),
    setSunSite: (site) => dispatch({ type: 'setSunSite', site }),
    setSillHeight: (id, sillHeight) => dispatch({ type: 'setSillHeight', id, sillHeight }),
    setStairsShape: (id, shape, leadIn) =>
      dispatch({ type: 'setStairsShape', id, shape, ...(leadIn !== undefined ? { leadIn } : {}) }),
    addCatalogItem: (catalogItem: CatalogItem, position) => {
      const id = nextId(catalogItem.type);
      dispatch({ type: 'addCatalogItem', catalogItem, id, ...(position ? { position } : {}) });
      return id;
    },
    removeItem: (id) => dispatch({ type: 'removeItem', id }),
    sellItems: (ids) => dispatch({ type: 'sellItems', ids }),
    setHardBudget: (on) => dispatch({ type: 'setHardBudget', on }),
    setFunds: (amount) => dispatch({ type: 'setFunds', amount }),
    clearCozy: () => dispatch({ type: 'clearCozy' }),
    duplicateItem: (id) => {
      const newId = nextId('copy');
      dispatch({ type: 'duplicateItem', sourceId: id, newId });
      return newId;
    },
    rotateItem: (id) => dispatch({ type: 'rotateItem', id }),
    moveItem: (id, x, z) => dispatch({ type: 'moveItem', id, x, z }),
    resizeItem: (id, dimension, value) => dispatch({ type: 'resizeItem', id, dimension, value }),
    updateItem: (id, patch: Partial<FurnitureItem>) => dispatch({ type: 'updateItem', id, patch }),
    setSofaShape: (id, shape: SofaShape) => dispatch({ type: 'setSofaShape', id, shape }),
    setSignalRange: (id, range) => dispatch({ type: 'setSignalRange', id, range }),
    setColor: (id, color) => dispatch({ type: 'setColor', id, color }),
    setPersonBody: (id, body) => dispatch({ type: 'setPersonBody', id, body }),
    setPersonPose: (id, pose) => dispatch({ type: 'setPersonPose', id, pose }),
    setSeatPose: (id, pose) => dispatch({ type: 'setSeatPose', id, pose }),
    setLocked: (id, locked) => dispatch({ type: 'setLocked', id, locked }),
    toggleMirror: (id) => dispatch({ type: 'toggleMirror', id }),
    toggleSwingOut: (id) => dispatch({ type: 'toggleSwingOut', id }),
    setOpeningStyle: (id, style) => dispatch({ type: 'setOpeningStyle', id, style }),
    setRotation: (id, rotation) => dispatch({ type: 'setRotation', id, rotation }),
    replaceItems: (items: FurnitureItem[]) => dispatch({ type: 'replaceItems', items }),
    addItems: (items: FurnitureItem[]) => dispatch({ type: 'addItems', items }),
    bulkSetPositions: (positions, rests) => dispatch({ type: 'bulkSetPositions', positions, ...(rests ? { rests } : {}) }),
    addInteriorWall: (wall: InteriorWall) => dispatch({ type: 'addInteriorWall', wall }),
    addInteriorWalls: (walls: readonly InteriorWall[]) => dispatch({ type: 'addInteriorWalls', walls }),
    removeInteriorWall: (id) => dispatch({ type: 'removeInteriorWall', id }),
    updateInteriorWalls: (walls) => dispatch({ type: 'updateInteriorWalls', walls }),
    clearInteriorWalls: () => dispatch({ type: 'clearInteriorWalls' }),
    toggleExteriorWall: (wallId: WallId) => dispatch({ type: 'toggleExteriorWall', wallId }),
    rotateSelection: (ids, radians) => dispatch({ type: 'rotateSelection', ids, radians }),
    transferRoom: (transfer) => dispatch({ type: 'transferRoom', transfer }),
    // The group id is rolled here so the reducer stays pure (#154).
    setGroup: (ids) => {
      const groupId = nextId('group');
      dispatch({ type: 'setGroup', ids, groupId });
      return groupId;
    },
    clearGroup: (ids) => dispatch({ type: 'clearGroup', ids }),
    setLockAll: (locked) => dispatch({ type: 'setLockAll', locked }),
    clearItems: () => dispatch({ type: 'clearItems' }),

    setActiveFloorIndex: (index) => dispatch({ type: 'setActiveFloorIndex', index }),
    addFloor: () => {
      const id = nextId('floor');
      dispatch({
        type: 'addFloor',
        floor: { id, items: [], floorColor: '#c9a57d', floorPattern: 'wood' },
      });
      return id;
    },
    duplicateFloor: (sourceIndex) => {
      const newId = nextId('floor');
      // Randomness lives here, not in the reducer: the reducer must stay pure
      // (StrictMode double-invokes updaters), so the per-duplication suffix
      // that de-collides cloned item/wall ids is passed in via the action.
      dispatch({ type: 'duplicateFloor', sourceIndex, newId, idSuffix: randomSuffix() });
      return newId;
    },
    removeFloor: (index) => dispatch({ type: 'removeFloor', index }),
    renameFloor: (index, name) => dispatch({ type: 'renameFloor', index, name }),
    reorderFloor: (from, to) => dispatch({ type: 'reorderFloor', from, to }),

    applyLayout: (next: RoomLayout) => dispatch({ type: 'applyLayout', layout: withHouseId(next) }),
    // Worked out against the house being replaced, before the dispatch (#578).
    restoreLayout: (next: RoomLayout) =>
      set((state) => {
        const index = floorIndexAfterRestore(state.layout, state.activeFloorIndex, next);
        const applied = layoutReducer(state, { type: 'applyLayout', layout: withHouseId(next) });
        return layoutReducer(applied, { type: 'setActiveFloorIndex', index });
      }),

    // Room zones (#155).
    addZone: (zone) => {
      const id = nextId('zone');
      dispatch({ type: 'addZone', zone: { ...zone, id } });
      return id;
    },
    updateZone: (id, patch) => dispatch({ type: 'updateZone', id, patch }),
    removeZone: (id) => dispatch({ type: 'removeZone', id }),

    // Pinned dimensions (#921).
    addDimension: (dimension) => {
      const id = nextId('dim');
      dispatch({ type: 'addDimension', dimension: { ...dimension, id } });
      return id;
    },
    removeDimension: (id) => dispatch({ type: 'removeDimension', id }),
    // Plan notes (#1181).
    addNote: (note) => {
      const id = nextId('note');
      dispatch({ type: 'addNote', note: { ...note, id } });
      return id;
    },
    updateNote: (id, patch) => dispatch({ type: 'updateNote', id, patch }),
    removeNote: (id) => dispatch({ type: 'removeNote', id }),
    // Garden surfaces (#924).
    addGround: (ground) => {
      const id = nextId('ground');
      dispatch({ type: 'addGround', ground: { ...ground, id } });
      return id;
    },
    updateGround: (id, patch) => dispatch({ type: 'updateGround', id, patch }),
    removeGround: (id) => dispatch({ type: 'removeGround', id }),
    // The electrical layer (#1112).
    setSwitchLinks: (id, lampIds) => dispatch({ type: 'setSwitchLinks', id, lampIds }),
    setRest: (id, rest) => dispatch({ type: 'setRest', id, rest }),
    // Take-off rates (#1105).
    setTakeoffRates: (rates) => dispatch({ type: 'setTakeoffRates', rates }),
    // Exterior extensions (#1117).
    setGroundCover: (id, cover) => dispatch({ type: 'setGroundCover', id, cover }),
    addBalcony: (balcony) => {
      const id = nextId('balcony');
      dispatch({ type: 'addBalcony', balcony: { ...balcony, id } });
      return id;
    },
    updateBalcony: (id, patch) => dispatch({ type: 'updateBalcony', id, patch }),
    removeBalcony: (id) => dispatch({ type: 'removeBalcony', id }),
    // The player's own images (#1111).
    setItemPhoto: (id, ref, floorId) => dispatch({ type: 'setItemPhoto', id, ref, floorId }),
    setSurfaceImage: (target, image, floorId) => dispatch({ type: 'setSurfaceImage', target, image, floorId }),
    setInteriorWallImage: (id, image, side, floorId) => dispatch({ type: 'setInteriorWallImage', id, image, side, floorId }),
    // Half walls (#1178).
    setInteriorWallHeight: (id, height) => dispatch({ type: 'setInteriorWallHeight', id, height }),
  };

  return {
    layout: withHouseId(INITIAL_LAYOUT),
    activeFloorIndex: 0,
    actions,
  };
});

// Raw hook for arbitrary atomic selectors:
//   const name = useLayoutStore((s) => s.layout.name);
export function useLayoutStore<T>(selector: (state: LayoutStoreState) => T): T {
  return useStore(layoutStore, selector);
}

// Convenience selector hooks -------------------------------------------------

export function useLayout(): RoomLayout {
  return useStore(layoutStore, (s) => s.layout);
}

export function useActiveFloorIndex(): number {
  return useStore(layoutStore, (s) => s.activeFloorIndex);
}

export function useActiveFloor(): FloorLayout {
  return useStore(layoutStore, (s) => {
    const { layout, activeFloorIndex } = s;
    return layout.floors[activeFloorIndex] ?? layout.floors[0] ?? INITIAL_GROUND_FLOOR;
  });
}

/**
 * What's left under the hard budget, or null when it is off (#463e). A
 * number, so a subscriber re-renders only when the amount changes.
 */
export function useBudgetRemaining(): number | null {
  return useStore(layoutStore, (s) => budgetRemaining(s.layout));
}

/** The house's funds (#609). */
export function useFunds(): number {
  return useStore(layoutStore, (s) => budgetOf(s.layout));
}

// Actions are created once and never change identity, so this hook never causes
// a re-render on its own.
export function useLayoutActions(): LayoutActions {
  return useStore(layoutStore, (s) => s.actions);
}
