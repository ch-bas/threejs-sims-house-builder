import { bookSale, budgetOf, budgetSpent, isHardBudgetOn, switchHardBudget, withFunds } from '../lib/budget';
import { catalogFields } from '../lib/catalog-variants';
import {
  DEFAULT_FLOOR_PLAN_OPACITY,
  DEFAULT_ROOF,
  FURNITURE_CATALOG,
  MAX_FLOORS,
  MAX_ITEM_DIMENSION,
  MAX_ROOM_DIMENSION,
  ROOF_STYLE_DEFAULT_COLORS,
} from '../lib/constants';
import { pricedCopy } from '../lib/copy-price';
import { clipWallToCutout, fitNewShape, roofDormersBlockCutout, withCutout } from '../lib/cutout';
import { MAX_DORMERS, clampDormer, roofWithRidge, roofWithStyle, type DormerInput, type DormerPatch } from '../lib/dormers';
import { pruneSwitchLinks, relinkedSwitch, remapSwitchLinks } from '../lib/electrical';
import { isWallFitting } from '../lib/electrical-types';
import { withBalconyAdded, withBalconyRemoved, withBalconyUpdated, withGroundCover, type BalconyPatch } from '../lib/extensions';
import { clearFacade, outsideColor, setFacadeColor, setFacadePattern } from '../lib/facade';
import { floorKeepOut } from '../lib/floor-keep-out';
import { movedFloorPlan, repairFloorPlanTransform } from '../lib/floor-plan-fit';
import { MIN_WING_SIZE, clampToFootprint, cutoutFits, cutoutRect, footprintOutline, isInsideBuilding, sameCutout, shellWalls, type ShellWall } from '../lib/footprint';
import { formatMetres } from '../lib/format';
import { withGroundAdded, withGroundRemoved, withGroundUpdated, type GroundPatchEdit } from '../lib/grounds';
import { remapGroupIds } from '../lib/groups';
import { t } from '../lib/i18n';
import { INITIAL_GROUND_FLOOR, INITIAL_LAYOUT } from '../lib/initial-layout';
import { isOpening, isWallMounted, settleWallMountedItem, snapOpeningToWall, type WallGap } from '../lib/opening-snap';
import { openingStylePatch } from '../lib/opening-style';
import { doorTrackRefusal, openingWallContext } from '../lib/opening-walls';
import { isPersonBodyName, isPersonPose, placedPersonBody, withCopiedLook } from '../lib/person-look';
import { isSeatPose, remapSeats, settleSeats, standUp } from '../lib/person-seat';
import { MAX_DIMENSIONS_PER_FLOOR, MIN_DIMENSION_LENGTH, PIN_INDOOR_TOLERANCE, clampDimension, dimensionLength, dimensionOutsideWalls, dimensionsAfterFootprint, withDimensions } from '../lib/plan-dimensions';
import { hasPlanImage, mapPlanHolders, type PlanFieldsMapper } from '../lib/plan-image-ref';
import { MAX_NOTES_PER_FLOOR, MAX_NOTES_PER_HOUSE, cleanNoteText, houseNoteCount, noteCoordinate, notesAfterFootprint, withNotes } from '../lib/plan-notes';
import { DEFAULT_ROOF_PITCH, clampRoofPitch, partyWallsHoldRidge } from '../lib/roof-shape';
import { floorRooms } from '../lib/room-detect';
import { planRoomTransfer, type RoomTransfer } from '../lib/room-transfer';
import {
  MAX_INTERIOR_WALLS_PER_FLOOR,
  MAX_ITEMS_PER_FLOOR,
  MAX_NAME_LENGTH,
  MAX_RANGE_M,
  capText,
  clampCoordinate,
  repairItem,
} from '../lib/schema';
import { clampTerrainY, isStreetSeed } from '../lib/site';
import { cleanSunSite, sameSunSite } from '../lib/solar';
import { remapRests, restsAt, settleRests, withRest, type RestSpot, type StackRoom } from '../lib/stacking';
import { MAX_STAIRS_LEAD_IN } from '../lib/stairs';
import { floorWithoutPlan, plansFollowFloors, storeyPlan, withStoreyPlan } from '../lib/storey-plans';
import { clampStoreyHeight, storeyHeight } from '../lib/storeys';
import {
  ENTRANCE_DOOR_ID,
  ENTRANCE_PROBLEM_LABELS,
  ENTRANCE_WALL_ID,
  MAX_SILL_HEIGHT,
  MIN_SILL_HEIGHT,
  clampEntrance,
  clipWallToPorch,
  entranceBackWall,
  entranceGeometry,
  entranceNewlyNearCut,
  entrancePlanOutline,
  entranceWithinStorey,
  sameEntrance,
  windowSillHeight,
} from '../lib/street';
import { withTakeoffRates, type TakeoffRatesEdit } from '../lib/takeoff-rates';
import { imageWallSide, withItemPhoto, withSurfaceImage, type SurfaceTarget } from '../lib/user-images';
import { halfWallRefusal, itemsOnRemovedWalls, planWallHeight, planWallMove, type WallPatch } from '../lib/wall-edit';
import { paintWallSide, patternWallSide, type WallSide } from '../lib/wall-sides';
import { MAX_ZONES, clampZoneRect, isRoomZone, refitZonesToRooms, sameZone, sweptStrips, zoneInPorch, zoneShapeFits } from '../lib/zones';
import type {
  Balcony,
  CatalogItem,
  DormerSpec,
  EntranceSpec,
  FloorLayout,
  FloorPattern,
  FloorPlanFields,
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

// ---------------------------------------------------------------------------
// Action union
// ---------------------------------------------------------------------------

export type LayoutAction =
  | { type: 'setName'; name: string }
  | { type: 'setWidth'; width: number }
  | { type: 'setHeight'; height: number }
  /** The house resized to a calibrated plan's walls, every storey's calibrated image moved by `shift`, in one step (#726). */
  | { type: 'fitHouseToPlan'; width: number; depth: number; shift: Vec2 }
  | { type: 'setCutout'; cutout: FootprintCutout | null }
  // floor-scoped finishes — target the active floor
  | { type: 'setFloorColor'; color: string }
  | { type: 'setFloorPattern'; pattern: FloorPattern }
  | { type: 'setWallPattern'; pattern: WallPattern }
  | { type: 'setStoreyHeight'; height: number | null }
  | { type: 'setWallColor'; wall: WallId; color: string | null }
  | { type: 'setInteriorWallColor'; id: string; color: string; side?: WallSide | undefined }
  | { type: 'setInteriorWallPattern'; id: string; pattern: WallPattern; side?: WallSide | undefined }
  // The outer walls' outside (#918); `null` hands it back to the inside finish.
  | { type: 'setFacadePattern'; pattern: WallPattern | null }
  | { type: 'setFacadeColor'; wall: WallId; color: string | null }
  | { type: 'clearFacade' }
  // floor-scoped items — target the active floor
  | { type: 'addCatalogItem'; catalogItem: CatalogItem; id: string; position?: { x: number; z: number } }
  | { type: 'removeItem'; id: string }
  | { type: 'sellItems'; ids: readonly string[] }
  | { type: 'setHardBudget'; on: boolean }
  | { type: 'setFunds'; amount: number }
  | { type: 'updateItem'; id: string; patch: Partial<FurnitureItem> }
  | { type: 'duplicateItem'; sourceId: string; newId: string }
  | { type: 'rotateItem'; id: string }
  | { type: 'moveItem'; id: string; x: number; z: number }
  | { type: 'resizeItem'; id: string; dimension: 'width' | 'depth' | 'height'; value: number }
  | { type: 'setSofaShape'; id: string; shape: SofaShape }
  | { type: 'setSignalRange'; id: string; range: number }
  | { type: 'setColor'; id: string; color: string }
  | { type: 'setPersonBody'; id: string; body: PersonBodyName }
  | { type: 'setPersonPose'; id: string; pose: PersonPose }
  | { type: 'setSeatPose'; id: string; pose: SeatPose }
  | { type: 'setLocked'; id: string; locked: boolean }
  | { type: 'toggleMirror'; id: string }
  | { type: 'toggleSwingOut'; id: string }
  | { type: 'setOpeningStyle'; id: string; style: OpeningStyle }
  | { type: 'setRotation'; id: string; rotation: number }
  | { type: 'replaceItems'; items: FurnitureItem[] }
  | { type: 'addItems'; items: FurnitureItem[] }
  | { type: 'bulkSetPositions'; positions: ReadonlyMap<string, { x: number; z: number }>; rests?: ReadonlyMap<string, ItemRest | null> }
  | { type: 'addInteriorWall'; wall: InteriorWall }
  | { type: 'addInteriorWalls'; walls: readonly InteriorWall[] }
  | { type: 'removeInteriorWall'; id: string }
  | { type: 'updateInteriorWalls'; walls: readonly WallPatch[] }
  | { type: 'toggleExteriorWall'; wallId: WallId }
  | { type: 'clearInteriorWalls' }
  | { type: 'rotateSelection'; ids: ReadonlySet<string>; radians: number }
  // Room transfer (#925): a room's walls, items and zones in one step
  | { type: 'transferRoom'; transfer: RoomTransfer }
  | { type: 'setLockAll'; locked: boolean }
  | { type: 'clearItems' }
  // floor / building operations
  | { type: 'setActiveFloorIndex'; index: number }
  | { type: 'addFloor'; floor: Omit<FloorLayout, 'name'> & { name?: string } }
  | { type: 'duplicateFloor'; sourceIndex: number; newId: string; idSuffix: string }
  | { type: 'removeFloor'; index: number }
  | { type: 'renameFloor'; index: number; name: string }
  | { type: 'reorderFloor'; from: number; to: number }
  /** On the active storey, or on the storey `floorId` names (an upload that was read meanwhile; gone, a no-op). */
  | { type: 'setFloorPlan'; image: string | null; floorId?: string }
  | { type: 'setFloorPlanOpacity'; opacity: number }
  | { type: 'setFloorPlanFitMode'; mode: FloorPlanFitMode }
  | { type: 'setFloorPlanTransform'; transform: FloorPlanTransform | null }
  | { type: 'setFloorPlanMode'; mode: FloorPlanMode }
  | { type: 'setRoofStyle'; style: RoofStyle }
  | { type: 'setRoofColor'; color: string }
  /** Roof pitch (#916): a multiplier on the rise, clamped; 1 clears it. */
  | { type: 'setRoofPitch'; pitch: number }
  /** A gable's ridge axis (#916); `null` gives it back to the longer side. */
  | { type: 'setRoofRidge'; ridge: RoofRidge | null }
  | { type: 'addDormer'; dormer: DormerInput }
  | { type: 'updateDormer'; id: string; patch: DormerPatch }
  | { type: 'removeDormer'; id: string }
  | { type: 'setTerrain'; terrain: TerrainSpec | null }
  | { type: 'setNeighbour'; side: NeighbourFlag; present: boolean }
  | { type: 'shuffleStreet'; seed: number }
  | { type: 'setEntrance'; entrance: EntranceSpec | null }
  | { type: 'setFrontage'; frontage: Frontage }
  | { type: 'setSillHeight'; id: string; sillHeight: number | null }
  | { type: 'setStairsShape'; id: string; shape: StairsShape; leadIn?: number }
  | { type: 'applyLayout'; layout: RoomLayout }
  // persistent groups (#154) — target the active floor
  | { type: 'setGroup'; ids: ReadonlySet<string>; groupId: string }
  | { type: 'clearGroup'; ids: ReadonlySet<string> }
  // room zones (#155) — target the active floor
  | { type: 'addZone'; zone: RoomZone }
  | { type: 'updateZone'; id: string; patch: ZonePatch }
  | { type: 'removeZone'; id: string }
  // pinned dimensions (#921) — target the active floor
  | { type: 'addDimension'; dimension: PinnedDimension }
  | { type: 'removeDimension'; id: string }
  // plan notes (#1181) — target the active floor
  | { type: 'addNote'; note: PlanNote }
  | { type: 'updateNote'; id: string; patch: NotePatch }
  | { type: 'removeNote'; id: string }
  // garden surfaces (#924) — on the building, not a floor
  | { type: 'addGround'; ground: GroundPatch }
  | { type: 'updateGround'; id: string; patch: GroundPatchEdit }
  | { type: 'removeGround'; id: string }
  // the true sun's site (#1106) — on the building
  | { type: 'setSunSite'; site: SunSite | null }
  // the electrical layer (#1112) — target the active floor
  | { type: 'setSwitchLinks'; id: string; lampIds: readonly string[] }
  // Free stacking (#1115): stand an item on a surface's level, or on the floor (null).
  | { type: 'setRest'; id: string; rest: ItemRest | null }
  // cosy prompts (#1124) — on the building: leave the prompt, keep the room
  | { type: 'clearCozy' }
  // materials take-off rates (#1105) — on the building
  | { type: 'setTakeoffRates'; rates: TakeoffRatesEdit | null }
  // exterior extensions (#1117): a surface's cover on the building, balconies on the active floor
  | { type: 'setGroundCover'; id: string; cover: GroundCover | null }
  | { type: 'addBalcony'; balcony: Balcony }
  | { type: 'updateBalcony'; id: string; patch: BalconyPatch }
  | { type: 'removeBalcony'; id: string }
  // the player's own images (#1111) — target the active floor
  // `floorId`: the storey the image was picked on (#1111); refused once another is active.
  | { type: 'setItemPhoto'; id: string; ref: string | null; floorId?: string | undefined }
  | { type: 'setSurfaceImage'; target: SurfaceTarget; image: SurfaceImage | null; floorId?: string | undefined }
  | { type: 'setInteriorWallImage'; id: string; image: SurfaceImage | null; side?: WallSide | undefined; floorId?: string | undefined }
  // Half walls (#1178): a partition's height on the active floor; null is full height.
  | { type: 'setInteriorWallHeight'; id: string; height: number | null };

// ---------------------------------------------------------------------------
// State shape + defaults
// ---------------------------------------------------------------------------

export interface LayoutState {
  readonly layout: RoomLayout;
  readonly activeFloorIndex: number;
}

export { INITIAL_GROUND_FLOOR, INITIAL_LAYOUT };

// ---------------------------------------------------------------------------
// Reducer
// ---------------------------------------------------------------------------

/**
 * Actions that move the street storey or the front wall. After any of them
 * the entrance's back wall and door are re-fitted (#204); applyLayout is
 * deliberately absent — undo/redo and loads must restore state verbatim.
 */
const ENTRANCE_RESYNC_ACTIONS: ReadonlySet<LayoutAction['type']> = new Set([
  'setWidth',
  'setHeight',
  'fitHouseToPlan',
  'setCutout',
  'setTerrain',
  'setStoreyHeight',
  'addFloor',
  'duplicateFloor',
  'removeFloor',
  'reorderFloor',
]);

/**
 * Actions through which the user can delete the porch door. When one of
 * them takes the door away, that intent is recorded on the entrance, so a
 * later re-fit doesn't bring the door back; a re-fit that removes the door
 * itself (a momentarily unbuildable recess, a removed storey) leaves the
 * flag alone and re-creates the door once the recess is back (#273).
 */
const DOOR_REMOVAL_ACTIONS: ReadonlySet<LayoutAction['type']> = new Set([
  'removeItem',
  'sellItems',
  'replaceItems',
  'clearItems',
]);

/**
 * Under the hard budget (#463e) nothing may push spending past the budget:
 * an edit that raises the spend over it is refused whatever its route (a
 * tile, paste, duplicate, a set). applyLayout is exempt — undo, redo and
 * loads restore verbatim — and so is switching the hard budget on over an
 * already-spent house: that raises nothing.
 */
function overHardBudget(prev: LayoutState, next: LayoutState, action: LayoutAction): boolean {
  if (!isHardBudgetOn(next.layout) || action.type === 'applyLayout' || next.layout.floors === prev.layout.floors) return false;
  const spent = budgetSpent(next.layout);
  return spent > budgetOf(next.layout) && spent > budgetSpent(prev.layout);
}

/** A zone's finish in a patch: null clears it, back to the storey's (#720). */
interface ZoneFinishPatch {
  floorPattern?: FloorPattern | null | undefined;
  floorColor?: string | null | undefined;
}

/** Where an item is stood (#1115): a surface's id and level index (`lib/stacking.ts`). */
export type ItemRest = Pick<RestSpot, 'on' | 'level'>;

export type ZonePatch = Partial<Omit<RoomZone, 'id' | 'floorPattern' | 'floorColor'>> & ZoneFinishPatch;
/** A plan note's edit (#1181): new text, a new anchor, or both. */
export type NotePatch = Partial<Pick<PlanNote, 'text' | 'x' | 'z'>>;

export function layoutReducer(state: LayoutState, action: LayoutAction): LayoutState {
  const next = reduceWithEntrance(state, action);
  // applyLayout restores verbatim: undo, redo and loads don't re-fit.
  if (next === state || action.type === 'applyLayout') return next;
  return withSeatsSettled(state, withRestsSettled(state, withSwitchLinksPruned(state, followRooms(state, next, action))));
}

/**
 * Placed sitters (#1216), in the edit's own step: on every storey whose
 * items changed, a person dropped over a free seat place sits on it, and a
 * sitter whose seat moved, turned, was resized or went stands up where it
 * was (`settleSeats`). When the settling undoes the whole edit (a sitter
 * nudged and snapped back to its place), the state before it is returned:
 * no undo entry, no autosave.
 */
function withSeatsSettled(before: LayoutState, state: LayoutState): LayoutState {
  const previous = new Map(before.layout.floors.map((floor) => [floor.id, floor]));
  let changed = false;
  const floors = state.layout.floors.map((floor, index) => {
    const old = previous.get(floor.id);
    if (old?.items === floor.items) return floor;
    // The storey's keep-out only when someone stands up.
    const room = () => ({
      width: state.layout.width,
      depth: state.layout.height,
      context: { keepOut: floorKeepOut(state.layout, index), interiorWalls: floor.interiorWalls, storeyHeight: storeyHeight(floor) },
    });
    const items = settleSeats(old?.items, floor.items, room);
    if (items === floor.items) return floor;
    changed = true;
    return { ...floor, items };
  });
  if (!changed) return state;
  const settled = { ...state, layout: { ...state.layout, floors } };
  return undoesEdit(before, settled) ? before : settled;
}

/** Whether `after` holds just what `before` did: the same storeys' items, item by item, and nothing else changed. */
function undoesEdit(before: LayoutState, after: LayoutState): boolean {
  const a = before.layout;
  const b = after.layout;
  if (a.floors.length !== b.floors.length) return false;
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof RoomLayout>) {
    if (key !== 'floors' && a[key] !== b[key]) return false;
  }
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)]) as Set<keyof LayoutState>) {
    if (key !== 'layout' && before[key] !== after[key]) return false;
  }
  return a.floors.every((floor, index) => {
    const other = b.floors[index]!;
    if (floor === other) return true;
    for (const key of new Set([...Object.keys(floor), ...Object.keys(other)]) as Set<keyof FloorLayout>) {
      if (key !== 'items' && floor[key] !== other[key]) return false;
    }
    return floor.items.length === other.items.length && floor.items.every((item, i) => item === other.items[i]);
  });
}

