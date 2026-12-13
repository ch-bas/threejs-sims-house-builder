'use client';

import {
  INITIAL_GROUND_FLOOR,
  INITIAL_LAYOUT,
  type ItemRest,
  type LayoutAction,
  type LayoutState,
  type NotePatch,
  type ZonePatch,
} from './layout-reducer';
import {
  useActiveFloorIndex,
  useLayout,
  useLayoutActions,
} from './use-layout-store';
import type { DormerInput, DormerPatch } from '../lib/dormers';
import type { BalconyPatch } from '../lib/extensions';
import type { GroundPatchEdit } from '../lib/grounds';
import type { RoomTransfer } from '../lib/room-transfer';
import type { TakeoffRatesEdit } from '../lib/takeoff-rates';
import type {
  Balcony,
  CatalogItem,
  EntranceSpec,
  FloorLayout,
  FloorPattern,
  FloorPlanFitMode,
  FloorPlanMode,
  FloorPlanTransform,
  Frontage,
  FurnitureItem,
  GroundCover,
  GroundPatch,
  InteriorWall,
  NeighbourFlag,
  OpeningStyle,
  PinnedDimension,
  PlanNote,
  RoofRidge,
  RoofStyle,
  RoomLayout,
  RoomZone,
  SofaShape,
  StairsShape,
  SunSite,
  SurfaceImage,
  TerrainSpec,
  Vec2,
  WallId,
  WallPattern,
  FootprintCutout,
  PersonBodyName,
  PersonPose,
  SeatPose,
} from '../lib/types';
import type { SurfaceTarget } from '../lib/user-images';
import type { WallPatch } from '../lib/wall-edit';
import type { WallSide } from '../lib/wall-sides';

export type { LayoutAction, LayoutState };
export { INITIAL_LAYOUT };

// ---------------------------------------------------------------------------
// Action facade
// ---------------------------------------------------------------------------