/**
 * Free stacking (#1115), in the edit's own step: on every storey whose items
 * changed, a moved parent carries its children, a removed one drops them,
 * and a child off its surface lands on the one under it or on the floor
 * (`settleRests`). The state itself when nothing rests differently.
 */
function withRestsSettled(before: LayoutState, state: LayoutState): LayoutState {
  const previous = new Map(before.layout.floors.map((floor) => [floor.id, floor.items]));
  let changed = false;
  const floors = state.layout.floors.map((floor) => {
    const old = previous.get(floor.id);
    if (old === floor.items) return floor;
    const items = settleRests(old, floor.items, stackRoom(state.layout, floor));
    if (items === floor.items) return floor;
    changed = true;
    return { ...floor, items };
  });
  return changed ? { ...state, layout: { ...state.layout, floors } } : state;
}

/**
 * A switch's links follow its storey (#1112): a lamp that left a storey (sold,
 * removed, cleared, replaced) leaves every switch there. Only storeys whose
 * items changed are looked at; the state itself when no link goes.
 */
function withSwitchLinksPruned(before: LayoutState, state: LayoutState): LayoutState {
  const previous = new Set(before.layout.floors.map((floor) => floor.items));
  let changed = false;
  const floors = state.layout.floors.map((floor) => {
    if (previous.has(floor.items)) return floor;
    const items = pruneSwitchLinks(floor.items);
    if (items === floor.items) return floor;
    changed = true;
    return { ...floor, items };
  });
  return changed ? { ...state, layout: { ...state.layout, floors } } : state;
}

function reduceWithEntrance(state: LayoutState, action: LayoutAction): LayoutState {
  const next = reduceLayout(state, action);
  if (overHardBudget(state, next, action)) return state;
  const entrance = next.layout.entrance;
  if (next === state || !entrance) return next;
  if (DOOR_REMOVAL_ACTIONS.has(action.type) && entrance.door === undefined) {
    if (findEntranceDoor(state.layout.floors) && !findEntranceDoor(next.layout.floors)) {
      return { ...next, layout: { ...next.layout, entrance: { ...entrance, door: false } } };
    }
    return next;
  }
  if (!ENTRANCE_RESYNC_ACTIONS.has(action.type)) return next;
  // The pre-action layout is the fallback for the door and the wall's
  // colour: removeFloor takes the street storey away with them on it.
  const layout = syncEntrance(next.layout, entrance, state.layout);
  return layout === next.layout ? next : { ...next, layout };
}

function reduceLayout(state: LayoutState, action: LayoutAction): LayoutState {
  switch (action.type) {
    // -- building-level properties ------------------------------------------
    case 'setName':
      return withLayout(state, (layout) => {
        const name = capName(action.name);
        return layout.name === name ? layout : { ...layout, name };
      });
    // Width/height must be clamped here, not only in normaliseLayout: an
    // out-of-range dimension that reaches localStorage fails schema validation
    // on the next load, and the fallback layout then autosaves over the
    // user's house (#113). Openings and zones follow the new footprint (#431).
    case 'setWidth':
      return withLayout(state, (layout) => {
        const width = clampRoomDimension(action.width);
        return width === layout.width ? layout : pinsFollowFootprint(layout, refitFootprint(layout, width, layout.height));
      });
    case 'setHeight':
      return withLayout(state, (layout) => {
        const height = clampRoomDimension(action.height);
        return height === layout.height ? layout : pinsFollowFootprint(layout, refitFootprint(layout, layout.width, height));
      });
    // Both sides at once, as a resize from Room settings would refit them,
    // and refused whole (the images stay put) when the cut can't take the
    // size. Every storey's calibrated image moves by the same shift, so
    // stacked scans stay lined up; what is drawn over them stays put.
    case 'fitHouseToPlan': {
      const width = clampRoomDimension(action.width);
      const depth = clampRoomDimension(action.depth);
      const before = state.layout;
      const plan = storeyPlan(before, state.activeFloorIndex);
      if (!hasPlanImage(plan) || !plan.floorPlanTransform) return state;
      const sized = width === before.width && depth === before.height
        ? state
        : resizeRefusal(before, width, depth) === null
          ? withLayout(state, (layout) => pinsFollowFootprint(layout, refitFootprint(layout, width, depth)))
          : null;
      if (!sized) return state;
      const { x: dx, z: dz } = action.shift;
      return withLayout(sized, (layout) =>
        mapPlanHolders(layout, (fields) => {
          const current = fields.floorPlanTransform;
          if (!current || !hasPlanImage(fields)) return fields;
          const moved = movedFloorPlan(current, dx, dz);
          return moved === current ? fields : withPlanTransform(fields, moved);
        })
      );
    }

    // -- site (#202) -------------------------------------------------------
    // Clamped here too, so an out-of-range slope can't reach the save and
    // fail validation on the next load (#113). `null` returns to flat ground.
    case 'setTerrain':
      return withLayout(state, (layout) => {
        if (action.terrain === null) {
          if (layout.terrain === undefined) return layout;
          const { terrain: _flat, ...rest } = layout;
          return rest;
        }
        const terrain = clampTerrain(action.terrain);
        // A re-typed value keeps identity: no undo entry, no autosave (#279).
        if (layout.terrain?.frontY === terrain.frontY && layout.terrain.backY === terrain.backY) return layout;
        return { ...layout, terrain };
      });
    // A recessed entrance (#204) owns an interior wall across the back of the
    // recess and, when first added, an ordinary door on it. Both follow the
    // recess as it's resized or moved, onto whichever storey meets the street.
    // A corner out of the building (#727), on every storey; see lib/cutout.ts.
    case 'setCutout':
      return withLayout(state, (layout) => pinsFollowFootprint(layout, withCutout(layout, action.cutout)));
    case 'setEntrance':
      return withLayout(state, (layout) => (entranceRefusal(layout, action.entrance) === null ? syncEntrance(layout, action.entrance) : layout));
    // The true sun's site (#1106): cleaned to range; `null` returns to the
    // stylised sun. An unchanged site keeps identity (no undo entry).
    case 'setSunSite':
      return withLayout(state, (layout) => {
        if (action.site === null) {
          if (layout.sunSite === undefined) return layout;
          const { sunSite: _none, ...rest } = layout;
          return rest;
        }
        const sunSite = cleanSunSite(action.site);
        if (!sunSite || sameSunSite(layout.sunSite, sunSite)) return layout;
        return { ...layout, sunSite };
      });
    case 'setFrontage':
      return withLayout(state, (layout) => {
        if ((layout.frontage ?? 'garden') === action.frontage) return layout;
        if (action.frontage === 'pavement') return { ...layout, frontage: 'pavement' };
        const { frontage: _garden, ...rest } = layout;
        return rest;
      });

    // Party walls and street rows (#202, #310). The field is dropped once
    // nothing is left in it; a seed on its own is kept so the street comes
    // back as it was when a flag is switched on again.
    case 'setNeighbour':
      return withLayout(state, (layout) => {
        if ((layout.neighbours?.[action.side] === true) === action.present) return layout;
        const neighbours = { ...layout.neighbours };
        if (action.present) neighbours[action.side] = true;
        else delete neighbours[action.side];
        // A house joining a terrace gives up a north–south ridge (#916), in
        // the same step, its dormers turning with it.
        if (layout.roof?.ridge === 'z' && partyWallsHoldRidge(neighbours)) {
          return { ...layout, neighbours, roof: roofWithRidge(layout.roof, undefined, layout.width, layout.height) };
        }
        if (Object.keys(neighbours).length > 0) return { ...layout, neighbours };
        const { neighbours: _none, ...rest } = layout;
        return rest;
      });
    // The seed is rolled by the caller (lib/street-row.ts `randomStreetSeed`)
    // so the reducer stays pure; the same seed again is a no-op (#310).
    case 'shuffleStreet':
      return withLayout(state, (layout) => {
        if (!isStreetSeed(action.seed) || layout.neighbours?.seed === action.seed) return layout;
        return { ...layout, neighbours: { ...layout.neighbours, seed: action.seed } };
      });

    // -- floor-scoped finishes ----------------------------------------------
    // Re-picking the active swatch keeps identity: no undo entry (#416).
    case 'setFloorColor':
      return withActiveFloor(state, (floor) =>
        sameColour(floor.floorColor, action.color) ? floor : { ...floor, floorColor: action.color }
      );
    case 'setFloorPattern':
      return withActiveFloor(state, (floor) =>
        (floor.floorPattern ?? 'solid') === action.pattern ? floor : { ...floor, floorPattern: action.pattern }
      );
    case 'setWallPattern':
      return withActiveFloor(state, (floor) =>
        (floor.wallPattern ?? 'solid') === action.pattern ? floor : { ...floor, wallPattern: action.pattern }
      );
    // Clamped like the room dimensions: an out-of-range height reaching
    // localStorage would fail validation on the next load (#113, #202).
    // `null` restores the default storey by dropping the field.
    case 'setStoreyHeight':
      return withActiveFloor(state, (floor) => {
        if (action.height === null) {
          if (floor.height === undefined) return floor;
          const { height: _dropped, ...rest } = floor;
          return rest;
        }
        const height = clampStoreyHeight(action.height);
        // Re-typing the height a floor already has — explicit or the 3 m
        // default — is a no-op: storing an explicit default would add a
        // Reset button and change the stair rise for nothing (#279).
        return storeyHeight(floor) === height ? floor : { ...floor, height };
      });
    case 'setWallColor':
      return withActiveFloor(state, (floor) => {
        const stored = floor.wallColors?.[action.wall];
        if ((action.color ?? undefined) === stored) return floor;
        // A wall never painted shows the unpainted colour, and its swatch is the
        // ringed one: picking it is no edit, and nothing is stored for it.
        if (action.color !== null && sameColour(stored ?? outsideColor({}, action.wall), action.color)) return floor;
        const next = { ...(floor.wallColors ?? {}) };
        if (action.color === null) delete next[action.wall];
        else next[action.wall] = action.color;
        return { ...floor, wallColors: next };
      });
    case 'setFacadePattern':
      return withActiveFloor(state, (floor) => setFacadePattern(floor, action.pattern));
    case 'setFacadeColor':
      return withActiveFloor(state, (floor) => setFacadeColor(floor, action.wall, action.color));
    case 'clearFacade':
      return withActiveFloor(state, clearFacade);
    case 'setInteriorWallColor':
      return withActiveFloor(state, (floor) => {
        const walls = floor.interiorWalls;
        if (!walls) return floor;
        let changed = false;
        const painted = walls.map((wall) => {
          if (wall.id !== action.id) return wall;
          const next = paintWallSide(wall, action.color, action.side);
          if (next !== wall) changed = true;
          return next;
        });
        return changed ? { ...floor, interiorWalls: painted } : floor;
      });
    case 'setInteriorWallPattern':
      return withActiveFloor(state, (floor) => {
        const walls = floor.interiorWalls;
        const index = walls?.findIndex((wall) => wall.id === action.id) ?? -1;
        const wall = walls?.[index];
        if (!walls || !wall) return floor;
        const next = patternWallSide(wall, action.pattern, action.side);
        return next === wall ? floor : { ...floor, interiorWalls: walls.map((each, i) => (i === index ? next : each)) };
      });

    // -- floor plan ---------------------------------------------------------
    // Each storey's own (#936): every case below edits the active storey's
    // plan fields (`withStoreyPlan`), the house's for the ground floor.
    case 'setFloorPlan': {
      const { image } = action;
      const index = action.floorId === undefined ? state.activeFloorIndex : state.layout.floors.findIndex((floor) => floor.id === action.floorId);
      if (index < 0) return state;
      // A calibration belongs to its image (#726): another image, or none, drops it.
      if (image === null) {
        return withPlan(state, index, (plan) => {
          if (plan.floorPlanImage === undefined && plan.floorPlanImageRef === undefined && plan.floorPlanTransform === undefined && plan.floorPlanMode === undefined) return plan;
          const next = { ...plan };
          delete next.floorPlanImage;
          // A stored image's ref goes with it (#936).
          delete next.floorPlanImageRef;
          delete next.floorPlanTransform;
          // The next upload starts as the drawing again (#920).
          delete next.floorPlanMode;
          return next;
        });
      }
      return withPlan(state, index, (plan) => {
        if (plan.floorPlanImage === image) return plan;
        const next = { ...plan, floorPlanImage: image };
        delete next.floorPlanTransform;
        // The ref named the image this one replaces (#936).
        delete next.floorPlanImageRef;
        return next;
      });
    }
    case 'setFloorPlanTransform':
      return withPlan(state, state.activeFloorIndex, (plan) => withPlanTransform(plan, action.transform));
    // Clamped like every other channel the schema bounds (#418). A plan that
    // stores no opacity or fit shows the default: that value again is no edit.
    case 'setFloorPlanOpacity':
      return withPlan(state, state.activeFloorIndex, (plan) => {
        if (!Number.isFinite(action.opacity)) return plan;
        const opacity = Math.min(1, Math.max(0, action.opacity));
        return (plan.floorPlanOpacity ?? DEFAULT_FLOOR_PLAN_OPACITY) === opacity ? plan : { ...plan, floorPlanOpacity: opacity };
      });
    case 'setFloorPlanFitMode':
      return withPlan(state, state.activeFloorIndex, (plan) =>
        (plan.floorPlanFitMode ?? 'stretch') === action.mode ? plan : { ...plan, floorPlanFitMode: action.mode }
      );
    // The drawing or an underlay (#920): 'drawing' is stored as no key, as old saves have it.
    case 'setFloorPlanMode':
      return withPlan(state, state.activeFloorIndex, (plan) => {
        if (!hasPlanImage(plan)) return plan;
        if (action.mode === 'underlay') return plan.floorPlanMode === 'underlay' ? plan : { ...plan, floorPlanMode: 'underlay' };
        // An explicit 'drawing' (a file can carry one) is the same picture: no change, no undo entry.
        if (plan.floorPlanMode === undefined || plan.floorPlanMode === 'drawing') return plan;
        const next = { ...plan };
        delete next.floorPlanMode;
        return next;
      });

    // -- roof ---------------------------------------------------------------
    // A roof-less house (a migrated legacy save) renders as style 'none', so
    // both actions start from that: picking a colour must not add a roof (#428).
    case 'setRoofStyle':
      return withLayout(state, (layout) => {
        if ((layout.roof?.style ?? 'none') === action.style) return layout;
        const roof = roofWithStyle(layout.roof ?? { style: 'none' }, action.style, layout.width, layout.height);
        // A gable or hipped roof over an L builds no dormers (#785): kept ones go in the same step.
        if (layout.cutout && roofDormersBlockCutout(roof)) {
          const { dormers: _gone, ...rest } = roof;
          return { ...layout, roof: rest };
        }
        return { ...layout, roof };
      });
    case 'setRoofColor':
      return withLayout(state, (layout) => {
        // A roof with no colour of its own shows its style's: that one again is no edit.
        if (sameColour(layout.roof?.color ?? ROOF_STYLE_DEFAULT_COLORS[layout.roof?.style ?? 'none'], action.color)) return layout;
        return { ...layout, roof: { ...(layout.roof ?? { style: 'none' }), color: action.color } };
      });

    // Pitch and ridge (#916), like the colour, don't add a roof to a roof-less
    // house. Turning the ridge moves or drops the dormers in the same step.
    case 'setRoofPitch':
      return withLayout(state, (layout) => {
        const roof = layout.roof ?? { style: 'none' as const };
        const pitch = clampRoofPitch(action.pitch);
        if ((roof.pitch ?? DEFAULT_ROOF_PITCH) === pitch) return layout;
        const { pitch: _old, ...rest } = roof;
        return { ...layout, roof: pitch === DEFAULT_ROOF_PITCH ? rest : { ...rest, pitch } };
      });

    case 'setRoofRidge':
      return withLayout(state, (layout) => {
        // Attached houses east or west rule out a north–south ridge (#916).
        if (action.ridge === 'z' && partyWallsHoldRidge(layout.neighbours)) return layout;
        const roof = layout.roof ?? { style: 'none' as const };
        const next = roofWithRidge(roof, action.ridge ?? undefined, layout.width, layout.height);
        return next === roof ? layout : { ...layout, roof: next };
      });

    // -- dormers (#203) -----------------------------------------------------
    // Clamped on the way in so a stray value can't fail validation on reload.
    case 'addDormer':
      return withLayout(state, (layout) => {
        const dormers = layout.roof?.dormers ?? [];
        // A dormer stands only on a rectangle's slope: an L takes none (#785).
        if (dormers.length >= MAX_DORMERS || layout.cutout) return layout;
        const roof = layout.roof ?? DEFAULT_ROOF;
        return { ...layout, roof: { ...roof, dormers: [...dormers, clampDormer(action.dormer)] } };
      });
    case 'updateDormer':
      return withLayout(state, (layout) => {
        const dormers = layout.roof?.dormers;
        if (!layout.roof || !dormers?.some((d) => d.id === action.id)) return layout;
        // The dormer it already is, after clamping, is no edit: no undo entry.
        let changed = false;
        const next = dormers.map((d) => {
          if (d.id !== action.id) return d;
          const patched = clampDormer({ ...d, ...action.patch, id: d.id });
          if (sameDormer(d, patched)) return d;
          changed = true;
          return patched;
        });
        return changed ? { ...layout, roof: { ...layout.roof, dormers: next } } : layout;
      });
    case 'removeDormer':
      return withLayout(state, (layout) => {
        const dormers = layout.roof?.dormers;
        if (!layout.roof || !dormers?.some((d) => d.id === action.id)) return layout;
        const next = dormers.filter((d) => d.id !== action.id);
        if (next.length > 0) return { ...layout, roof: { ...layout.roof, dormers: next } };
        const { dormers: _none, ...roof } = layout.roof;
        return { ...layout, roof };
      });

    // -- item CRUD ----------------------------------------------------------
    case 'addCatalogItem': {
      // A NaN position slips through clampPosition and makes the save
      // unreadable on the next load (#593).
      if (action.position && !isFinitePosition(action.position)) return state;
      const placed: FurnitureItem = {
        // The entry's colour list stays in the catalogue (#621).
        ...catalogFields(action.catalogItem),
        id: action.id,
        locked: true,
        position: clampPosition(action.position ?? { x: 0, z: 0 }),
        rotation: 0,
        ...(action.catalogItem.type === 'sofa' ? { sofaShape: 'standard' as const } : {}),
      };
      return withActiveFloor(state, (floor) => {
        if (!hasRoomFor(floor.items, 1, MAX_ITEMS_PER_FLOOR, ENTRANCE_DOOR_ID)) return floor;
        // A new person is the body the catalogue card showed (#1201): the
        // tile's own pick while nobody on the storey has it, else the
        // storey's next. A drag carries only the key, and a ghost kept for
        // several placements (Shift) keeps the tile's first pick.
        const newItem: FurnitureItem = placed.type === 'person' ? { ...placed, personBody: placedPersonBody(placed.personBody, floor.items) } : placed;
        return { ...floor, items: [...floor.items, newItem] };
      });
    }

    // Locks protect geometry, not existence: every item is locked after
    // placement and after a drag, so removal ignores the lock.
    case 'removeItem':
      return withActiveFloor(state, (floor) => {
        if (!floor.items.some((item) => item.id === action.id)) return floor;
        return { ...floor, items: floor.items.filter((item) => item.id !== action.id) };
      });

    // Demolish (#463e): removal that, under the hard budget, refunds
    // SELL_BACK_RATE of the price — the rest is booked to the write-off, so
    // "spent" stays derived from the house (lib/budget.ts). Budget off, it is
    // plain removal. Like removeItem it ignores locks (#358).
    case 'sellItems': {
      const floor = state.layout.floors[state.activeFloorIndex];
      if (!floor) return state;
      const ids = new Set(action.ids);
      const sold = floor.items.filter((item) => ids.has(item.id));
      if (sold.length === 0) return state;
      const next = withActiveFloor(state, (current) => ({
        ...current,
        items: current.items.filter((item) => !ids.has(item.id)),
      }));
      return withSale(state, next, sold);
    }

    case 'setHardBudget':
      // Off keeps the field, write-off and funds, so off-and-on can't wipe
      // sale losses and a sale while off is still booked (#609).
      return withLayout(state, (layout) => switchHardBudget(layout, action.on));

    case 'clearCozy':
      // Leaving a cosy prompt keeps everything built; costs and room stars
      // come back with the free house. Undoable like any edit.
      return withLayout(state, (layout) => {
        if (!layout.cozy) return layout;
        const { cozy: _left, ...free } = layout;
        return free;
      });

    case 'setFunds':
      // Lowering the funds under what is already spent is allowed, like
      // switching the hard budget on over a spent house: it buys nothing.
      return withLayout(state, (layout) => withFunds(layout, action.amount));

    case 'updateItem':
      return patchItem(state, action.id, () => action.patch);

    case 'duplicateItem':
      return withActiveFloor(state, (floor) => {
        const source = floor.items.find((item) => item.id === action.sourceId);
        if (!source || !hasRoomFor(floor.items, 1, MAX_ITEMS_PER_FLOOR, ENTRANCE_DOOR_ID)) return floor;
        const position = source.position ?? { x: 0, z: 0 };
        const offset = { x: position.x + 0.5, z: position.z + 0.5 };
        // The raw +0.5/+0.5 offset stranded duplicated doors/windows/cameras
        // off their wall and pushed copies near the +x/+z walls outside the
        // room (#116): wall-mounted copies re-snap onto the wall (shifted
        // along it) and indoor items clamp to the footprint. Outdoor items
        // belong outside and keep the raw offset.
        const settled = settleWallMountedItem(
          source,
          offset,
          state.layout.width,
          state.layout.height,
          floor.interiorWalls ?? [],
          activeFrontGap(state),
          state.layout.cutout
        );
        // A copy of a free piece is bought at its catalogue price (#1132).
        // A copy of a person looks like its source (#1201).
        const priced = pricedCopy(withCopiedLook(source));
        const copy: FurnitureItem = settled
          ? { ...priced, id: action.newId, ...settled }
          : {
              ...priced,
              id: action.newId,
              position:
                source.category === 'outdoor'
                  ? clampPosition(offset)
                  : clampToFootprint(source, offset, state.layout.width, state.layout.height, state.layout.cutout),
            };
        // A duplicate is a loose copy: it must not join the source's group
        // (#154). Paste remaps groups instead — see lib/clipboard.ts. It is
        // about to be moved, so it starts unlocked, as a pasted copy does (#353).
        delete copy.groupId;
        delete copy.locked;
        // A door or window's copy needs room for its own track and must not
        // land in another's barn rail or pocket (#1034).
        if ((copy.type === 'door' || copy.type === 'window') && doorTrackRefusal(copy, floor.items, openingWallContext(state.layout, state.activeFloorIndex), floor.interiorWalls ?? []) !== null) return floor;
        return { ...floor, items: [...floor.items, copy] };
      });

    // Geometry mutations enforce the lock IN the reducer (same strategy as
    // bulkSetPositions' #115 guard) and re-run the wall settle rule, so no
    // panel or future caller can move a locked item or strand a door,
    // window, or camera off its wall (#209, #210). `updateItem` stays
    // lock-unguarded on purpose — it is the internal channel for derived
    // placement (drag settles, camera reseats) — but like every patch it is
    // range-checked and can't move the entrance door (see patchItem).
    case 'rotateItem':
      return patchItem(state, action.id, keepsDoorTrack(state, (item) => {
        if (item.locked) return null;
        // Flush cameras only face in or out along their wall's normal —
        // step π; everything else quarter-turns (same rule as the viewport
        // rotate handler).
        const step =
          item.type === 'security-camera' && !item.cameraBracket ? Math.PI : Math.PI / 2;
        const rotation = ((item.rotation ?? 0) + step) % (Math.PI * 2);
        const settled = item.position
          ? settleWallMountedItem(
              { ...item, rotation },
              item.position,
              state.layout.width,
              state.layout.height,
              activeInteriorWalls(state),
              activeFrontGap(state),
              state.layout.cutout
            )
          : null;
        return { rotation, ...settled };
      }));

    case 'moveItem':
      return patchItem(state, action.id, keepsDoorTrack(state, (item) => {
        if (item.locked) return null;
        const position = { x: action.x, z: action.z };
        const settled = settleWallMountedItem(
          item,
          position,
          state.layout.width,
          state.layout.height,
          activeInteriorWalls(state),
          activeFrontGap(state),
          state.layout.cutout
        );
        return settled ?? { position };
      }));

    case 'resizeItem':
      return patchItem(state, action.id, keepsHalfWall(state, keepsDoorTrack(state, (item) => {
        // Clamp like the room dimensions (#113): a non-finite or oversized
        // value that reached localStorage would fail schema validation on
        // the next load and cost the whole save.
        if (item.locked || !Number.isFinite(action.value)) return null;
        const value = clampItemDimension(action.value);
        const resized = { ...item, [action.dimension]: value };
        // A deeper flush camera or a wider door re-seats on its wall like
        // any other geometry change (#408); height never moves the footprint.
        const settled =
          action.dimension !== 'height' && item.position
            ? settleWallMountedItem(
                resized,
                item.position,
                state.layout.width,
                state.layout.height,
                activeInteriorWalls(state),
                activeFrontGap(state),
                state.layout.cutout
              )
            : null;
        return { [action.dimension]: value, ...settled };
      })));

    // The shape changes the footprint: geometry, so refused while locked
    // like the stairs shape (#209, #636).
    // A sofa that stores no shape is the standard one: picking Standard on
    // it is no edit, like the Solid pattern on an unpatterned wall (#1324).
    case 'setSofaShape':
      return patchItem(state, action.id, (item) =>
        item.locked || (item.sofaShape ?? 'standard') === action.shape ? null : { sofaShape: action.shape }
      );

    case 'setSillHeight':
      return patchItem(state, action.id, keepsHalfWall(state, (item) => {
        // Geometry like a resize: refused while locked (#209), clamped (#113).
        if (item.locked || item.type !== 'window') return null;
        if (action.sillHeight === null) return item.sillHeight === undefined ? null : { sillHeight: undefined };
        if (!Number.isFinite(action.sillHeight)) return null;
        const sillHeight = Math.min(MAX_SILL_HEIGHT, Math.max(MIN_SILL_HEIGHT, action.sillHeight));
        // The sill a window already has, stored or the default, is no edit.
        return windowSillHeight(item) === sillHeight ? null : { sillHeight };
      }));

    // Stair shape changes the flight and the hole above it — geometry, so
    // refused while locked (#209); the lead-in is clamped to the step count.
    case 'setStairsShape':
      return patchItem(state, action.id, (item) => {
        if (item.locked || item.type !== 'stairs') return null;
        if (action.shape === 'straight') {
          if ((item.stairsShape ?? 'straight') === 'straight' && item.stairsLeadIn === undefined) return null;
          return { stairsShape: undefined, stairsLeadIn: undefined };
        }
        if (action.shape !== 'winder') {
          // An L or U on a landing (#1180): no lead-in, the landing splits the flights.
          if (item.stairsShape === action.shape && item.stairsLeadIn === undefined) return null;
          return { stairsShape: action.shape, stairsLeadIn: undefined };
        }
        const leadIn = action.leadIn ?? item.stairsLeadIn ?? 0;
        const clamped = Number.isFinite(leadIn) ? Math.max(0, Math.min(MAX_STAIRS_LEAD_IN, Math.round(leadIn))) : 0;
        if (item.stairsShape === 'winder' && (item.stairsLeadIn ?? 0) === clamped) return null;
        return { stairsShape: 'winder', stairsLeadIn: clamped === 0 ? undefined : clamped };
      });

    case 'setSignalRange':
      return patchItem(state, action.id, () => ({ signalRange: action.range }));

    case 'setColor':
      return patchItem(state, action.id, (item) => (sameColour(item.color, action.color) ? null : { color: action.color }));

    // Who a placed person is (#1201): looks, not geometry, so a lock doesn't refuse it, like a colour.
    case 'setPersonBody':
      return patchItem(state, action.id, (item) =>
        item.type !== 'person' || !isPersonBodyName(action.body) ? null : { personBody: action.body }
      );

    // The still pose a placed person stands in (#1202): looks too, so a lock doesn't refuse it.
    // A sitter given a standing pose stands up in the same step (#1216).
    case 'setPersonPose':
      return withActiveFloor(state, (floor) => {
        const person = floor.items.find((item) => item.id === action.id);
        if (!person || person.type !== 'person' || !isPersonPose(action.pose)) return floor;
        if (person.sitsOn === undefined) {
          if (person.personPose === action.pose) return floor;
          return { ...floor, items: floor.items.map((item) => (item === person ? { ...item, personPose: action.pose } : item)) };
        }
        const room = {
          width: state.layout.width,
          depth: state.layout.height,
          context: { keepOut: floorKeepOut(state.layout, state.activeFloorIndex), interiorWalls: floor.interiorWalls, storeyHeight: storeyHeight(floor) },
        };
        const seat = floor.items.find((item) => item.id === person.sitsOn);
        const up = { ...standUp(person, floor.items, room, { seat }), personPose: action.pose };
        return { ...floor, items: floor.items.map((item) => (item === person ? up : item)) };
      });

    // How a placed sitter sits (#1216): looks, so a lock doesn't refuse it; refused for one standing.
    case 'setSeatPose':
      return patchItem(state, action.id, (item) => {
        if (item.type !== 'person' || item.sitsOn === undefined || !isSeatPose(action.pose)) return null;
        return { seatPose: action.pose === 'sitting' ? undefined : action.pose };
      });

    case 'setLocked':
      // An item that stores no lock is unlocked: unlocking it is no edit.
      return patchItem(state, action.id, (item) => ((item.locked === true) === action.locked ? null : { locked: action.locked }));

    // Mirroring a winder moves its stairwell hole — geometry, so locked
    // items refuse it (#408).
    case 'toggleMirror':
      return patchItem(state, action.id, keepsDoorTrack(state, (item) => (item.locked ? null : { mirrored: !item.mirrored })));

    // Which side of the wall a door opens to (#917): locked like Mirror, beside which it sits.
    case 'toggleSwingOut':
      return patchItem(state, action.id, (item) =>
        item.locked || item.type !== 'door' ? null : { swingOut: item.swingOut ? undefined : true }
      );

    // A door or window type (#922): it changes the mesh and, for a door,
    // the swing, so a locked item refuses it like Mirror.
    // It takes the new type's name, price and size (`openingStylePatch`); a
    // dearer type is refused over a hard budget like any purchase, and a new
    // width re-seats the opening on its wall like a resize (#408).
    case 'setOpeningStyle':
      return patchItem(state, action.id, keepsHalfWall(state, keepsDoorTrack(state, (item) => {
        if (item.locked) return null;
        const patch = openingStylePatch(item, action.style);
        if (!patch) return null;
        const settled = item.position
          ? settleWallMountedItem(
              { ...item, ...patch } as FurnitureItem,
              item.position,
              state.layout.width,
              state.layout.height,
              activeInteriorWalls(state),
              activeFrontGap(state),
              state.layout.cutout
            )
          : null;
        return { ...patch, ...settled };
      })));

    case 'setRotation':
      // Raw on purpose apart from the lock: this is the channel the camera
      // handlers use to set an exact facing before reseating. A door or
      // window settles back on its wall's axis: one turned across it stood
      // alone, and no wall owned it any more (#740).
      return patchItem(state, action.id, keepsDoorTrack(state, (item) => {
        if (item.locked) return null;
        if (!(isOpening(item.type) || isWallFitting(item.type)) || !item.position) return { rotation: action.rotation };
        const settled = settleWallMountedItem(
          { ...item, rotation: action.rotation },
          item.position,
          state.layout.width,
          state.layout.height,
          activeInteriorWalls(state),
          activeFrontGap(state),
          state.layout.cutout
        );
        return { rotation: action.rotation, ...settled };
      }));

    // -- bulk item operations -----------------------------------------------
    // Surprise and auto-arrange. Whatever leaves the floor (an id the new
    // list doesn't carry) is sold back under the hard budget, like Demolish
    // (#534); items that stay, merely moved, cost nothing.
    case 'replaceItems': {
      if (!action.items.every(hasFinitePlacement)) return state;
      if (!hasRoomFor(action.items, 0, MAX_ITEMS_PER_FLOOR, ENTRANCE_DOOR_ID)) return state;
      const kept = new Set(action.items.map((item) => item.id));
      const sold = state.layout.floors[state.activeFloorIndex]?.items.filter((item) => !kept.has(item.id)) ?? [];
      const next = withActiveFloor(state, (floor) => ({ ...floor, items: action.items.map(boundItem) }));
      return withSale(state, next, sold);
    }

    case 'addItems':
      if (!action.items.every(hasFinitePlacement)) return state;
      return withActiveFloor(state, (floor) =>
        hasRoomFor(floor.items, action.items.length, MAX_ITEMS_PER_FLOOR, ENTRANCE_DOOR_ID)
          ? { ...floor, items: [...floor.items, ...action.items.map(boundItem)] }
          : floor
      );

    case 'bulkSetPositions':
      return withActiveFloor(state, (floor) => {
        let changed = false;
        const items = floor.items.map((item) => {
          // Locked items are immune to bulk moves (group drag, align,
          // distribute) — enforced here so no caller can shove them (#115);
          // the entrance door belongs to the porch whatever its lock (#357).
          if (item.locked || item.id === ENTRANCE_DOOR_ID) return item;
          const next = action.positions.get(item.id);
          if (!next || !Number.isFinite(next.x) || !Number.isFinite(next.z)) return item;
          const position = clampPosition({ x: next.x, z: next.z });
          // Align/distribute previously parked doors and windows mid-room;
          // the settle rule applies to bulk commits like any other (#210).
          // The drag path settles before dispatching — re-settling an
          // on-wall placement is a no-op.
          const settled = settleWallMountedItem(
            item,
            position,
            state.layout.width,
            state.layout.height,
            floor.interiorWalls ?? [],
            activeFrontGap(state),
            state.layout.cutout
          );
          const placed = { ...item, ...(settled ?? { position }) };
          // A drag's drop names where the item stands (#1115): a surface, or the floor.
          const rest = action.rests?.get(item.id);
          const moved = rest === undefined || (rest && !restsOnFloor(state.layout, floor, placed, rest)) ? placed : withRest(placed, rest, floor.items);
          if (sameItem(item, moved)) return item;
          changed = true;
          return moved;
        });
        return changed ? { ...floor, items } : floor;
      });

    case 'rotateSelection':
      if (!Number.isFinite(action.radians)) return state;
      return withActiveFloor(state, (floor) => {
        // Rotate the whole group about its centroid: each selected item both
        // spins in place (its own rotation) AND orbits the centroid, so the
        // arrangement is preserved instead of every piece twisting individually.
        // Doors, windows and cameras belong to their wall and stay on it:
        // orbiting them and re-snapping to the nearest wall stacked every
        // opening of one wall on the same spot (#583).
        // The electrical layer's wall fittings (#1112) stay on their wall the same way.
        const selected = floor.items.filter(
          (item) => action.ids.has(item.id) && item.position && !isWallMounted(item.type) && !isWallFitting(item.type)
        );
        if (selected.length === 0) return floor;
        let cx = 0;
        let cz = 0;
        for (const item of selected) {
          cx += item.position!.x;
          cz += item.position!.z;
        }
        cx /= selected.length;
        cz /= selected.length;
        // `group.rotation.y = rotation` (Three RY) maps a local offset (dx, dz)
        // to world (dx·cosθ + dz·sinθ, −dx·sinθ + dz·cosθ). Use that same matrix
        // for the orbit so the position sweep matches the rendered spin.
        const theta = action.radians;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        let changed = false;
        const items = floor.items.map((item) => {
          // Locked items neither spin nor orbit — callers filter, but the
          // reducer is the guarantee (#115/#209); nor does the porch's
          // door, which belongs to the recess (#357).
          if (!action.ids.has(item.id) || !turnsInSelection(item)) return item;
          // In [0, 2π): a two-finger twist turns both ways (#689).
          const rotation = ((((item.rotation ?? 0) + theta) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          const moved: FurnitureItem = { ...item, rotation };
          if (item.position) {
            const dx = item.position.x - cx;
            const dz = item.position.z - cz;
            moved.position = clampPosition({
              x: cx + dx * cos + dz * sin,
              z: cz - dx * sin + dz * cos,
            });
          }
          // An unchanged result keeps identity: no undo entry (#598).
          if (sameItem(item, moved)) return item;
          changed = true;
          return moved;
        });
        return changed ? { ...floor, items } : floor;
      });

    // Room transfer (#925): move, mirror, copy or paste a room with its walls,
    // all through one plan (lib/room-transfer.ts), which refuses overlaps,
    // locked items and shapes the footprint or the zones can't take. Polygon
    // zones re-fit in followRooms, in this same step.
    case 'transferRoom':
      return withActiveFloor(state, (floor) => {
        const plan = planRoomTransfer(state.layout, state.activeFloorIndex, action.transfer);
        if (!plan || 'refusal' in plan) return floor;
        const kept = new Set(floor.items);
        return { ...plan.floor, items: plan.floor.items.map((item) => (kept.has(item) ? item : boundItem(item))) };
      });

    case 'setLockAll':
      return withActiveFloor(state, (floor) => {
        if (floor.items.every((item) => (item.locked === true) === action.locked)) return floor;
        return {
          ...floor,
          items: floor.items.map((item) =>
            (item.locked === true) === action.locked ? item : { ...item, locked: action.locked }
          ),
        };
      });

    case 'clearItems':
      // "Clear floor" is about furniture. The entrance door is part of the
      // recess, so it stays — otherwise clearing a floor would read as the
      // user deleting the door and the porch would keep a blank back wall
      // for good (#273).
      // Under the hard budget the furniture is sold back, like Demolish (#534).
      return withSale(
        state,
        withActiveFloor(state, (floor) => {
          const items = floor.items.filter((item) => item.id === ENTRANCE_DOOR_ID);
          return items.length === floor.items.length ? floor : { ...floor, items };
        }),
        state.layout.floors[state.activeFloorIndex]?.items ?? []
      );

    // -- interior walls -----------------------------------------------------
    // Endpoints must be finite, or the save fails validation on reload (#418).
    case 'addInteriorWall': {
      if (!isFiniteWall(action.wall)) return state;
      const wall = clampWall(action.wall);
      if (!wall) return state;
      // No partition runs through the porch, which is outside (#614).
      const taken = new Set([...activeWallIds(state), wall.id]);
      const pieces = clipWallToPorch(wall, entrancePlanOutline(state.layout, state.activeFloorIndex), taken).flatMap((piece) =>
        clipWallToCutout(piece, cutoutRect(state.layout), taken)
      );
      if (pieces.length === 0) return state;
      return withActiveFloor(state, (floor) =>
        hasRoomFor(floor.interiorWalls, pieces.length, MAX_INTERIOR_WALLS_PER_FLOOR, ENTRANCE_WALL_ID)
          ? { ...floor, interiorWalls: [...(floor.interiorWalls ?? []), ...pieces] }
          : floor
      );
    }

    // Batch insert — a room-shape stamp adds every segment in one dispatch so
    // the whole stamp is a single history/undo entry rather than N of them.
    case 'addInteriorWalls': {
      if (action.walls.length === 0 || !action.walls.every(isFiniteWall)) return state;
      const porch = entrancePlanOutline(state.layout, state.activeFloorIndex);
      const taken = new Set([...activeWallIds(state), ...action.walls.map((wall) => wall.id)]);
      const walls = action.walls
        .map(clampWall)
        .filter((wall): wall is InteriorWall => wall !== null)
        .flatMap((wall) => clipWallToPorch(wall, porch, taken)) // not through the porch (#614)
        .flatMap((wall) => clipWallToCutout(wall, cutoutRect(state.layout), taken));
      if (walls.length === 0) return state;
      return withActiveFloor(state, (floor) =>
        hasRoomFor(floor.interiorWalls, walls.length, MAX_INTERIOR_WALLS_PER_FLOOR, ENTRANCE_WALL_ID)
          ? { ...floor, interiorWalls: [...(floor.interiorWalls ?? []), ...walls] }
          : floor
      );
    }

    // Moves walls after they are drawn (#718), in one dispatch. What hangs on a
    // moved wall rides along and settles, or the whole move is refused.
    case 'updateInteriorWalls': {
      const patches: WallPatch[] = [];
      for (const patch of action.walls) {
        const wall = isFiniteWall(patch) ? clampWall(patch) : null;
        if (!wall) return state;
        patches.push({ id: wall.id, x1: wall.x1, z1: wall.z1, x2: wall.x2, z2: wall.z2 });
      }
      return withActiveFloor(state, (floor) => {
        const plan = planWallMove(floor, patches, {
          roomWidth: state.layout.width,
          roomDepth: state.layout.height,
          cutout: state.layout.cutout,
          porch: entrancePlanOutline(state.layout, state.activeFloorIndex),
        });
        if (!plan || 'refusal' in plan) return floor;
        return { ...floor, interiorWalls: plan.walls, items: plan.items };
      });
    }

    // The porch's back wall belongs to the recess: it goes when the entrance
    // does, never on its own (#357). The doors, windows and decor on a wall go
    // with it, sold back like Demolish, in the same step (#740).
    case 'removeInteriorWall':
      if (action.id === ENTRANCE_WALL_ID) return state;
      return withoutWalls(state, new Set([action.id]));

    case 'toggleExteriorWall':
      return withActiveFloor(state, (floor) => {
        const hidden = floor.hiddenWalls ?? [];
        const isHidden = hidden.includes(action.wallId);
        return {
          ...floor,
          hiddenWalls: isHidden
            ? hidden.filter((w) => w !== action.wallId)
            : [...hidden, action.wallId],
        };
    });

    case 'clearInteriorWalls': {
      const walls = state.layout.floors[state.activeFloorIndex]?.interiorWalls ?? [];
      return withoutWalls(state, new Set(walls.filter((wall) => wall.id !== ENTRANCE_WALL_ID).map((wall) => wall.id)));
    }

    // -- floor / building operations ----------------------------------------
    case 'setActiveFloorIndex': {
      const activeFloorIndex = clampActiveIndex(action.index, state.layout.floors.length);
      return activeFloorIndex === state.activeFloorIndex ? state : { ...state, activeFloorIndex };
    }

    case 'addFloor': {
      if (state.layout.floors.length >= MAX_FLOORS) return state;
      const name = capName(action.floor.name ?? defaultFloorName(state.layout.floors));
      const floor: FloorLayout = { ...action.floor, name };
      const floors = [...state.layout.floors, floor];
      return {
        layout: { ...state.layout, floors },
        activeFloorIndex: floors.length - 1,
      };
    }

    case 'duplicateFloor': {
      if (state.layout.floors.length >= MAX_FLOORS) return state;
      const source = state.layout.floors[action.sourceIndex];
      if (!source) return state;
      // `action.idSuffix` is a per-duplication random tag generated OUTSIDE the
      // reducer (see use-layout-store.ts): it alone makes the cloned ids
      // unique, keeping the reducer fully deterministic in its inputs — the
      // Date.now() stamp it used to mix in broke that purity for no extra
      // collision protection (#122).
      // The porch's back wall and door belong to the street storey only;
      // cloned under fresh ids they would outlive every re-fit (#273). The
      // garden stays on the ground: a cloned tree would float in the sky,
      // where placement refuses outdoor items anyway (#345).
      const cloned = source.items.filter((item) => item.id !== ENTRANCE_DOOR_ID && item.category !== 'outdoor');
      // A switch on the copy controls the copied lamps (#1112).
      // A vase on a copied table stands on the copy (#1115).
      const clonedItems: FurnitureItem[] = remapGroupIds(
        remapSeats(cloned, remapRests(cloned, remapSwitchLinks(cloned, cloned.map((item, idx) => ({ ...pricedCopy(withCopiedLook(item)), id: `${item.type}-${action.idSuffix}-${idx}` }))))),
        action.idSuffix
      );
      const clonedWalls: InteriorWall[] | undefined = source.interiorWalls
        ?.filter((wall) => wall.id !== ENTRANCE_WALL_ID)
        .map((wall, idx) => ({ ...wall, id: `wall-${action.idSuffix}-${idx}` }));
      // Zone and group ids are fresh too, so nothing aliases across storeys (#422).
      const clonedZones: RoomZone[] | undefined = source.zones?.map((zone, idx) => ({
        ...zone,
        id: `zone-${action.idSuffix}-${idx}`,
      }));
      // Pins (#921) get fresh ids; one out to the garden stays with the garden.
      const clonedDimensions = (source.dimensions ?? [])
        .filter((dimension) => dimensionOutsideWalls(state.layout, dimension, PIN_INDOOR_TOLERANCE) === 0)
        .map((dimension, idx) => ({ ...dimension, id: `dim-${action.idSuffix}-${idx}` }));
      // Plan notes (#1181) get fresh ids too, and only as many as the house cap still allows.
      const clonedNotes = (source.notes ?? [])
        .slice(0, Math.max(0, MAX_NOTES_PER_HOUSE - houseNoteCount(state.layout)))
        .map((note, idx) => ({ ...note, id: `note-${action.idSuffix}-${idx}` }));
      const { dimensions: _sourcePins, notes: _sourceNotes, ...sourceRest } = source;
      // Its plan stays with its storey (#936): the copy traces nothing until it gets its own.
      const floor: FloorLayout = {
        ...floorWithoutPlan(sourceRest),
        id: action.newId,
        name: capName(`${source.name} copy`),
        items: clonedItems,
        ...(clonedWalls ? { interiorWalls: clonedWalls } : {}),
        ...(clonedZones ? { zones: clonedZones } : {}),
        ...(clonedDimensions.length > 0 ? { dimensions: clonedDimensions } : {}),
        ...(clonedNotes.length > 0 ? { notes: clonedNotes } : {}),
        // Fresh ids, as for every other copied thing (#1117).
        ...(source.balconies ? { balconies: source.balconies.map((balcony, idx) => ({ ...balcony, id: `balcony-${action.idSuffix}-${idx}` })) } : {}),
      };
      const floors = [...state.layout.floors, floor];
      return { layout: { ...state.layout, floors }, activeFloorIndex: floors.length - 1 };
    }

    case 'removeFloor': {
      if (state.layout.floors.length <= 1 || !state.layout.floors[action.index]) return state;
      const floors = state.layout.floors.filter((_, index) => index !== action.index);
      // Removing a floor below the active one shifts the active floor down a
      // slot; without the adjustment the editor silently switches floors.
      const nextActive =
        action.index < state.activeFloorIndex ? state.activeFloorIndex - 1 : state.activeFloorIndex;
      // The storey's furniture is sold back under the hard budget (#534).
      return {
        // The plans stay on their storeys (#936), whichever is the ground floor now.
        layout: bookSale(plansFollowFloors(state.layout, { ...state.layout, floors }), state.layout.floors[action.index]?.items ?? []),
        activeFloorIndex: clampActiveIndex(nextActive, floors.length),
      };
    }

    case 'renameFloor': {
      // An unedited rename commits on both Enter and blur (#416).
      const target = state.layout.floors[action.index];
      const name = capName(action.name);
      if (!target || target.name === name) return state;
      const floors = state.layout.floors.map((floor, index) => (index === action.index ? { ...floor, name } : floor));
      return { ...state, layout: { ...state.layout, floors } };
    }

    case 'reorderFloor': {
      const { from, to } = action;
      if (from === to || from < 0 || to < 0) return state;
      if (from >= state.layout.floors.length || to >= state.layout.floors.length) return state;
      const floors = [...state.layout.floors];
      const [moved] = floors.splice(from, 1);
      if (moved !== undefined) floors.splice(to, 0, moved);
      // The same floor stays active through the move — reordering a different
      // floor must not jump the editor to it.
      let active = state.activeFloorIndex;
      if (from === active) {
        active = to;
      } else {
        if (from < active) active -= 1;
        if (to <= active) active += 1;
      }
      return {
        // Each plan moves with its storey (#936).
        layout: plansFollowFloors(state.layout, { ...state.layout, floors }),
        activeFloorIndex: clampActiveIndex(active, floors.length),
      };
    }

    case 'applyLayout': {
      const layout = normaliseLayout(action.layout);
      // Clamp instead of resetting to 0 so undo/redo of an edit made on an
      // upper floor doesn't jump the view back to the ground floor.
      return {
        layout,
        activeFloorIndex: clampActiveIndex(state.activeFloorIndex, layout.floors.length),
      };
    }

    // -- persistent groups (#154) -------------------------------------------
    // Grouping is metadata, not geometry: locked members join and leave
    // groups freely, and stay put during a group move as they do today.
    case 'setGroup':
      return withActiveFloor(state, (floor) => {
        if (action.groupId === '') return floor;
        // A group needs company — a lone member would select as itself
        // anyway (lib/groups.ts) and only add bytes to the save.
        if (floor.items.filter((item) => action.ids.has(item.id)).length < 2) return floor;
        let changed = false;
        const items = floor.items.map((item) => {
          if (!action.ids.has(item.id) || item.groupId === action.groupId) return item;
          changed = true;
          return { ...item, groupId: action.groupId };
        });
        return changed ? { ...floor, items } : floor;
      });

    case 'clearGroup':
      return withActiveFloor(state, (floor) => {
        let changed = false;
        const items = floor.items.map((item) => {
          if (!action.ids.has(item.id) || item.groupId === undefined) return item;
          changed = true;
          // Dropped, not set to undefined: an absent key keeps the saved
          // JSON and share URL identical to a layout that never grouped.
          const { groupId: _cleared, ...rest } = item;
          return rest;
        });
        return changed ? { ...floor, items } : floor;
      });

    // -- room zones (#155) --------------------------------------------------
    // The rectangle is normalised on the way in (rounded, clamped to the
    // footprint) so a stored zone always fits its floor and passes schema
    // validation on reload (#113); one that clamps to nothing is refused.
    case 'addZone':
      return withActiveFloor(state, (floor) => {
        const zones = floor.zones ?? [];
        if (zones.length >= MAX_ZONES || zones.some((zone) => zone.id === action.zone.id)) return floor;
        // A polygon comes whole from a detected room: there is nothing to fit.
        if (action.zone.outline) {
          const fits = isRoomZone(action.zone) && zoneShapeFits(action.zone, footprintOutline(state.layout));
          return fits ? { ...floor, zones: [...zones, { ...action.zone, name: capName(action.zone.name) }] } : floor;
        }
        const rect = clampZoneRect(action.zone, state.layout.width, state.layout.height, state.layout.cutout);
        if (!rect || zoneInPorch(rect, entrancePlanOutline(state.layout, state.activeFloorIndex))) return floor;
        return { ...floor, zones: [...zones, { ...action.zone, ...rect, name: capName(action.zone.name) }] };
      });

    case 'updateZone':
      return withActiveFloor(state, (floor) => {
        const current = floor.zones?.find((zone) => zone.id === action.id);
        if (!current || !floor.zones) return floor;
        const merged: RoomZone = withFinish({ ...current, ...action.patch, id: current.id });
        merged.name = capName(merged.name);
        // A polygon follows its walls (#719): its shape isn't a patch's to change.
        if (current.outline) {
          const { x, z, w, d, outline, holes } = current;
          const kept: RoomZone = { ...merged, x, z, w, d, outline, ...(holes ? { holes } : {}) };
          if (sameZone(current, kept)) return floor;
          return { ...floor, zones: floor.zones.map((zone) => (zone.id === action.id ? kept : zone)) };
        }
        const rect = clampZoneRect(merged, state.layout.width, state.layout.height, state.layout.cutout);
        if (!rect) return floor;
        // A zone can't move onto the porch; one a later porch swallowed can still be renamed.
        const recess = entrancePlanOutline(state.layout, state.activeFloorIndex);
        const before = clampZoneRect(current, state.layout.width, state.layout.height, state.layout.cutout) ?? current;
        if (zoneInPorch(rect, recess) && !zoneInPorch(before, recess)) return floor;
        const next: RoomZone = { ...merged, ...rect };
        // Re-typing a name or re-picking a colour keeps identity: no undo
        // entry, no autosave.
        if (sameZone(current, next)) return floor;
        return { ...floor, zones: floor.zones.map((zone) => (zone.id === action.id ? next : zone)) };
      });

    // -- garden surfaces (#924): fitted to the lot in lib/grounds.ts --------
    case 'addGround':
      return withLayout(state, (layout) => withGroundAdded(layout, action.ground));
    case 'updateGround':
      return withLayout(state, (layout) => withGroundUpdated(layout, action.id, action.patch));
    // A switch's lamps (#1112): wiring, not geometry, so a lock doesn't stop it.
    case 'setSwitchLinks':
      return withActiveFloor(state, (floor) => {
        const relinked = relinkedSwitch(floor.items, action.id, action.lampIds);
        return relinked ? { ...floor, items: floor.items.map((item) => (item.id === action.id ? relinked : item)) } : floor;
      });

    case 'removeGround':
      return withLayout(state, (layout) => withGroundRemoved(layout, action.id));

    // Free stacking (#1115): the surface must be under the item, where it is.
    // A lock pins where an item stands, so it refuses a new surface; down on
    // the floor changes only its height, so a locked item may go there. The
    // reducer's settle step then keeps it there.
    case 'setRest':
      return patchItem(state, action.id, (item) => {
        if (!item.position || (item.locked && action.rest)) return null;
        const floor = state.layout.floors[state.activeFloorIndex];
        if (action.rest && (!floor || !restsOnFloor(state.layout, floor, item, action.rest))) return null;
        const next = withRest(item, action.rest, floor?.items);
        return next === item ? null : { restsOn: next.restsOn, restLevel: next.restLevel };
      });

    // -- take-off rates (#1105): clamped, defaults stored as nothing ----------
    case 'setTakeoffRates':
      return withLayout(state, (layout) => withTakeoffRates(layout, action.rates));

    case 'removeZone':
      return withActiveFloor(state, (floor) => {
        if (!floor.zones?.some((zone) => zone.id === action.id)) return floor;
        const zones = floor.zones.filter((zone) => zone.id !== action.id);
        if (zones.length > 0) return { ...floor, zones };
        const { zones: _none, ...rest } = floor;
        return rest;
      });

    // Pinned dimensions (#921): in range when added, at most a storey's cap;
    // a pin too short or already there changes nothing.
    case 'addDimension':
      return withActiveFloor(state, (floor) => {
        const dimensions = floor.dimensions ?? [];
        if (dimensions.length >= MAX_DIMENSIONS_PER_FLOOR || dimensions.some((entry) => entry.id === action.dimension.id)) return floor;
        const { id, a, b, offset } = action.dimension;
        const dimension = clampDimension({ id, a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, ...(offset !== undefined ? { offset } : {}) }, clampCoordinate);
        const finite = [dimension.a.x, dimension.a.z, dimension.b.x, dimension.b.z, dimension.offset ?? 0].every(Number.isFinite);
        if (!finite || dimensionLength(dimension) < MIN_DIMENSION_LENGTH) return floor;
        return withDimensions(floor, [...dimensions, dimension]);
      });
    case 'removeDimension':
      return withActiveFloor(state, (floor) => {
        const dimensions = floor.dimensions ?? [];
        if (!dimensions.some((entry) => entry.id === action.id)) return floor;
        return withDimensions(floor, dimensions.filter((entry) => entry.id !== action.id));
      });

    // Plan notes (#1181): inside the walls, clean text, anchors to the
    // millimetre, at most a storey's and a house's cap. A note refused or
    // unchanged changes nothing.
    case 'addNote':
      if (houseNoteCount(state.layout) >= MAX_NOTES_PER_HOUSE) return state;
      return withActiveFloor(state, (floor) => {
        const notes = floor.notes ?? [];
        const { id } = action.note;
        const x = noteCoordinate(action.note.x);
        const z = noteCoordinate(action.note.z);
        const text = cleanNoteText(action.note.text);
        if (notes.length >= MAX_NOTES_PER_FLOOR || id === '' || notes.some((note) => note.id === id)) return floor;
        if (text === '' || !Number.isFinite(x) || !Number.isFinite(z) || !isInsideBuilding(state.layout, x, z)) return floor;
        return withNotes(floor, [...notes, { id, x, z, text }]);
      });
    case 'updateNote':
      return withActiveFloor(state, (floor) => {
        const notes = floor.notes ?? [];
        const index = notes.findIndex((note) => note.id === action.id);
        const note = notes[index];
        if (!note) return floor;
        const text = action.patch.text === undefined ? note.text : cleanNoteText(action.patch.text);
        const x = action.patch.x === undefined ? note.x : noteCoordinate(action.patch.x);
        const z = action.patch.z === undefined ? note.z : noteCoordinate(action.patch.z);
        if (text === '' || !Number.isFinite(x) || !Number.isFinite(z) || !isInsideBuilding(state.layout, x, z)) return floor;
        if (text === note.text && x === note.x && z === note.z) return floor;
        return withNotes(floor, notes.map((entry, i) => (i === index ? { ...entry, x, z, text } : entry)));
      });
    case 'removeNote':
      return withActiveFloor(state, (floor) => {
        const notes = floor.notes ?? [];
        if (!notes.some((note) => note.id === action.id)) return floor;
        return withNotes(floor, notes.filter((note) => note.id !== action.id));
      });

    // -- exterior extensions (#1117): fitted in lib/extensions.ts ----------
    case 'setGroundCover':
      return withLayout(state, (layout) => withGroundCover(layout, action.id, action.cover));
    case 'addBalcony':
      return withLayout(state, (layout) => withBalconyAdded(layout, state.activeFloorIndex, action.balcony));
    case 'updateBalcony':
      return withLayout(state, (layout) => withBalconyUpdated(layout, state.activeFloorIndex, action.id, action.patch));
    case 'removeBalcony':
      return withLayout(state, (layout) => withBalconyRemoved(layout, state.activeFloorIndex, action.id));
    // The player's own images (#1111): refs and tile sizes only. A photo
    // isn't geometry, so a lock doesn't stop it.
    case 'setItemPhoto':
      return withPickedFloor(state, action.floorId, (floor) => {
        let changed = false;
        const items = floor.items.map((item) => {
          if (item.id !== action.id) return item;
          const next = withItemPhoto(item, action.ref);
          if (next !== item) changed = true;
          return next;
        });
        return changed ? { ...floor, items } : floor;
      });
    case 'setSurfaceImage':
      return withPickedFloor(state, action.floorId, (floor) => withSurfaceImage(floor, action.target, action.image));
    case 'setInteriorWallImage':
      return withPickedFloor(state, action.floorId, (floor) => {
        const walls = floor.interiorWalls;
        const index = walls?.findIndex((wall) => wall.id === action.id) ?? -1;
        const wall = walls?.[index];
        if (!walls || !wall) return floor;
        const next = imageWallSide(wall, action.image, action.side);
        return next === wall ? floor : { ...floor, interiorWalls: walls.map((each, i) => (i === index ? next : each)) };
      });

    // -- half walls (#1178) -------------------------------------------------
    // Refused while what is on the wall would rise above it (planWallHeight);
    // polygon zones re-fit in followRooms, as a half wall opens rooms up.
    case 'setInteriorWallHeight':
      return withActiveFloor(state, (floor) => {
        const plan = planWallHeight(floor, action.id, action.height, {
          roomWidth: state.layout.width,
          roomDepth: state.layout.height,
          cutout: state.layout.cutout,
          porch: entrancePlanOutline(state.layout, state.activeFloorIndex),
        });
        return !plan || 'refusal' in plan ? floor : { ...floor, interiorWalls: plan.walls };
      });

    default:
      return assertNever(action);
  }
}

/**
 * `after` (a resize or a corner cut of `before`) with every storey's pinned
 * dimensions following the walls (#921), in the same step: a pin end on an
 * outer wall moves with it and one inside stays inside.
 */
function pinsFollowFootprint(before: RoomLayout, after: RoomLayout): RoomLayout {
  if (after === before) return after;
  const from = { width: before.width, height: before.height, cutout: before.cutout };
  const to = { width: after.width, height: after.height, cutout: after.cutout };
  let changed = false;
  const floors = after.floors.map((pinned) => {
    // Plan notes (#1181) the walls passed come back inside, in the same step.
    const floor = notesFollowFootprint(pinned, to);
    if (floor !== pinned) changed = true;
    if (!floor.dimensions) return floor;
    const dimensions = dimensionsAfterFootprint(floor.dimensions, from, to);
    if (dimensions === floor.dimensions) return floor;
    changed = true;
    return withDimensions(floor, dimensions);
  });
  return changed ? { ...after, floors } : after;
}

/** `floor` with its plan notes (#1181) inside the footprint `to`; `floor` itself when none moves. */
function notesFollowFootprint(floor: FloorLayout, to: { width: number; height: number; cutout?: RoomLayout['cutout'] }): FloorLayout {
  if (!floor.notes) return floor;
  const notes = notesAfterFootprint(floor.notes, to);
  return notes === floor.notes ? floor : withNotes(floor, notes);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Plan fields with a calibration set (#726), or cleared by null. Through the
 * schema's repair, so the store never holds what a load would drop; only an
 * image takes one. The same fields when nothing changes.
 */
function withPlanTransform<F extends FloorPlanFields>(plan: F, requested: FloorPlanTransform | null): F {
  if (requested === null) {
    if (plan.floorPlanTransform === undefined) return plan;
    const next = { ...plan };
    delete next.floorPlanTransform;
    return next;
  }
  const transform = repairFloorPlanTransform(requested);
  if (!transform || !hasPlanImage(plan)) return plan;
  const current = plan.floorPlanTransform;
  if (current && current.scale === transform.scale && current.offsetX === transform.offsetX && current.offsetZ === transform.offsetZ) return plan;
  return { ...plan, floorPlanTransform: transform };
}

/** `state` with storey `index`'s plan fields run through `update` (lib/storey-plans.ts, #936). */
function withPlan(state: LayoutState, index: number, update: PlanFieldsMapper): LayoutState {
  return withLayout(state, (layout) => withStoreyPlan(layout, index, update));
}

function withLayout(state: LayoutState, update: (layout: RoomLayout) => RoomLayout): LayoutState {
  const next = update(state.layout);
  // A no-op keeps state identity, so it never registers in undo history.
  return next === state.layout ? state : { ...state, layout: next };
}

/**
 * `next` with the sale of `sold` booked to the hard budget's write-off
 * (lib/budget.ts `bookSale`). A refused edit (`next === state`) sells
 * nothing and keeps its identity.
 */
function withSale(state: LayoutState, next: LayoutState, sold: readonly FurnitureItem[]): LayoutState {
  if (next === state) return state;
  const layout = bookSale(next.layout, sold);
  return layout === next.layout ? next : { ...next, layout };
}

/**
 * The active storey without the interior walls `ids`, and without what hung
 * on them (`itemsOnRemovedWalls`), sold back under the hard budget (#740).
 * The same state when none of the walls is there.
 */
function withoutWalls(state: LayoutState, ids: ReadonlySet<string>): LayoutState {
  const floor = state.layout.floors[state.activeFloorIndex];
  const walls = floor?.interiorWalls;
  if (!floor || !walls?.some((wall) => ids.has(wall.id))) return state;
  const gone = itemsOnRemovedWalls(floor, ids, {
    roomWidth: state.layout.width,
    roomDepth: state.layout.height,
    cutout: state.layout.cutout,
    porch: entrancePlanOutline(state.layout, state.activeFloorIndex),
  });
  const goneIds = new Set(gone.map((item) => item.id));
  const next = withActiveFloor(state, (current) => ({
    ...current,
    interiorWalls: walls.filter((wall) => !ids.has(wall.id)),
    ...(gone.length > 0 ? { items: current.items.filter((item) => !goneIds.has(item.id)) } : {}),
  }));
  return withSale(state, next, gone);
}

function withActiveFloor(state: LayoutState, update: (floor: FloorLayout) => FloorLayout): LayoutState {
  const floors = state.layout.floors;
  const current = floors[state.activeFloorIndex];
  if (!current) return state;
  const next = update(current);
  if (next === current) return state;
  const nextFloors = floors.map((floor, index) => (index === state.activeFloorIndex ? next : floor));
  return { ...state, layout: { ...state.layout, floors: nextFloors } };
}

/** `withActiveFloor`, refused (same state) when `floorId` is given and isn't the active storey's (#1111). */
function withPickedFloor(state: LayoutState, floorId: string | undefined, update: (floor: FloorLayout) => FloorLayout): LayoutState {
  if (floorId !== undefined && state.layout.floors[state.activeFloorIndex]?.id !== floorId) return state;
  return withActiveFloor(state, update);
}

/** Fields of an item to change; an explicit `undefined` clears an optional one. */
type ItemPatch = { [K in keyof FurnitureItem]?: FurnitureItem[K] | undefined };

/**
 * A geometry patch a door or window must pass (#1034): refused (null) when
 * it would leave a barn door's rail or a pocket door's pocket past its
 * wall's end, across the porch, another opening or a wall, put a pocket
 * door in an outer wall, or stand an opening in another door's track
 * (`doorTrackRefusal`). The editor says why before it dispatches; this
 * keeps every other caller to the same rule.
 */
function keepsDoorTrack(state: LayoutState, patch: (item: FurnitureItem) => ItemPatch | null): (item: FurnitureItem) => ItemPatch | null {
  return (item) => {
    const fields = patch(item);
    if (fields === null) return null;
    const next = { ...item, ...fields } as FurnitureItem;
    if (next.type !== 'door' && next.type !== 'window') return fields;
    const floor = state.layout.floors[state.activeFloorIndex];
    if (!floor) return fields;
    return doorTrackRefusal(next, floor.items, openingWallContext(state.layout, state.activeFloorIndex), floor.interiorWalls ?? []) === null ? fields : null;
  };
}

/**
 * `patch`, refused when it would make a door, window or camera on a half
 * wall rise above it (#1178, `halfWallRefusal`).
 */
function keepsHalfWall(state: LayoutState, patch: (item: FurnitureItem) => ItemPatch | null): (item: FurnitureItem) => ItemPatch | null {
  return (item) => {
    const fields = patch(item);
    const floor = state.layout.floors[state.activeFloorIndex];
    if (fields === null || !floor) return fields;
    const context = {
      roomWidth: state.layout.width,
      roomDepth: state.layout.height,
      cutout: state.layout.cutout,
      porch: entrancePlanOutline(state.layout, state.activeFloorIndex),
    };
    return halfWallRefusal(item, { ...item, ...fields } as FurnitureItem, floor, context) === null ? fields : null;
  };
}

/**
 * Patch one item on the active floor. A `null` patch means "refused" (e.g.
 * the item is locked): the state is returned with its identity intact, so a
 * refused mutation never registers as an edit in undo history or autosave.
 * So does a patch that changes nothing (#416). Every patch is range-checked
 * against the schema first (#418).
 */
function patchItem(
  state: LayoutState,
  id: string,
  patch: (item: FurnitureItem) => ItemPatch | null
): LayoutState {
  return withActiveFloor(state, (floor) => {
    let changed = false;
    const items = floor.items.map((item) => {
      if (item.id !== id) return item;
      const fields = sanitizeItemPatch(item, patch(item));
      if (fields === null || !changesItem(item, fields)) return item;
      changed = true;
      // A cleared field stays as an `undefined` key, which every reader treats as absent.
      return { ...item, ...fields } as FurnitureItem;
    });
    return changed ? { ...floor, items } : floor;
  });
}

const MIN_ITEM_DIMENSION = 0.1;

function clampItemDimension(value: number): number {
  return Math.min(MAX_ITEM_DIMENSION, Math.max(MIN_ITEM_DIMENSION, value));
}

/**
 * Bring a patch within what `lib/schema.ts` accepts, or refuse it (`null`):
 * a NaN, a zero size or a negative range reaching the autosave makes it
 * unreadable on the next load (#418). Sizes are clamped; non-finite numbers
 * and non-positive ranges are refused. The entrance door's placement is the
 * porch's to decide, whatever its lock, so position and rotation are
 * dropped from its patches (#357).
 */
function sanitizeItemPatch(item: FurnitureItem, fields: ItemPatch | null): ItemPatch | null {
  if (fields === null) return null;
  const next: ItemPatch = { ...fields };
  if (item.id === ENTRANCE_DOOR_ID) {
    delete next.position;
    delete next.rotation;
    delete next.wallRotation;
  }
  for (const key of ['width', 'depth', 'height'] as const) {
    const value = next[key];
    if (value === undefined) continue;
    if (!Number.isFinite(value)) return null;
    next[key] = clampItemDimension(value);
  }
  for (const key of ['rotation', 'wallRotation', 'price'] as const) {
    const value = next[key];
    if (value !== undefined && !Number.isFinite(value)) return null;
  }
  if (next.price !== undefined && next.price < 0) next.price = 0;
  if (next.name !== undefined) next.name = capName(next.name);
  for (const key of ['signalRange', 'visionRange'] as const) {
    const value = next[key];
    if (value !== undefined && !(Number.isFinite(value) && value > 0)) return null;
  }
  // Clamped like the schema clamps them, so the save reloads unchanged (#553).
  if (next.signalRange !== undefined) next.signalRange = Math.min(MAX_RANGE_M, next.signalRange);
  if (next.visionRange !== undefined) next.visionRange = Math.min(MAX_RANGE_M, next.visionRange);
  if (next.visionFov !== undefined) {
    if (!(Number.isFinite(next.visionFov) && next.visionFov > 0)) return null;
    next.visionFov = Math.min(360, next.visionFov);
  }
  if (next.position) {
    if (!(Number.isFinite(next.position.x) && Number.isFinite(next.position.z))) return null;
    next.position = clampPosition(next.position);
  }
  return next;
}

/** Whether applying `fields` to `item` would change anything. */
function changesItem(item: FurnitureItem, fields: ItemPatch): boolean {
  for (const key of Object.keys(fields) as (keyof FurnitureItem)[]) {
    if (key === 'position') {
      if (item.position?.x !== fields.position?.x || item.position?.z !== fields.position?.z) return true;
    } else if (item[key] !== fields[key]) {
      return true;
    }
  }
  return false;
}

/** What a rest on the storey answers to beyond its surface (#1115): the storey's ceiling, the building's walls. */
function stackRoom(layout: RoomLayout, floor: FloorLayout): StackRoom {
  return { storeyHeight: storeyHeight(floor), building: { width: layout.width, height: layout.height, cutout: layout.cutout } };
}

/** Whether `rest` names a level of a surface on the storey that the item, where it is, stands on. */
function restsOnFloor(layout: RoomLayout, floor: FloorLayout, item: FurnitureItem, rest: ItemRest): boolean {
  const parent = floor.items.find((candidate) => candidate.id === rest.on);
  return !!parent && !!item.position && restsAt(item, item.position, parent, rest.level, stackRoom(layout, floor));
}

function isFiniteWall(wall: InteriorWall): boolean {
  return [wall.x1, wall.z1, wall.x2, wall.z2].every(Number.isFinite);
}

/*
 * The schema's caps, applied on the way in so the reducer's output always
 * parses back unchanged: a refused or repaired main save would cost the
 * user their house or their edit on the next load.
 */
function capName(name: string): string {
  return capText(name, MAX_NAME_LENGTH);
}

/** A drag ray can land anywhere on its infinite plane; the save can't. */
function clampPosition(position: { x: number; z: number }): { x: number; z: number } {
  const x = clampCoordinate(position.x);
  const z = clampCoordinate(position.z);
  return x === position.x && z === position.z ? position : { x, z };
}

/** The ids of the active floor's interior walls: a split wall's new piece avoids them (#614). */
function activeWallIds(state: LayoutState): string[] {
  return (state.layout.floors[state.activeFloorIndex]?.interiorWalls ?? []).map((wall) => wall.id);
}

/** Ends clamped like positions; null when that leaves no wall at all. */
function clampWall(wall: InteriorWall): InteriorWall | null {
  const x1 = clampCoordinate(wall.x1);
  const z1 = clampCoordinate(wall.z1);
  const x2 = clampCoordinate(wall.x2);
  const z2 = clampCoordinate(wall.z2);
  if (x1 === x2 && z1 === z2) return null;
  const same = x1 === wall.x1 && z1 === wall.z1 && x2 === wall.x2 && z2 === wall.z2;
  return same ? wall : { ...wall, x1, z1, x2, z2 };
}

/**
 * Whether rotateSelection turns `item` when it is selected: not when locked
 * (#115, #209), not the porch's door (#357), and not a door, window or camera,
 * which stays on its wall (#583), nor a socket or a switch (#1112).
 */
function turnsInSelection(item: FurnitureItem): boolean {
  return !item.locked && item.id !== ENTRANCE_DOOR_ID && !isWallMounted(item.type) && !isWallFitting(item.type);
}

/** Whether rotateSelection over `ids` turns anything: if not, R is refused. */
export function selectionTurns(items: readonly FurnitureItem[], ids: ReadonlySet<string>): boolean {
  // rotateSelection pivots on the placed items; with none it turns nothing.
  return items.some((item) => ids.has(item.id) && turnsInSelection(item) && item.position !== undefined);
}

function isFinitePosition(position: { x: number; z: number }): boolean {
  return Number.isFinite(position.x) && Number.isFinite(position.z);
}

/** Whether an incoming item's placement can be saved and read back (#593). */
function hasFinitePlacement(item: FurnitureItem): boolean {
  if (item.position && !isFinitePosition(item.position)) return false;
  return item.rotation === undefined || Number.isFinite(item.rotation);
}

/**
 * An incoming item (paste, set, Surprise, arrange) through the schema's own
 * repair (#553): name, ids, price and ranges within the caps, the position
 * clamped and unknown keys dropped, so it reloads exactly as it was placed.
 * The item itself when it already is.
 */
function boundItem(item: FurnitureItem): FurnitureItem {
  return repairItem(item);
}

/**
 * Whether a floor holding `list` can take `count` more entries. One slot
 * under the cap stays free for the porch's door or back wall (`porchId`),
 * which the entrance re-fit adds on its own.
 */
function hasRoomFor(list: readonly { id: string }[] | undefined, count: number, max: number, porchId: string): boolean {
  const own = (list ?? []).filter((entry) => entry.id !== porchId).length;
  return own + count <= max - 1;
}

/**
 * Resize the footprint and re-fit what hangs on it (#431): every
 * wall-mounted item rides along with the exterior wall it was on (or
 * re-seats on its interior wall), clamped along the new wall; every zone is
 * clamped to the new footprint and dropped when nothing is left of it. The
 * entrance door is the porch's re-fit to make (#204). Floors that need no
 * change keep their identity.
 */
function refitFootprint(layout: RoomLayout, width: number, depth: number): RoomLayout {
  return resizeWithCutout(layout, width, depth).layout;
}

/** Why the house can't take this size with its cut, or null (#727). */
export function resizeRefusal(layout: RoomLayout, width: number, depth: number): string | null {
  return resizeWithCutout(layout, clampRoomDimension(width), clampRoomDimension(depth)).refusal;
}

/**
 * Why this porch can't be set, or null (#1144): a change that would newly
 * put its back wall in the cut corner's wall, or nearer it than it stood. A
 * porch the cut stops outright is kept
 * unbuilt, as before, and the Site panel says why.
 */
export function entranceRefusal(layout: RoomLayout, requested: EntranceSpec | null): string | null {
  if (requested === null) return null;
  const next = syncEntrance(layout, requested);
  if (next === layout || !next.entrance) return null;
  const context = (house: RoomLayout) => ({ width: house.width, depth: house.height, cutout: house.cutout, floors: house.floors, ...(house.terrain ? { terrain: house.terrain } : {}) });
  const before = layout.entrance ? { entrance: layout.entrance, ctx: context(layout) } : null;
  return entranceNewlyNearCut({ entrance: next.entrance, ctx: context(next) }, before) ? ENTRANCE_PROBLEM_LABELS['cutout-clash'] : null;
}

/**
 * The refit, and the cut's say over it: the cut stays its size on its corner,
 * so a house too small for it is refused, and so is a size that would run it
 * into the porch or move what it must leave alone.
 */
function resizeWithCutout(layout: RoomLayout, width: number, depth: number): { layout: RoomLayout; refusal: string | null } {
  if (layout.cutout && !cutoutFits(layout.cutout, width, depth)) {
    return { layout, refusal: t('refusals.resizeWings', { length: formatMetres(MIN_WING_SIZE) }) };
  }
  const next = refitFloors(layout, width, depth);
  // Every resize, with or without a cut: partitions, stairs and furniture are
  // held to the new walls as the cut holds them to its corner (#1138).
  const resizedFrom = { width: layout.width, height: layout.height, cutout: layout.cutout };
  return fitNewShape(layout, next, { polygonsFollow: true, resizedFrom });
}

function refitFloors(layout: RoomLayout, width: number, depth: number): RoomLayout {
  const from = { width: layout.width, depth: layout.height, cutout: layout.cutout };
  const to = { width, depth, cutout: layout.cutout };
  let changed = false;
  const floors = layout.floors.map((floor) => {
    const next = refitFloor(floor, from, to);
    if (next !== floor) changed = true;
    return next;
  });
  return { ...layout, width, height: depth, floors: changed ? floors : layout.floors };
}

interface Footprint {
  readonly width: number;
  readonly depth: number;
  readonly cutout: FootprintCutout | undefined;
}

function refitFloor(floor: FloorLayout, from: Footprint, to: Footprint): FloorLayout {
  const walls = floor.interiorWalls ?? [];
  let itemsChanged = false;
  const items = floor.items.map((item) => {
    if (item.id === ENTRANCE_DOOR_ID || !item.position || !isWallMounted(item.type)) return item;
    const position = followExteriorWall(item, item.position, from, to, walls);
    const settled = settleWallMountedItem(item, position, to.width, to.depth, walls, null, to.cutout);
    if (!settled) return item;
    const next = { ...item, ...settled };
    if (sameItem(item, next)) return item;
    itemsChanged = true;
    return next;
  });

  let zonesChanged = false;
  const zones = floor.zones?.flatMap((zone) => {
    if (zone.outline) return [zone]; // followRooms re-fits a polygon to the walls.
    const rect = clampZoneRect(zone, to.width, to.depth, to.cutout);
    if (!rect) {
      zonesChanged = true;
      return [];
    }
    const next = { ...zone, ...rect };
    if (sameZone(zone, next)) return [zone];
    zonesChanged = true;
    return [next];
  });

  if (!itemsChanged && !zonesChanged) return floor;
  let next: FloorLayout = itemsChanged ? { ...floor, items } : floor;
  if (zonesChanged) {
    if (zones && zones.length > 0) {
      next = { ...next, zones };
    } else {
      const { zones: _none, ...rest } = next;
      next = rest;
    }
  }
  return next;
}

/** A zone with a patch's finish applied: null goes back to the storey's. */
function withFinish(zone: Omit<RoomZone, 'floorPattern' | 'floorColor'> & ZoneFinishPatch): RoomZone {
  const { floorPattern, floorColor, ...rest } = zone;
  return { ...rest, ...(floorPattern ? { floorPattern } : {}), ...(floorColor ? { floorColor } : {}) };
}

/**
 * Polygon zones follow their rooms (#719), in the same step as the edit that
 * moved a wall, so one Undo takes both back. Only a floor with a polygon zone
 * whose walls, footprint or keep-out changed is measured; a house without
 * polygon zones costs one scan, and an unchanged floor keeps its identity.
 */
function followRooms(prev: LayoutState, next: LayoutState, action: LayoutAction): LayoutState {
  const before = prev.layout;
  const after = next.layout;
  if (after === before) return next;
  const resized = before.width !== after.width || before.height !== after.height || !sameCutout(before.cutout, after.cutout);
  let changed = false;
  const floors = after.floors.map((floor, index) => {
    if (!floor.zones?.some((zone) => zone.outline)) return floor;
    const old = before.floors.find((entry) => entry.id === floor.id);
    if (
      old &&
      !resized &&
      old.interiorWalls === floor.interiorWalls &&
      JSON.stringify(floorKeepOut(before, before.floors.indexOf(old))) === JSON.stringify(floorKeepOut(after, index))
    ) {
      return floor;
    }
    const swept = action.type === 'updateInteriorWalls' ? sweptStrips(old?.interiorWalls ?? [], floor.interiorWalls ?? []) : [];
    const zones = refitZonesToRooms(floor.zones, floorRooms(after, index), footprintOutline(after), after.width, after.height, after.cutout, swept);
    if (zones === floor.zones) return floor;
    changed = true;
    if (zones.length > 0) return { ...floor, zones };
    const { zones: _none, ...rest } = floor;
    return rest;
  });
  return changed ? { ...next, layout: { ...after, floors } } : next;
}

/**
 * Where a wall-mounted item lands when the footprint changes: one on an
 * exterior wall moves with that wall (a door on the south wall stays on the
 * south wall, not on whichever wall is now nearest); anything else stays put.
 */
function followExteriorWall(
  item: FurnitureItem,
  position: { x: number; z: number },
  from: Footprint,
  to: Footprint,
  interiorWalls: readonly InteriorWall[]
): { x: number; z: number } {
  const snap = snapOpeningToWall({
    position,
    itemWidth: item.width,
    roomWidth: from.width,
    roomDepth: from.depth,
    interiorWalls,
    cutout: from.cutout,
  });
  if (snap.wallKind !== 'exterior') return position;
  const dx = (to.width - from.width) / 2;
  const dz = (to.depth - from.depth) / 2;
  // snapOpeningToWall's exterior candidates: north 0, south π, east −π/2, west π/2.
  const side: WallId = snap.rotation === 0 ? 'north' : snap.rotation === Math.PI ? 'south' : snap.rotation === -Math.PI / 2 ? 'east' : 'west';
  const moved =
    side === 'north'
      ? { x: position.x, z: position.z - dz }
      : side === 'south'
        ? { x: position.x, z: position.z + dz }
        : side === 'east'
          ? { x: position.x + dx, z: position.z }
          : { x: position.x - dx, z: position.z };
  // Along the wall it stays within the span of the run it was on, as built
  // on the new outline, an L's included (#1141): a point past that run's end
  // is as near the wall it meets there, and the settle would turn it onto that.
  const distance = (wall: ShellWall): number => {
    const x = Math.max(wall.x1, Math.min(wall.x2, position.x));
    const z = Math.max(wall.z1, Math.min(wall.z2, position.z));
    return Math.hypot(position.x - x, position.z - z);
  };
  const [was] = shellWalls({ width: from.width, height: from.depth, cutout: from.cutout })
    .filter((wall) => wall.side === side)
    .sort((a, b) => distance(a) - distance(b));
  const run = was && shellWalls({ width: to.width, height: to.depth, cutout: to.cutout }).find((wall) => wall.id === was.id);
  if (!run) return moved;
  const clamp = (value: number, low: number, high: number): number => {
    const from = low + item.width / 2;
    const until = high - item.width / 2;
    return from > until ? (low + high) / 2 : Math.max(from, Math.min(until, value));
  };
  return side === 'north' || side === 'south' ? { ...moved, x: clamp(moved.x, run.x1, run.x2) } : { ...moved, z: clamp(moved.z, run.z1, run.z2) };
}

/** Interior walls of the active floor — what wall-mounted items settle against. */
function activeInteriorWalls(state: LayoutState): readonly InteriorWall[] {
  return state.layout.floors[state.activeFloorIndex]?.interiorWalls ?? [];
}

/** The recessed entrance's span of the front wall on the active storey: openings settle on its piers (#394). */
function activeFrontGap(state: LayoutState): WallGap | null {
  return entrancePlanOutline(state.layout, state.activeFloorIndex);
}

function clampRoomDimension(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  return Math.min(value, MAX_ROOM_DIMENSION);
}

/**
 * Defense in depth: even after schema validation, clamp dimensions and floor
 * count here so any layout reaching the reducer stays within safe bounds.
 * Copy-on-write: undo, redo and loads come through here, and a fresh
 * terrain or floor object re-runs every scene effect keyed on it (#603).
 */
function normaliseLayout(input: RoomLayout): RoomLayout {
  // A calibration belongs to its image (#726). Restore points keep it without
  // the image, for the History panel to re-attach both; a house that arrives
  // without its image leaves it behind here, on every whole-house load.
  // A house naming its stored image (#936) still has it.
  // Its mode too (#920): restore points keep it for the re-attach, done before this load.
  // On every storey (#936).
  const layout = mapPlanHolders(input, withoutImagelessPlan);
  const width = clampRoomDimension(layout.width);
  const height = clampRoomDimension(layout.height);
  return {
    ...layout,
    width,
    height,
    floors: normaliseFloors(layout.floors),
    ...(layout.terrain !== undefined ? { terrain: clampTerrain(layout.terrain) } : {}),
  };
}

/** A storey's plan fields without a calibration or mode its missing image would own. */
const withoutImagelessPlan: PlanFieldsMapper = (plan) => {
  if (hasPlanImage(plan) || (plan.floorPlanTransform === undefined && plan.floorPlanMode === undefined)) return plan;
  const next = { ...plan };
  delete next.floorPlanTransform;
  delete next.floorPlanMode;
  return next;
};

function normaliseFloors(floors: FloorLayout[]): FloorLayout[] {
  if (floors.length === 0) return [INITIAL_GROUND_FLOOR];
  let changed = floors.length > MAX_FLOORS;
  const next = floors.slice(0, MAX_FLOORS).map((floor) => {
    const floorColor = floor.floorColor || '#c9a57d';
    const storeyHeight = floor.height !== undefined ? clampStoreyHeight(floor.height) : undefined;
    if (floorColor === floor.floorColor && storeyHeight === floor.height) return floor;
    changed = true;
    return { ...floor, floorColor, ...(storeyHeight !== undefined ? { height: storeyHeight } : {}) };
  });
  // The incoming array itself when nothing changed, as each floor is.
  return changed ? next : floors;
}

function findEntranceDoor(floors: readonly FloorLayout[]): FurnitureItem | undefined {
  for (const floor of floors) {
    const door = floor.items.find((item) => item.id === ENTRANCE_DOOR_ID);
    if (door) return door;
  }
  return undefined;
}

function catalogEntranceDoor(): FurnitureItem | undefined {
  const catalogDoor = FURNITURE_CATALOG.find((item) => item.type === 'door');
  // Structure, not furniture: it adds nothing to the furniture bill (#382).
  return catalogDoor && { ...catalogFields(catalogDoor), id: ENTRANCE_DOOR_ID, locked: true, price: 0 };
}

function findEntranceWall(floors: readonly FloorLayout[]): InteriorWall | undefined {
  for (const floor of floors) {
    const wall = floor.interiorWalls?.find((wall) => wall.id === ENTRANCE_WALL_ID);
    if (wall) return wall;
  }
  return undefined;
}

function sameWall(a: InteriorWall, b: InteriorWall): boolean {
  return a.id === b.id && a.x1 === b.x1 && a.z1 === b.z1 && a.x2 === b.x2 && a.z2 === b.z2 && a.color === b.color && a.colorB === b.colorB && a.pattern === b.pattern && a.patternB === b.patternB;
}

function sameItem(a: FurnitureItem, b: FurnitureItem): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof FurnitureItem>;
  for (const key of keys) {
    if (key === 'position') {
      if (a.position?.x !== b.position?.x || a.position?.z !== b.position?.z) return false;
    } else if (a[key] !== b[key]) {
      return false;
    }
  }
  return true;
}

/**
 * Put the entrance's wall and door on one floor (or take them off it),
 * keeping the floor's identity when it already holds exactly that (#279).
 */
function syncEntranceFloor(floor: FloorLayout, wall: InteriorWall | null, door: FurnitureItem | null): FloorLayout {
  let next = floor;
  const currentWall = floor.interiorWalls?.find((w) => w.id === ENTRANCE_WALL_ID);
  if (wall ? !currentWall || !sameWall(currentWall, wall) : currentWall) {
    const others = (floor.interiorWalls ?? []).filter((w) => w.id !== ENTRANCE_WALL_ID);
    next = { ...next, interiorWalls: wall ? [...others, wall] : others };
  }
  const currentDoor = floor.items.find((item) => item.id === ENTRANCE_DOOR_ID);
  if (door ? !currentDoor || !sameItem(currentDoor, door) : currentDoor) {
    const others = floor.items.filter((item) => item.id !== ENTRANCE_DOOR_ID);
    next = { ...next, items: door ? [...others, door] : others };
  }
  return next;
}

/**
 * Apply an entrance change and keep its back wall and door in step: the wall
 * always spans the recess on the street storey, keeping its painted colour;
 * the door is created whenever the recess can be built and the user hasn't
 * deleted it (`entrance.door === false`), otherwise only re-centred. Both
 * are looked up in `previous` too, so a storey removed from under them
 * doesn't lose them (#273). Removing the entrance removes both. A sync that
 * changes nothing returns `layout` itself, floors included (#279).
 */
function syncEntrance(layout: RoomLayout, requested: EntranceSpec | null, previous: RoomLayout = layout): RoomLayout {
  if (requested === null) {
    if (layout.entrance === undefined) return layout;
    const { entrance: _old, ...rest } = layout;
    return { ...rest, floors: layout.floors.map((floor) => syncEntranceFloor(floor, null, null)) };
  }
  const clamped = clampEntrance(requested);
  // The deleted-door flag is the reducer's own record: a panel re-sending
  // the spec without it must not resurrect the door.
  if (layout.entrance?.door === false) clamped.door = false;
  // The spec is clamped, not just the geometry, so the value survives saves
  // and share links.
  const entrance = entranceWithinStorey(clamped, layout);

  const geometry = entranceGeometry(entrance, {
    width: layout.width,
    depth: layout.height,
    cutout: layout.cutout,
    floors: layout.floors,
    ...(layout.terrain ? { terrain: layout.terrain } : {}),
  });
  let wall: InteriorWall | null = null;
  let door: FurnitureItem | null = null;
  if (geometry) {
    const existingWall = findEntranceWall(layout.floors) ?? findEntranceWall(previous.floors);
    wall = { id: ENTRANCE_WALL_ID, ...entranceBackWall(geometry) };
    if (existingWall?.color !== undefined) wall.color = existingWall.color;
    if (existingWall?.colorB !== undefined) wall.colorB = existingWall.colorB;
    if (existingWall?.pattern !== undefined) wall.pattern = existingWall.pattern;
    if (existingWall?.patternB !== undefined) wall.patternB = existingWall.patternB;
    if (entrance.door !== false) {
      const existing = findEntranceDoor(layout.floors) ?? findEntranceDoor(previous.floors) ?? catalogEntranceDoor();
      if (existing) door = { ...existing, position: { x: (geometry.x0 + geometry.x1) / 2, z: geometry.backZ }, rotation: 0 };
    }
  }

  let changed = false;
  const floors = layout.floors.map((floor, index) => {
    const onStreet = geometry !== null && index === geometry.floorIndex;
    const next = syncEntranceFloor(floor, onStreet ? wall : null, onStreet ? door : null);
    if (next !== floor) changed = true;
    return next;
  });
  if (!changed && layout.entrance !== undefined && sameEntrance(layout.entrance, entrance)) return layout;
  return { ...layout, entrance, floors: changed ? floors : layout.floors };
}

function clampTerrain(terrain: TerrainSpec): TerrainSpec {
  const frontY = clampTerrainY(terrain.frontY);
  const backY = clampTerrainY(terrain.backY);
  return frontY === terrain.frontY && backY === terrain.backY ? terrain : { frontY, backY };
}

function clampActiveIndex(index: number, floorCount: number): number {
  if (floorCount <= 0) return 0;
  return Math.max(0, Math.min(floorCount - 1, index));
}

/**
 * The same colour whatever its case: the swatches ring `#E8DCC4` for
 * `#e8dcc4` and the pipette hands colours over in lower case, so the other
 * spelling is no edit. The house keeps the one it stores.
 */
function sameColour(stored: string, picked: string): boolean {
  return stored.toLowerCase() === picked.toLowerCase();
}

/** Field-wise equality of a dormer and what a patch made of it; a colour in another case is the same colour. */
function sameDormer(a: DormerSpec, b: DormerSpec): boolean {
  const sameOpenings =
    a.openings === b.openings ||
    (a.openings !== undefined &&
      b.openings !== undefined &&
      a.openings.length === b.openings.length &&
      a.openings.every((opening, i) => {
        const other = b.openings?.[i];
        return other !== undefined && opening.kind === other.kind && opening.from === other.from && opening.to === other.to;
      }));
  return (
    a.id === b.id &&
    a.side === b.side &&
    a.width === b.width &&
    a.offset === b.offset &&
    a.height === b.height &&
    a.setback === b.setback &&
    a.window === b.window &&
    a.balcony === b.balcony &&
    a.color?.toLowerCase() === b.color?.toLowerCase() &&
    sameOpenings
  );
}

function assertNever(value: never): never {
  throw new Error(`Unexpected action: ${JSON.stringify(value)}`);
}

const FLOOR_NAMES = ['First Floor', 'Second Floor', 'Third Floor', 'Fourth Floor'] as const;

function defaultFloorName(existing: ReadonlyArray<FloorLayout>): string {
  if (existing.length === 0) return 'Ground Floor';
  const fallback = FLOOR_NAMES[existing.length - 1];
  return fallback ?? `Floor ${existing.length + 1}`;
}