export interface LayoutActions {
  setName(name: string): void;
  setWidth(width: number): void;
  setHeight(height: number): void;
  setFloorColor(color: string): void;
  setFloorPattern(pattern: FloorPattern): void;
  setWallPattern(pattern: WallPattern): void;
  /** Active floor's storey height in metres; `null` restores the default 3 m (#202). */
  setStoreyHeight(height: number | null): void;
  setWallColor(wall: WallId, color: string | null): void;
  /** Without a side, both faces. */
  setInteriorWallColor(id: string, color: string, side?: WallSide): void;
  /** A partition's pattern (#919); without a side, both faces. */
  setInteriorWallPattern(id: string, pattern: WallPattern, side?: WallSide): void;
  /** The outer walls' outside finish (#918); `null` follows the inside again. */
  setFacadePattern(pattern: WallPattern | null): void;
  setFacadeColor(wall: WallId, color: string | null): void;
  clearFacade(): void;
  /** On the active storey, or on the storey `floorId` names (#936). */
  setFloorPlan(image: string | null, floorId?: string): void;
  setFloorPlanOpacity(opacity: number): void;
  setFloorPlanFitMode(mode: FloorPlanFitMode): void;
  /** The tracing image as the finished floor or an underlay under built walls (#920). */
  setFloorPlanMode(mode: FloorPlanMode): void;
  /** Calibrate the traced plan (#726); `null` hands it back to the fit mode. */
  setFloorPlanTransform(transform: FloorPlanTransform | null): void;
  /** The house resized to a calibrated plan's walls and every calibrated image moved by `shift`, one step (#726). */
  fitHouseToPlan(width: number, depth: number, shift: Vec2): void;
  setRoofStyle(style: RoofStyle): void;
  /** Cut a corner out of the building, or fill it back in (#727). */
  setCutout(cutout: FootprintCutout | null): void;
  setRoofColor(color: string): void;
  /** Roof pitch and a gable's ridge axis (#916); a `null` ridge runs it along the longer side. */
  setRoofPitch(pitch: number): void;
  setRoofRidge(ridge: RoofRidge | null): void;
  /** Roof dormers (#203). `addDormer` returns the new dormer's id. */
  addDormer(dormer: Omit<DormerInput, 'id'>): string;
  updateDormer(id: string, patch: DormerPatch): void;
  removeDormer(id: string): void;
  /** Sloped site (#202); `null` returns to flat ground. */
  setTerrain(terrain: TerrainSpec | null): void;
  setNeighbour(side: NeighbourFlag, present: boolean): void;
  /** Re-roll the street's seed (#310). */
  shuffleStreet(): void;
  /** Recessed entrance and street frontage (#204). */
  setEntrance(entrance: EntranceSpec | null): void;
  setFrontage(frontage: Frontage): void;
  /** The true sun's site (#1106); `null` returns to the stylised sun. */
  setSunSite(site: SunSite | null): void;
  /** A window's own sill height; `null` returns it to the shared datum. */
  setSillHeight(id: string, sillHeight: number | null): void;
  /** Straight or winder stairs (#205); `leadIn` sets the winder's extra up-flight steps. */
  setStairsShape(id: string, shape: StairsShape, leadIn?: number): void;
  addCatalogItem(catalogItem: CatalogItem, position?: { x: number; z: number }): string;
  removeItem(id: string): void;
  /** Demolish: removal that refunds 80 % under the hard budget (#463e). */
  sellItems(ids: readonly string[]): void;
  /** Switch the hard budget (#463e) on or off. */
  setHardBudget(on: boolean): void;
  /** Set the house's funds (#609); clamped to whole units in range. */
  setFunds(amount: number): void;
  /** Leave the cosy prompt (#1124): the room stays, a free house again. */
  clearCozy(): void;
  duplicateItem(id: string): string;
  rotateItem(id: string): void;
  moveItem(id: string, x: number, z: number): void;
  resizeItem(id: string, dimension: 'width' | 'depth' | 'height', value: number): void;
  updateItem(id: string, patch: Partial<FurnitureItem>): void;
  setSofaShape(id: string, shape: SofaShape): void;
  setSignalRange(id: string, range: number): void;
  setColor(id: string, color: string): void;
  /** Which of the eight bodies a placed person is (#1201). */
  setPersonBody(id: string, body: PersonBodyName): void;
  /** The still pose a placed person stands in (#1202). */
  setPersonPose(id: string, pose: PersonPose): void;
  /** How a placed sitter sits (#1216). */
  setSeatPose(id: string, pose: SeatPose): void;
  setLocked(id: string, locked: boolean): void;
  toggleMirror(id: string): void;
  /** A door opens out of the room instead of into it, or back (#917). */
  toggleSwingOut(id: string): void;
  /** A door or window type (#922). */
  setOpeningStyle(id: string, style: OpeningStyle): void;
  setRotation(id: string, rotation: number): void;
  replaceItems(items: FurnitureItem[]): void;
  addItems(items: FurnitureItem[]): void;
  /** `rests` (#1115): where a dropped item stands, a surface or the floor (null); absent leaves it to the settle rule. */
  bulkSetPositions(positions: ReadonlyMap<string, { x: number; z: number }>, rests?: ReadonlyMap<string, ItemRest | null>): void;
  addInteriorWall(wall: InteriorWall): void;
  addInteriorWalls(walls: readonly InteriorWall[]): void;
  removeInteriorWall(id: string): void;
  updateInteriorWalls(walls: readonly WallPatch[]): void;
  clearInteriorWalls(): void;
  toggleExteriorWall(wallId: WallId): void;
  rotateSelection(ids: ReadonlySet<string>, radians: number): void;
  /** Move, mirror, copy or paste a room with its walls (#925), in one undo step. */
  transferRoom(transfer: RoomTransfer): void;
  /** Persistent groups (#154). `setGroup` returns the new group's id. */
  setGroup(ids: ReadonlySet<string>): string;
  clearGroup(ids: ReadonlySet<string>): void;
  setLockAll(locked: boolean): void;
  clearItems(): void;
  setActiveFloorIndex(index: number): void;
  addFloor(): string;
  duplicateFloor(sourceIndex: number): string;
  removeFloor(index: number): void;
  renameFloor(index: number, name: string): void;
  reorderFloor(from: number, to: number): void;
  applyLayout(layout: RoomLayout): void;
  /**
   * Undo/redo's apply: `applyLayout`, then show the storey the swap concerns
   * (`floorIndexAfterRestore`, #578), in one store update.
   */
  restoreLayout(layout: RoomLayout): void;
  /** Room zones on the active floor (#155). `addZone` returns the new zone's id. */
  addZone(zone: Omit<RoomZone, 'id'>): string;
  updateZone(id: string, patch: ZonePatch): void;
  removeZone(id: string): void;
  /** A dimension pinned on the active floor (#921); returns its id. */
  addDimension(dimension: Omit<PinnedDimension, 'id'>): string;
  removeDimension(id: string): void;
  /** A text note on the active floor's plan (#1181); returns its id (refused: absent from the floor). */
  addNote(note: Omit<PlanNote, 'id'>): string;
  updateNote(id: string, patch: NotePatch): void;
  removeNote(id: string): void;
  /** Garden surfaces on the lot (#924). `addGround` returns the new surface's id. */
  addGround(ground: Omit<GroundPatch, 'id'>): string;
  updateGround(id: string, patch: GroundPatchEdit): void;
  removeGround(id: string): void;
  /** The lamps a light switch on the active floor controls (#1112). */
  setSwitchLinks(id: string, lampIds: readonly string[]): void;
  /** Stand an item on a surface's level, or on the floor (null) (#1115). */
  setRest(id: string, rest: ItemRest | null): void;
  /** The materials take-off's rates (#1105); null hands every rate back to its default. */
  setTakeoffRates(rates: TakeoffRatesEdit | null): void;
  /** A garden surface's pergola or carport (#1117); null takes it away. */
  setGroundCover(id: string, cover: GroundCover | null): void;
  /** Balconies on the active storey (#1117). `addBalcony` returns the new balcony's id. */
  addBalcony(balcony: Omit<Balcony, 'id'>): string;
  updateBalcony(id: string, patch: BalconyPatch): void;
  removeBalcony(id: string): void;
  /** A frame's, TV's or rug's own photo (#1111), by image ref; null takes it off. */
  setItemPhoto(id: string, ref: string | null, floorId?: string): void;
  /** The active storey's floor or outer walls as the player's own image (#1111); null clears. */
  setSurfaceImage(target: SurfaceTarget, image: SurfaceImage | null, floorId?: string): void;
  /** A partition's own image finish (#1111); without a side, both faces. */
  setInteriorWallImage(id: string, image: SurfaceImage | null, side?: WallSide, floorId?: string): void;
  /** A partition's height (#1178): a half wall's top in metres, null for full height. */
  setInteriorWallHeight(id: string, height: number | null): void;
}

export interface UseLayoutStateResult {
  layout: RoomLayout;
  activeFloorIndex: number;
  activeFloor: FloorLayout;
  actions: LayoutActions;
}

// ---------------------------------------------------------------------------
// Hook — thin adapter over the Zustand store (POC for issue #3)
// ---------------------------------------------------------------------------
//
// State now lives in `use-layout-store.ts`. This hook subscribes to the store
// via selectors and returns the SAME `UseLayoutStateResult` shape it always
// has, so `room-organizer.tsx` and every panel that reads through
// `useRoomEditor()` keep working with zero edits. Panels migrated to subscribe
// to the store directly bypass this adapter (and the context) entirely.
//
// The `initial` parameter is kept for signature compatibility; the store owns
// the initial state (`INITIAL_LAYOUT`), so it is unused.

export function useLayoutState(_initial: RoomLayout = INITIAL_LAYOUT): UseLayoutStateResult {
  const layout = useLayout();
  const activeFloorIndex = useActiveFloorIndex();
  const actions = useLayoutActions();

  const activeFloor = layout.floors[activeFloorIndex] ?? layout.floors[0] ?? INITIAL_GROUND_FLOOR;

  return { layout, activeFloorIndex, activeFloor, actions };
}
