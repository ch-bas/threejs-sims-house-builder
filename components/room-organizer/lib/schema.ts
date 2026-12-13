import { repairHardBudget } from './budget';
import { repairCommission } from './career/commissions';
import { repairChallenge } from './challenges';
import { CATEGORIES, FURNITURE_CATALOG, MAX_FLOORS, MAX_ITEM_DIMENSION, MAX_ROOM_DIMENSION } from './constants';
import { repairCozy } from './cozy-prompts';
import { isCustomShape } from './custom-furniture';
import { fitFloorsToCutout } from './cutout';
import { MAX_DORMERS, isDormerSpec } from './dormers';
import { cleanLinkIds, pruneSwitchLinks } from './electrical';
import { repairBalconies } from './extensions';
import { isFloorPlanMode, repairFloorPlanTransform } from './floor-plan-fit';
import { cutoutFits, footprintOutline, isFootprintCutout } from './footprint';
import { repairGrounds } from './grounds';
import { isHalfWallHeight } from './half-walls';
import { itemModelRef } from './model-ref';
import { isOpeningStyle } from './opening-style';
import { isPersonBodyName, isPersonPose } from './person-look';
import { pruneSeats } from './person-seat';
import { MAX_DIMENSIONS_PER_FLOOR, MIN_DIMENSION_LENGTH, clampDimension, dimensionLength, isPinnedDimension } from './plan-dimensions';
import { isPlanImageRef } from './plan-image-ref';
import { MAX_NOTES_PER_FLOOR, cleanNoteText, isPlanNote } from './plan-notes';
import { clampRoofPitch } from './roof-shape';
import { NEIGHBOUR_FLAGS, isStreetSeed, isTerrainY } from './site';
import { cleanSunSite } from './solar';
import { pruneRests } from './stacking';
import { isStairsLeadIn, isStairsShape } from './stairs';
import { isStoreyHeight } from './storeys';
import { ENTRANCE_DOOR_ID, ENTRANCE_WALL_ID, entranceProblem, entranceWithinStorey, isEntranceSpec, isSillHeight } from './street';
import { repairTakeoffRates } from './takeoff-rates';
import { repairSurfaceImage } from './user-images';
import { MAX_ZONES, isRoomZone, plainZone, zoneShapeFits } from './zones';
import type {
  DormerOpening,
  DormerSpec,
  EntranceSpec,
  FacadeFinish,
  FootprintCutout,
  FloorLayout,
  FloorPattern,
  FloorPlanFitMode,
  FurnitureCategory,
  FurnitureItem,
  InteriorWall,
  NeighbourFlag,
  PinnedDimension,
  PlanNote,
  RoofSpec,
  RoofStyle,
  RoomLayout,
  RoomZone,
  SofaShape,
  TerrainSpec,
  WallId,
  WallPattern,
} from './types';

/*
 * Caps on what a stored, imported or shared layout may carry (#332, #350).
 * They bound what a crafted file or link can make the tab hold, render and
 * re-save. They REPAIR, never refuse: parseStoredLayout truncates, clamps
 * and slices to them, because a save from an older version (or an edit the
 * reducer let through) that broke a cap must still open — a refused main
 * save is replaced by the default house on the next autosave. The reducer
 * applies the same caps, so its output always parses unchanged.
 */
/** House, floor, item and zone names. */
export const MAX_NAME_LENGTH = 200;
/** Ids, group ids, item types and CCTV model ids. */
export const MAX_ID_LENGTH = 128;
/** Any colour string: `#rrggbb` in practice, room for a CSS colour name. */
export const MAX_COLOR_LENGTH = 64;
/** An item's emoji icon (multi-code-point sequences included). */
export const MAX_ICON_LENGTH = 32;
export const MAX_ITEMS_PER_FLOOR = 2000;
export const MAX_INTERIOR_WALLS_PER_FLOOR = 1000;
/**
 * Item positions and wall ends, in metres from the room centre. The largest
 * room's lot reaches ±306 m (`outdoorGroundSize`), and a drag ray can land
 * beyond it, so this leaves room for both. `1e300` used to pass and turned
 * the camera fit and every matrix non-finite (#350).
 */
export const MAX_COORDINATE = 10 * MAX_ROOM_DIMENSION;
/**
 * Wi-Fi signal and camera vision ranges, in metres: ten times the longest
 * the editor offers (a 100 m camera). `1e300` used to pass and sized ring
 * and cone geometry, the SVG and the DXF extents with it (#553).
 */
export const MAX_RANGE_M = 1000;
/**
 * Largest layout JSON the app will read, in bytes — a share link's inflated
 * payload or an imported file (#332). The biggest house the editor can save
 * (localStorage holds ~5 M characters, floor plan included) fits with room
 * to spare; a deflate bomb is cut off here instead of filling the tab.
 */
export const MAX_LAYOUT_JSON_BYTES = 8 * 1024 * 1024;

const WALL_IDS: readonly WallId[] = ['north', 'south', 'east', 'west'];

const FIT_MODES: readonly FloorPlanFitMode[] = ['stretch', 'cover', 'contain'];
const FLOOR_PATTERNS: readonly FloorPattern[] = ['solid', 'wood', 'tile', 'carpet', 'concrete'];
const WALL_PATTERNS: readonly WallPattern[] = [
  'solid',
  'brick',
  'wallpaper',
  'panel',
  'plaster',
  'siding',
  'tile',
];
const ROOF_STYLES: readonly RoofStyle[] = ['none', 'flat', 'gable', 'hipped'];
const SOFA_SHAPES: readonly SofaShape[] = ['standard', 'L-shape', 'U-shape'];

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPositiveNumber(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0;
}

/**
 * A room dimension must be finite AND strictly positive (0/negative break
 * PlaneGeometry, the floor-plan fit, and collision math) and sanely bounded so a
 * corrupt value can't blow up the geometry.
 */
function isRoomDimension(value: unknown): value is number {
  return isPositiveNumber(value) && value <= MAX_ROOM_DIMENSION;
}

/**
 * Item dims need an upper bound too: room dims are capped at 100 but a
 * crafted item `width: 1e12` passed a bare positivity check and destroyed
 * the scene scale (#121).
 */
function isItemDimension(value: unknown): value is number {
  return isPositiveNumber(value) && value <= MAX_ITEM_DIMENSION;
}

function isOptionalPositiveNumber(value: unknown): boolean {
  return value === undefined || isPositiveNumber(value);
}

function isOptionalBoolean(value: unknown): boolean {
  return value === undefined || typeof value === 'boolean';
}

/**
 * A floor-plan image flows straight into `new THREE.TextureLoader().load(url)`
 * in three/room-builder.ts. A poisoned localStorage entry or imported JSON
 * could point it at `http://attacker/beacon.png`, firing an outbound request on
 * load. Only accept inline `data:image/...` URLs so nothing can trigger a
 * network fetch.
 */
function isDataImageUrl(value: unknown): value is string {
  return typeof value === 'string' && /^data:image\//.test(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

function isVec2(value: unknown): boolean {
  return isPlainObject(value) && isFiniteNumber(value.x) && isFiniteNumber(value.z);
}

export function isFurnitureItem(value: unknown): value is FurnitureItem {
  if (!isPlainObject(value)) return false;
  const v = value;
  if (
    typeof v.id !== 'string' ||
    typeof v.type !== 'string' ||
    typeof v.name !== 'string' ||
    !isItemDimension(v.width) ||
    !isItemDimension(v.depth) ||
    !isItemDimension(v.height) ||
    typeof v.color !== 'string' ||
    typeof v.icon !== 'string'
  ) {
    return false;
  }
  if (v.price !== undefined && !isFiniteNumber(v.price)) return false;
  if (!isOptionalString(v.category)) return false;
  if (v.position !== undefined && !isVec2(v.position)) return false;
  if (v.rotation !== undefined && !isFiniteNumber(v.rotation)) return false;
  // Ranges must be positive: negative signal/vision values invert ring and
  // cone geometry (#121); too long a range is clamped by the repair (#553).
  // FOV additionally caps at a full circle.
  if (!isOptionalPositiveNumber(v.signalRange)) return false;
  if (!isOptionalPositiveNumber(v.visionRange)) return false;
  if (v.visionFov !== undefined && (!isPositiveNumber(v.visionFov) || v.visionFov > 360)) return false;
  if (v.wallRotation !== undefined && !isFiniteNumber(v.wallRotation)) return false;
  // Sill height places the window hole in the wall (#204).
  if (v.sillHeight !== undefined && !isSillHeight(v.sillHeight)) return false;
  // Enum-ish fields ingested from external data must match their unions —
  // an unknown sofaShape reaches builder switch statements unchecked (#121).
  // cctvModelId only needs to be a string: unknown ids fall back to the
  // default model at lookup time. The retired `stairsDirection` is not
  // checked at all — parseStoredLayout strips it (#410).
  if (v.sofaShape !== undefined && !SOFA_SHAPES.includes(v.sofaShape as SofaShape)) return false;
  if (v.stairsShape !== undefined && !isStairsShape(v.stairsShape)) return false;
  if (v.stairsLeadIn !== undefined && !isStairsLeadIn(v.stairsLeadIn)) return false;
  if (!isOptionalString(v.cctvModelId)) return false;
  // A group id only ever compares equal to other items' ids (#154): any
  // non-empty string is a valid group, anything else is corruption.
  if (v.groupId !== undefined && (typeof v.groupId !== 'string' || v.groupId === '')) return false;
  // Booleans must be real booleans: a corrupt `locked:"no"` reads truthy for
  // keyboard-delete guards yet fails `=== true` drag checks, desyncing the two.
  if (!isOptionalBoolean(v.locked)) return false;
  if (!isOptionalBoolean(v.mirrored)) return false;
  if (!isOptionalBoolean(v.swingOut)) return false;
  // Any string: a style this type doesn't come in is dropped by repairItem (#922).
  if (!isOptionalString(v.openingStyle)) return false;
  if (!isOptionalBoolean(v.cameraBracket)) return false;
  if (!isOptionalBoolean(v.isCCTV)) return false;
  if (!isOptionalBoolean(v.isWiFiAccessPoint)) return false;
  if (!isOptionalBoolean(v.hasVisionCone)) return false;
  // The body of the player's own piece (#1110): it reaches the builder's switch.
  if (v.customShape !== undefined && !isCustomShape(v.customShape)) return false;
  // A switch's lamps (#1112): a list of ids; repairItem and the floor's repair keep it to real lamps.
  if (v.controlsLamps !== undefined && (!Array.isArray(v.controlsLamps) || !v.controlsLamps.every((id) => typeof id === 'string'))) return false;
  // Free stacking (#1115): the surface's id, and a shelf index; pruneRests keeps them to real surfaces.
  if (v.restsOn !== undefined && (typeof v.restsOn !== 'string' || v.restsOn === '')) return false;
  if (v.restLevel !== undefined && !(Number.isInteger(v.restLevel) && (v.restLevel as number) >= 0 && (v.restLevel as number) < 64)) return false;
  // An imported model's ref (#1179): any string here; repairItem drops one that isn't a ref on a piece.
  if (!isOptionalString(v.modelRef)) return false;
  // A person's body (#1201): any string here; repairItem drops one that isn't a body, or not on a person.
  if (!isOptionalString(v.personBody)) return false;
  // A person's pose (#1202): the same, dropped by repairItem unless it is a pose on a person.
  if (!isOptionalString(v.personPose)) return false;
  // A placed sitter (#1216): the seat's id, a place index and a pose; pruneSeats keeps them to real seats and poses.
  return true;
}

export function isFloorLayout(value: unknown): value is FloorLayout {
  if (!isPlainObject(value)) return false;
  const v = value;
  if (typeof v.id !== 'string') return false;
  if (typeof v.name !== 'string') return false;
  if (typeof v.floorColor !== 'string') return false;
  if (!isItemList(v.items)) return false;
  // Patterns must match their unions, not just be strings: an unknown key
  // reaches `PATTERNS[pattern].draw(...)` in the texture builders and throws
  // on every scene build — and because the layout would keep validating, it
  // would keep autosaving and crash every subsequent mount too (#208). Same
  // class as the sofaShape check above (#121).
  if (v.floorPattern !== undefined && !FLOOR_PATTERNS.includes(v.floorPattern as FloorPattern)) {
    return false;
  }
  if (v.wallPattern !== undefined && !WALL_PATTERNS.includes(v.wallPattern as WallPattern)) {
    return false;
  }
  // Keys other than the four walls, and unknown or repeated hidden walls,
  // are dropped by parseStoredLayout rather than refused (#350).
  if (v.wallColors !== undefined && !isWallColors(v.wallColors)) return false;
  if (v.facade !== undefined && !isFacade(v.facade)) return false;
  if (v.hiddenWalls !== undefined) {
    if (!Array.isArray(v.hiddenWalls)) return false;
    if (!v.hiddenWalls.every((wall) => typeof wall === 'string')) return false;
  }
  if (v.interiorWalls !== undefined) {
    if (!Array.isArray(v.interiorWalls)) return false;
    for (const wall of v.interiorWalls) {
      if (!isPlainObject(wall)) return false;
      if (
        typeof wall.id !== 'string' ||
        !isFiniteNumber(wall.x1) ||
        !isFiniteNumber(wall.z1) ||
        !isFiniteNumber(wall.x2) ||
        !isFiniteNumber(wall.z2)
      ) {
        return false;
      }
      if (!isOptionalString(wall.color) || !isOptionalString(wall.colorB)) return false;
      if (!isOptionalWallPattern(wall.pattern) || !isOptionalWallPattern(wall.patternB)) return false;
    }
  }
  // Storey height feeds every floor's elevation and the roof base: a zero,
  // negative or absurd value collapses or launches the whole stack (#202).
  if (v.height !== undefined && !isStoreyHeight(v.height)) return false;
  // Zone rectangles are painted and measured as-is: a NaN corner or a
  // negative size must not reach the renderer or the stats (#155).
  if (v.zones !== undefined) {
    if (!Array.isArray(v.zones)) return false;
    if (!v.zones.every(isRoomZone)) return false;
    for (const zone of v.zones as RoomZone[]) {
      if (zone.floorPattern !== undefined && !FLOOR_PATTERNS.includes(zone.floorPattern)) return false;
      if (!isOptionalString(zone.floorColor)) return false;
    }
  }
  return true;
}

function isOptionalWallPattern(value: unknown): boolean {
  return value === undefined || WALL_PATTERNS.includes(value as WallPattern);
}

/** The outside finish (#918): its pattern from the list, its colours strings, like the inside's. */
function isFacade(value: unknown): value is FacadeFinish {
  if (!isPlainObject(value)) return false;
  if (value.pattern !== undefined && !WALL_PATTERNS.includes(value.pattern as WallPattern)) return false;
  return value.colors === undefined || isWallColors(value.colors);
}

function isItemList(value: unknown): value is FurnitureItem[] {
  return Array.isArray(value) && value.every(isFurnitureItem);
}

function isWallColors(value: unknown): value is Record<string, string> {
  return (
    isPlainObject(value) && Object.values(value).every((color) => typeof color === 'string')
  );
}

export function isRoomLayout(value: unknown): value is RoomLayout {
  if (!isPlainObject(value)) return false;
  const v = value;

  if (typeof v.name !== 'string') return false;
  if (!isOptionalString(v.id)) return false;
  if (!isRoomDimension(v.width)) return false;
  if (!isRoomDimension(v.height)) return false;
  if (
    !Array.isArray(v.floors) ||
    v.floors.length === 0 ||
    v.floors.length > MAX_FLOORS ||
    !v.floors.every(isFloorLayout)
  ) {
    return false;
  }

  if (v.floorPlanImage !== undefined && !isDataImageUrl(v.floorPlanImage)) return false;
  // A stored plan image's ref (#936).
  if (v.floorPlanImageRef !== undefined && !isPlanImageRef(v.floorPlanImageRef)) return false;
  // Opacity outside [0,1] is corruption, not preference — the UI slider only
  // produces this range and canvas globalAlpha silently misbehaves outside it.
  if (
    v.floorPlanOpacity !== undefined &&
    (!isFiniteNumber(v.floorPlanOpacity) || v.floorPlanOpacity < 0 || v.floorPlanOpacity > 1)
  ) {
    return false;
  }
  if (
    v.floorPlanFitMode !== undefined &&
    !FIT_MODES.includes(v.floorPlanFitMode as FloorPlanFitMode)
  ) {
    return false;
  }

  if (v.roof !== undefined) {
    if (!isPlainObject(v.roof)) return false;
    const roof = v.roof;
    if (!ROOF_STYLES.includes(roof.style as RoofStyle)) return false;
    if (!isOptionalString(roof.color)) return false;
    // Dormer numbers size real geometry on the roof; an absurd width or a
    // non-finite offset must not reach the builder (#203).
    if (roof.dormers !== undefined) {
      if (!Array.isArray(roof.dormers) || roof.dormers.length > MAX_DORMERS) return false;
      if (!roof.dormers.every(isDormerSpec)) return false;
    }
  }

  // Terrain heights place the whole outdoor scene and the plinth depth; a
  // non-finite or absurd value would sink or launch the lot (#202).
  if (v.terrain !== undefined) {
    if (!isPlainObject(v.terrain)) return false;
    if (!isTerrainY(v.terrain.frontY) || !isTerrainY(v.terrain.backY)) return false;
  }
  if (v.entrance !== undefined && !isEntranceSpec(v.entrance)) return false;
  if (v.frontage !== undefined && v.frontage !== 'garden' && v.frontage !== 'pavement') return false;
  // The street's houses are generated from these (#310): an unknown flag or
  // a non-integer seed must not reach the generator.
  if (v.neighbours !== undefined) {
    if (!isPlainObject(v.neighbours)) return false;
    for (const [key, value] of Object.entries(v.neighbours)) {
      if (key === 'seed') {
        if (!isStreetSeed(value)) return false;
      } else if (!NEIGHBOUR_FLAGS.includes(key as NeighbourFlag) || typeof value !== 'boolean') {
        return false;
      }
    }
  }

  return true;
}

/**
 * Accepts either the current multi-floor shape or the legacy single-floor
 * shape (with top-level `items` / `floorColor` / `wallColors` / etc.) and
 * normalises both to the current `RoomLayout` shape. Returns `null` if the
 * input matches neither.
 *
 * The result holds only the fields the app knows (#350), within the caps
 * above, with unique ids (#338). Only a structurally invalid value is
 * refused; anything over a cap is repaired. An input that already is
 * exactly that comes back as-is.
 */
export function parseStoredLayout(value: unknown): RoomLayout | null {
  const layout = isRoomLayout(value)
    ? value
    : isLegacySingleFloorLayout(value)
      ? migrateLegacyLayout(value)
      : null;
  return layout && withUniqueIds(repairLayout(layout));
}

/*
 * Whitelists (#350). Every object in a parsed layout is rebuilt from these,
 * so unknown keys — `bloat`, an own `__proto__`, fields nothing reads any
 * more like the retired `stairsDirection` (#410) — stop riding along in
 * every save and share link. Each list is a full `Record` of its type's
 * keys, so a field added to the type without being listed here fails to
 * compile instead of being silently dropped on load.
 */
function keysOf<T>(keys: Record<keyof T, true>): readonly string[] {
  return Object.keys(keys);
}

const LAYOUT_KEYS = keysOf<RoomLayout>({
  id: true,
  name: true,
  width: true,
  height: true,
  floors: true,
  roof: true,
  floorPlanImage: true,
  floorPlanImageRef: true,
  floorPlanOpacity: true,
  floorPlanFitMode: true,
  floorPlanTransform: true,
  floorPlanMode: true,
  terrain: true,
  neighbours: true,
  entrance: true,
  cutout: true,
  frontage: true,
  budget: true,
  challenge: true,
  commission: true,
  grounds: true,
  sunSite: true,
  cozy: true,
  takeoff: true,
});
const FLOOR_KEYS = keysOf<FloorLayout>({
  id: true,
  name: true,
  items: true,
  floorColor: true,
  floorPattern: true,
  wallPattern: true,
  wallColors: true,
  facade: true,
  hiddenWalls: true,
  interiorWalls: true,
  zones: true,
  dimensions: true,
  height: true,
  balconies: true,
  // A storey's own tracing image (#936); never on floors[0], whose plan is the house's.
  floorPlanImage: true,
  floorPlanImageRef: true,
  floorPlanOpacity: true,
  floorPlanFitMode: true,
  floorPlanTransform: true,
  floorPlanMode: true,
  floorImage: true,
  wallImage: true,
  notes: true,
});
const ITEM_KEYS = keysOf<FurnitureItem>({
  id: true,
  type: true,
  name: true,
  width: true,
  depth: true,
  height: true,
  color: true,
  icon: true,
  price: true,
  category: true,
  position: true,
  rotation: true,
  isWiFiAccessPoint: true,
  isCCTV: true,
  signalRange: true,
  hasVisionCone: true,
  visionRange: true,
  visionFov: true,
  cctvModelId: true,
  wallRotation: true,
  cameraBracket: true,
  sofaShape: true,
  locked: true,
  mirrored: true,
  swingOut: true,
  openingStyle: true,
  stairsShape: true,
  stairsLeadIn: true,
  sillHeight: true,
  groupId: true,
  customShape: true,
  controlsLamps: true,
  restsOn: true,
  restLevel: true,
  photoRef: true,
  modelRef: true,
  personBody: true,
  personPose: true,
  sitsOn: true,
  seatPlace: true,
  seatPose: true,
});
const VEC2_KEYS = ['x', 'z'] as const;
const FACADE_KEYS = keysOf<FacadeFinish>({ pattern: true, colors: true });
const WALL_KEYS = keysOf<InteriorWall>({ id: true, x1: true, z1: true, x2: true, z2: true, color: true, colorB: true, pattern: true, patternB: true, image: true, imageB: true, height: true });
const DIMENSION_KEYS = keysOf<PinnedDimension>({ id: true, a: true, b: true, offset: true });
const NOTE_KEYS = keysOf<PlanNote>({ id: true, x: true, z: true, text: true });
const ZONE_KEYS = keysOf<RoomZone>({ id: true, name: true, color: true, x: true, z: true, w: true, d: true, outline: true, holes: true, floorPattern: true, floorColor: true });
const ROOF_KEYS = keysOf<RoofSpec>({ style: true, color: true, pitch: true, ridge: true, dormers: true });
const DORMER_KEYS = keysOf<DormerSpec>({
  id: true,
  side: true,
  width: true,
  offset: true,
  height: true,
  setback: true,
  openings: true,
  window: true,
  balcony: true,
  color: true,
});
const OPENING_KEYS = keysOf<DormerOpening>({ kind: true, from: true, to: true });
const TERRAIN_KEYS = keysOf<TerrainSpec>({ frontY: true, backY: true });
const CUTOUT_KEYS = keysOf<FootprintCutout>({ corner: true, width: true, depth: true });
const ENTRANCE_KEYS = keysOf<EntranceSpec>({ width: true, depth: true, offset: true, height: true, door: true });

/** `value` itself when it has no other own keys; otherwise a copy holding only `keys`. */
function pick<T extends object>(value: T, keys: readonly string[]): T {
  if (Object.keys(value).every((key) => keys.includes(key))) return value;
  const source = value as Record<string, unknown>;
  const copy: Record<string, unknown> = {};
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(source, key)) copy[key] = source[key];
  }
  return copy as T;
}

/** `list.map(fn)`, or `list` itself when `fn` changed nothing (copy-on-write). */
function mapSame<T>(list: T[], fn: (entry: T) => T): T[] {
  let changed = false;
  const next = list.map((entry) => {
    const mapped = fn(entry);
    if (mapped !== entry) changed = true;
    return mapped;
  });
  return changed ? next : list;
}

/** `pick`, then overwrite the fields `patch` cleaned; `value` itself when nothing changed. */
function rebuild<T extends object>(value: T, keys: readonly string[], patch: Partial<T>): T {
  const picked = pick(value, keys);
  const changed = (Object.keys(patch) as (keyof T)[]).filter((key) => patch[key] !== picked[key]);
  if (changed.length === 0) return picked;
  return { ...picked, ...patch };
}

/** `text` cut to `max` UTF-16 units, never leaving half a surrogate pair. */
export function capText(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}

export function clampCoordinate(value: number): number {
  return Math.min(MAX_COORDINATE, Math.max(-MAX_COORDINATE, value));
}

/** The first `max` entries; `list` itself when it already fits. */
function sliceTo<T>(list: T[], max: number): T[] {
  return list.length <= max ? list : list.slice(0, max);
}

/**
 * Cut a floor's list to its cap while always keeping the porch entry
 * (`keep`): the porch door and back wall are added by the entrance re-fit
 * after everything else, so a plain slice dropped them on every reload of a
 * full floor. Other entries get `max - 1` — the slot the reducer keeps free
 * for the porch (#332). Returns the input when nothing is cut.
 */
function capKeeping<T extends { id: string }>(list: T[], max: number, keep: string): T[] {
  if (list.length < max) return list;
  let porchKept = false;
  let others = 0;
  const kept = list.filter((entry) => {
    if (entry.id === keep && !porchKept) {
      porchKept = true;
      return true;
    }
    if (others >= max - 1) return false;
    others += 1;
    return true;
  });
  return kept.length === list.length ? list : kept;
}

function repairVec2(vec: { x: number; z: number }): { x: number; z: number } {
  const picked = pick(vec, VEC2_KEYS);
  const x = clampCoordinate(picked.x);
  const z = clampCoordinate(picked.z);
  return x === picked.x && z === picked.z ? picked : { x, z };
}

const KNOWN_CATEGORIES: ReadonlySet<string> = new Set(CATEGORIES.map(({ key }) => key));
const CATALOG_CATEGORY: ReadonlyMap<string, FurnitureCategory> = new Map(
  FURNITURE_CATALOG.map(({ type, category }) => [type, category])
);

/**
 * An item brought within the caps, keeping only the keys the app knows; the
 * item itself when it already is. Every way an item enters the editor runs
 * it: a stored house, a custom set and the reducer's incoming items (#553).
 */
export function repairItem(item: FurnitureItem): FurnitureItem {
  const patch: Partial<FurnitureItem> = {
    id: capText(item.id, MAX_ID_LENGTH),
    type: capText(item.type, MAX_ID_LENGTH),
    name: capText(item.name, MAX_NAME_LENGTH),
    color: capText(item.color, MAX_COLOR_LENGTH),
    icon: capText(item.icon, MAX_ICON_LENGTH),
  };
  if (item.cctvModelId !== undefined) patch.cctvModelId = capText(item.cctvModelId, MAX_ID_LENGTH);
  if (item.groupId !== undefined) patch.groupId = capText(item.groupId, MAX_ID_LENGTH);
  if (item.restsOn !== undefined) patch.restsOn = capText(item.restsOn, MAX_ID_LENGTH);
  if (typeof item.sitsOn === 'string') patch.sitsOn = capText(item.sitsOn, MAX_ID_LENGTH);
  if (item.controlsLamps !== undefined) {
    const ids = cleanLinkIds(item.controlsLamps, item.id);
    const capped = ids.some((id) => id.length > MAX_ID_LENGTH) ? ids.map((id) => capText(id, MAX_ID_LENGTH)) : ids;
    if (capped !== item.controlsLamps) patch.controlsLamps = [...capped];
  }
  // A negative price turns the budget and every cost total upside down (#350).
  if (item.price !== undefined && item.price < 0) patch.price = 0;
  if (item.signalRange !== undefined && item.signalRange > MAX_RANGE_M) patch.signalRange = MAX_RANGE_M;
  if (item.visionRange !== undefined && item.visionRange > MAX_RANGE_M) patch.visionRange = MAX_RANGE_M;
  if (item.position) patch.position = repairVec2(item.position);
  // The category decides whether an item is garden furniture (collisions,
  // floor area, walkers), so a catalogue type without one, or with an
  // unknown one, takes the catalogue's (#662). An unknown category on an
  // unknown type is dropped: it only ever reaches lookups keyed by it.
  const knownCategory = item.category !== undefined && KNOWN_CATEGORIES.has(item.category);
  const catalogCategory = CATALOG_CATEGORY.get(item.type);
  if (!knownCategory && catalogCategory) patch.category = catalogCategory;
  const rebuilt = rebuild(item, ITEM_KEYS, patch);
  // `swingOut` is only ever `true`; a stored `false` means the default (#917).
  const swung = (rebuilt.swingOut as boolean | undefined) === false ? withoutSwingOut(rebuilt) : rebuilt;
  // A style no door or window comes in is no style (#922); readers ignore one on the wrong type.
  const styled = swung.openingStyle !== undefined && !isOpeningStyle(swung.openingStyle) ? withoutOpeningStyle(swung) : swung;
  // A photo names its image by ref (#1111): anything else is dropped, never the item.
  const photoChecked = styled.photoRef !== undefined && !isPlanImageRef(styled.photoRef) ? withoutPhoto(styled) : styled;
  // An imported model is named by ref, and only by a piece of My furniture (#1179): anything else is dropped, never the item.
  const modelChecked = photoChecked.modelRef !== undefined && itemModelRef(photoChecked) === null ? withoutModel(photoChecked) : photoChecked;
  // A body is one of the eight, and only a person has one (#1201): anything else is dropped, never the item.
  const bodyChecked =
    modelChecked.personBody !== undefined && (modelChecked.type !== 'person' || !isPersonBodyName(modelChecked.personBody))
      ? withoutPersonBody(modelChecked)
      : modelChecked;
  // A pose is one of the poses, and only a person has one (#1202).
  const repaired =
    bodyChecked.personPose !== undefined && (bodyChecked.type !== 'person' || !isPersonPose(bodyChecked.personPose))
      ? withoutPersonPose(bodyChecked)
      : bodyChecked;
  // A seat (#1216) is a seat's id, a small place index and a pose name: anything else drops the seat, never the item.
  const seatChecked = badSeat(repaired) ? withoutSeatFields(repaired) : repaired;
  if (knownCategory || catalogCategory || seatChecked.category === undefined) return seatChecked;
  const { category: _unknown, ...rest } = seatChecked;
  return rest;
}

/** The most places one seat has (a seat's slots); a stored index past it is no place. */
const MAX_SEAT_PLACE = 64;

function badSeat(item: FurnitureItem): boolean {
  const { sitsOn, seatPlace, seatPose } = item as { sitsOn?: unknown; seatPlace?: unknown; seatPose?: unknown };
  if (sitsOn !== undefined && (typeof sitsOn !== 'string' || sitsOn === '')) return true;
  if (seatPlace !== undefined && !(typeof seatPlace === 'number' && Number.isInteger(seatPlace) && seatPlace >= 0 && seatPlace < MAX_SEAT_PLACE)) return true;
  return seatPose !== undefined && typeof seatPose !== 'string';
}

function withoutSeatFields(item: FurnitureItem): FurnitureItem {
  const { sitsOn: _on, seatPlace: _place, seatPose: _pose, ...rest } = item;
  return rest;
}

function withoutSwingOut(item: FurnitureItem): FurnitureItem {
  const { swingOut: _default, ...rest } = item;
  return rest;
}

function withoutPersonPose(item: FurnitureItem): FurnitureItem {
  const { personPose: _bad, ...rest } = item;
  return rest;
}

function withoutPersonBody(item: FurnitureItem): FurnitureItem {
  const { personBody: _bad, ...rest } = item;
  return rest;
}

function withoutModel(item: FurnitureItem): FurnitureItem {
  const { modelRef: _bad, ...rest } = item;
  return rest;
}

function withoutPhoto(item: FurnitureItem): FurnitureItem {
  const { photoRef: _bad, ...rest } = item;
  return rest;
}

/** `holder` with its image finishes (#1111) repaired: a bad one is dropped, never the storey or the wall. */
function repairSurfaceImages<T extends object>(holder: T, keys: readonly (keyof T & string)[]): T {
  let next: T = holder;
  for (const key of keys) {
    const value = holder[key];
    if (value === undefined) continue;
    const repaired = repairSurfaceImage(value);
    if (repaired === value) continue;
    if (next === holder) next = { ...holder };
    if (repaired) (next as Record<string, unknown>)[key] = repaired;
    else delete (next as Record<string, unknown>)[key];
  }
  return next;
}

function withoutOpeningStyle(item: FurnitureItem): FurnitureItem {
  const { openingStyle: _none, ...rest } = item;
  return rest;
}

function repairWall(wall: InteriorWall): InteriorWall {
  const patch: Partial<InteriorWall> = {
    id: capText(wall.id, MAX_ID_LENGTH),
    x1: clampCoordinate(wall.x1),
    z1: clampCoordinate(wall.z1),
    x2: clampCoordinate(wall.x2),
    z2: clampCoordinate(wall.z2),
  };
  if (wall.color !== undefined) patch.color = capText(wall.color, MAX_COLOR_LENGTH);
  if (wall.colorB !== undefined) patch.colorB = capText(wall.colorB, MAX_COLOR_LENGTH);
  const repaired = repairSurfaceImages(rebuild(wall, WALL_KEYS, patch), ['image', 'imageB']);
  // A half wall's top (#1178) that isn't one, or out of range, is dropped:
  // the wall loads at full height. Never a reason to refuse the save.
  if (repaired.height === undefined || isHalfWallHeight(repaired.height)) return repaired;
  const { height: _bad, ...full } = repaired;
  return full;
}

/** An empty floor colour means none: the storey's stands in (#720). */
function withoutEmptyFinish(zone: RoomZone): RoomZone {
  if (zone.floorColor !== '') return zone;
  const { floorColor: _empty, ...rest } = zone;
  return rest;
}

function repairWallColors(all: Partial<Record<WallId, string>>): Partial<Record<WallId, string>> {
  const colors = Object.entries(all).filter(([wall]) => WALL_IDS.includes(wall as WallId));
  const clean = colors.every(([, color]) => color.length <= MAX_COLOR_LENGTH);
  return clean && colors.length === Object.keys(all).length
    ? all
    : Object.fromEntries(colors.map(([wall, color]) => [wall, capText(color, MAX_COLOR_LENGTH)]));
}

/** Only its own fields, its colours repaired like the inside's (#918). */
function repairFacade(facade: FacadeFinish): FacadeFinish | null {
  const colors = facade.colors ? repairWallColors(facade.colors) : undefined;
  const repaired = rebuild(facade, FACADE_KEYS, colors ? { colors } : {});
  // An empty colour map or facade says nothing: drop it, so a load shows
  // "Match inside" only when something differs.
  if (repaired.colors && Object.keys(repaired.colors).length === 0) {
    const { colors: _empty, ...rest } = repaired;
    return rest.pattern ? rest : null;
  }
  return repaired.pattern || repaired.colors ? repaired : null;
}

function repairFloor(floor: FloorLayout): FloorLayout {
  const patch: Partial<FloorLayout> = {
    id: capText(floor.id, MAX_ID_LENGTH),
    name: capText(floor.name, MAX_NAME_LENGTH),
    floorColor: capText(floor.floorColor, MAX_COLOR_LENGTH),
    // A switch keeps only lamps on its own storey (#1112).
    // A rest only on a real surface of the same storey (#1115).
    items: pruneSeats(pruneRests(pruneSwitchLinks(mapSame(capKeeping(floor.items, MAX_ITEMS_PER_FLOOR, ENTRANCE_DOOR_ID), repairItem)))),
  };
  if (floor.wallColors) patch.wallColors = repairWallColors(floor.wallColors);
  const facade = floor.facade ? repairFacade(floor.facade) : undefined;
  if (facade) patch.facade = facade;
  if (floor.hiddenWalls) {
    const all = floor.hiddenWalls;
    const clean = all.filter((wall, index) => WALL_IDS.includes(wall) && all.indexOf(wall) === index);
    patch.hiddenWalls = clean.length === all.length ? all : clean;
  }
  if (floor.interiorWalls) {
    // A zero-length wall has no direction to build, cut or snap to (#350).
    const repaired = mapSame(floor.interiorWalls, repairWall);
    const walls = repaired.filter((wall) => wall.x1 !== wall.x2 || wall.z1 !== wall.z2);
    patch.interiorWalls = capKeeping(
      walls.length === repaired.length ? repaired : walls,
      MAX_INTERIOR_WALLS_PER_FLOOR,
      ENTRANCE_WALL_ID
    );
  }
  if (floor.zones) {
    patch.zones = mapSame(mapSame(sliceTo(floor.zones, MAX_ZONES), withoutEmptyFinish), (zone) =>
      rebuild(zone, ZONE_KEYS, {
        id: capText(zone.id, MAX_ID_LENGTH),
        name: capText(zone.name, MAX_NAME_LENGTH),
        color: capText(zone.color, MAX_COLOR_LENGTH),
        ...(zone.outline ? { outline: mapSame(zone.outline, repairVec2) } : {}),
        ...(zone.holes ? { holes: mapSame(zone.holes, (hole) => mapSame(hole, repairVec2)) } : {}),
        ...(zone.floorColor !== undefined ? { floorColor: capText(zone.floorColor, MAX_COLOR_LENGTH) } : {}),
      })
    );
  }
  // Pinned dimensions (#921) are notes on the plan: a bad one is dropped, never the house.
  const dimensions = floor.dimensions === undefined ? undefined : repairDimensions(floor.dimensions as unknown);
  if (dimensions) patch.dimensions = dimensions;
  // Balconies (#1117) are repaired, never refused: malformed ones go.
  const balconies = floor.balconies === undefined ? undefined : repairBalconies(floor.balconies as unknown) ?? null;
  if (balconies) patch.balconies = balconies;
  // Plan notes (#1181), like the pins: a bad one is dropped, never the house.
  const notes = floor.notes === undefined ? undefined : repairNotes(floor.notes as unknown);
  if (notes) patch.notes = notes;
  let repaired = repairSurfaceImages(repairStoreyPlan(rebuild(floor, FLOOR_KEYS, patch)), ['floorImage', 'wallImage']);
  if (facade === null) {
    const { facade: _empty, ...rest } = repaired;
    repaired = rest;
  }
  if (dimensions === null) {
    const { dimensions: _none, ...rest } = repaired;
    repaired = rest;
  }
  if (balconies === null) {
    const { balconies: _none, ...rest } = repaired;
    repaired = rest;
  }
  if (notes === null) {
    const { notes: _none, ...rest } = repaired;
    repaired = rest;
  }
  return repaired;
}

/**
 * A storey's plan notes as stored (#1181): only well-formed notes with an id
 * of their own, at most `MAX_NOTES_PER_FLOOR`, the anchor in range, the text
 * clean (`cleanNoteText`) and not empty, and no other keys. Null when none
 * is left: the key goes.
 */
function repairNotes(value: unknown): PlanNote[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const kept: PlanNote[] = [];
  let changed = value.length > MAX_NOTES_PER_FLOOR;
  for (const entry of value.slice(0, MAX_NOTES_PER_FLOOR) as unknown[]) {
    const id = isPlanNote(entry) ? capText(entry.id, MAX_ID_LENGTH) : null;
    const text = isPlanNote(entry) ? cleanNoteText(entry.text) : '';
    if (!isPlanNote(entry) || id === null || seen.has(id) || text === '') {
      changed = true;
      continue;
    }
    const note = rebuild(entry, NOTE_KEYS, { id, x: clampCoordinate(entry.x), z: clampCoordinate(entry.z), text });
    if (note !== entry) changed = true;
    seen.add(id);
    kept.push(note);
  }
  if (kept.length === 0) return null;
  return changed ? kept : (value as PlanNote[]);
}

/**
 * An upper storey's own tracing image (#936), repaired, never refused: a
 * bad field is dropped (the storey loses only that), an opacity is clamped
 * into range. The same object when nothing needs it.
 */
function repairStoreyPlan(floor: FloorLayout): FloorLayout {
  const bad: (keyof FloorLayout)[] = [];
  if (floor.floorPlanImage !== undefined && !isDataImageUrl(floor.floorPlanImage)) bad.push('floorPlanImage');
  if (floor.floorPlanImageRef !== undefined && !isPlanImageRef(floor.floorPlanImageRef)) bad.push('floorPlanImageRef');
  if (floor.floorPlanFitMode !== undefined && !FIT_MODES.includes(floor.floorPlanFitMode)) bad.push('floorPlanFitMode');
  if (floor.floorPlanMode !== undefined && !isFloorPlanMode(floor.floorPlanMode)) bad.push('floorPlanMode');
  if (floor.floorPlanOpacity !== undefined && !isFiniteNumber(floor.floorPlanOpacity)) bad.push('floorPlanOpacity');
  const transform = floor.floorPlanTransform === undefined ? undefined : repairFloorPlanTransform(floor.floorPlanTransform);
  if (floor.floorPlanTransform !== undefined && transform === undefined) bad.push('floorPlanTransform');
  const opacity = isFiniteNumber(floor.floorPlanOpacity) ? Math.min(1, Math.max(0, floor.floorPlanOpacity)) : undefined;
  const opacityChanged = opacity !== undefined && opacity !== floor.floorPlanOpacity;
  const transformChanged = transform !== undefined && transform !== floor.floorPlanTransform;
  if (bad.length === 0 && !opacityChanged && !transformChanged) return floor;
  const next: FloorLayout = { ...floor };
  for (const key of bad) delete next[key];
  if (opacityChanged) next.floorPlanOpacity = opacity;
  if (transformChanged) next.floorPlanTransform = transform;
  return next;
}

/** The ground floor's plan is the house's (#936): plan fields on `floors[0]` itself are dropped. */
function withoutGroundFloorPlanFields(floors: FloorLayout[]): FloorLayout[] {
  const ground = floors[0];
  if (!ground || !PLAN_FIELD_KEYS.some((key) => ground[key] !== undefined)) return floors;
  const next: FloorLayout = { ...ground };
  for (const key of PLAN_FIELD_KEYS) delete next[key];
  return [next, ...floors.slice(1)];
}

const PLAN_FIELD_KEYS = ['floorPlanImage', 'floorPlanImageRef', 'floorPlanOpacity', 'floorPlanFitMode', 'floorPlanTransform', 'floorPlanMode'] as const;

/**
 * A storey's pinned dimensions as stored (#921): only well-formed pins with
 * an id of their own, at most `MAX_DIMENSIONS_PER_FLOOR`, their numbers in
 * range and no other keys. Null when none is left: the key goes.
 */
function repairDimensions(value: unknown): PinnedDimension[] | null {
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const kept: PinnedDimension[] = [];
  let changed = value.length > MAX_DIMENSIONS_PER_FLOOR;
  for (const entry of value.slice(0, MAX_DIMENSIONS_PER_FLOOR) as unknown[]) {
    const id = isPinnedDimension(entry) ? capText(entry.id, MAX_ID_LENGTH) : null;
    if (!isPinnedDimension(entry) || id === null || seen.has(id)) {
      changed = true;
      continue;
    }
    const picked = rebuild(entry, DIMENSION_KEYS, { id, a: pick(entry.a, VEC2_KEYS), b: pick(entry.b, VEC2_KEYS) });
    const clamped = clampDimension(picked, clampCoordinate);
    if (dimensionLength(clamped) < MIN_DIMENSION_LENGTH) {
      changed = true;
      continue;
    }
    if (clamped !== entry) changed = true;
    seen.add(id);
    kept.push(clamped);
  }
  if (kept.length === 0) return null;
  return changed ? kept : (value as PinnedDimension[]);
}

function repairRoof(roof: RoofSpec): RoofSpec {
  // Pitch and ridge (#916) came after the validator: a pitch that isn't a
  // number, or a ridge that isn't an axis, goes, and the roof keeps today's
  // shape; a pitch out of range is brought into it.
  const pitch: unknown = roof.pitch;
  const ridge: unknown = roof.ridge;
  if ((pitch !== undefined && (typeof pitch !== 'number' || !Number.isFinite(pitch))) || (ridge !== undefined && ridge !== 'x' && ridge !== 'z')) {
    const { pitch: _pitch, ridge: _ridge, ...rest } = roof;
    return repairRoof({
      ...rest,
      ...(typeof pitch === 'number' && Number.isFinite(pitch) ? { pitch } : {}),
      ...(ridge === 'x' || ridge === 'z' ? { ridge } : {}),
    });
  }
  const patch: Partial<RoofSpec> = {};
  if (roof.color !== undefined) patch.color = capText(roof.color, MAX_COLOR_LENGTH);
  if (roof.pitch !== undefined) patch.pitch = clampRoofPitch(roof.pitch);
  if (roof.dormers) {
    patch.dormers = mapSame(roof.dormers, (dormer) => {
      const fields: Partial<DormerSpec> = { id: capText(dormer.id, MAX_ID_LENGTH) };
      if (dormer.color !== undefined) fields.color = capText(dormer.color, MAX_COLOR_LENGTH);
      if (dormer.openings) {
        fields.openings = mapSame(dormer.openings, (opening) => pick(opening, OPENING_KEYS));
      }
      return rebuild(dormer, DORMER_KEYS, fields);
    });
  }
  return rebuild(roof, ROOF_KEYS, patch);
}

/** The floor without the porch's door and back wall; `floor` itself when it has neither. */
function withoutPorchParts(floor: FloorLayout): FloorLayout {
  const items = floor.items.filter((item) => item.id !== ENTRANCE_DOOR_ID);
  const walls = floor.interiorWalls?.filter((wall) => wall.id !== ENTRANCE_WALL_ID);
  if (items.length === floor.items.length && walls?.length === floor.interiorWalls?.length) return floor;
  return { ...floor, items, ...(walls ? { interiorWalls: walls } : {}) };
}

/** A polygon the footprint can't hold, or that crosses itself, goes back to its rectangle (#719). */
function repairZoneShapes(floor: FloorLayout, layout: RoomLayout): FloorLayout {
  if (!floor.zones?.some((zone) => zone.outline)) return floor;
  const footprint = footprintOutline(layout);
  const zones = mapSame(floor.zones, (zone) => (zoneShapeFits(zone, footprint) ? zone : plainZone(zone)));
  return zones === floor.zones ? floor : { ...floor, zones };
}

/**
 * Whitelist every object (#350) and bring every field within the caps above.
 * A file can hold anything in a corner it cuts: fitting is what `setCutout`
 * does, so a loaded L is the same house as one cut here (#727).
 */
function repairLayout(layout: RoomLayout): RoomLayout {
  const repaired = repairFields(layout);
  return repaired.cutout ? fitFloorsToCutout(repaired) : repaired;
}

function repairFields(layout: RoomLayout): RoomLayout {
  // A malformed cut, or one that leaves no wing on this house, is dropped, not
  // refused: the house loads as its rectangle. First, as all below reads it.
  if (layout.cutout !== undefined && (!isFootprintCutout(layout.cutout) || !cutoutFits(layout.cutout, layout.width, layout.height))) {
    const { cutout: _dropped, ...rest } = layout;
    return repairFields(rest);
  }
  // An unknown tracing mode (#920) is dropped: the image is the drawing again, as before the mode.
  if (layout.floorPlanMode !== undefined && !isFloorPlanMode(layout.floorPlanMode)) {
    const { floorPlanMode: _dropped, ...rest } = layout;
    return repairFields(rest);
  }
  const patch: Partial<RoomLayout> = {
    name: capText(layout.name, MAX_NAME_LENGTH),
    floors: withoutGroundFloorPlanFields(mapSame(mapSame(layout.floors, repairFloor), (floor) => repairZoneShapes(floor, layout))),
  };
  if (layout.id !== undefined) patch.id = capText(layout.id, MAX_ID_LENGTH);
  if (layout.roof) patch.roof = repairRoof(layout.roof);
  if (layout.terrain) patch.terrain = pick(layout.terrain, TERRAIN_KEYS);
  // A traced plan's calibration (#726) is repaired, never refused: a bad one
  // costs the image its scale, and the fit mode places it again.
  if (layout.floorPlanTransform !== undefined) {
    const transform = repairFloorPlanTransform(layout.floorPlanTransform);
    if (transform === undefined) {
      const { floorPlanTransform: _dropped, ...rest } = layout;
      return repairFields(rest);
    }
    patch.floorPlanTransform = transform;
  }
  // A share link or a file can carry a porch taller than its storey (#587).
  if (layout.entrance) {
    const entrance = entranceWithinStorey(pick(layout.entrance, ENTRANCE_KEYS), layout);
    patch.entrance = entrance;
    // A porch the street storey is too low for isn't built, so neither are its
    // door and back wall, as on the reducer's re-fit. `door` stays unset: raising
    // the storey brings both back.
    const context = { width: layout.width, depth: layout.height, cutout: layout.cutout, floors: layout.floors, ...(layout.terrain ? { terrain: layout.terrain } : {}) };
    const problem = entranceProblem(entrance, context);
    if (problem === 'too-low' || problem === 'cutout-clash') patch.floors = mapSame(patch.floors ?? layout.floors, withoutPorchParts);
  }
  // A gable or hipped roof covers an L as two wings (#785): it loads as stored.
  if (layout.cutout !== undefined) patch.cutout = pick(layout.cutout, CUTOUT_KEYS);
  // The hard budget (#463e) is repaired, never refused: anything that isn't
  // an object switches it off rather than costing the user their house.
  let source = layout;
  if (layout.budget !== undefined) {
    const budget = repairHardBudget(layout.budget);
    if (budget === undefined) {
      const { budget: _dropped, ...rest } = source;
      source = rest;
    } else {
      patch.budget = budget;
    }
  }
  // The challenge brief (#909) is repaired the same way: one this version
  // doesn't know is dropped, and the house loads without its checklist.
  if (layout.challenge !== undefined) {
    const challenge = repairChallenge(layout.challenge);
    if (challenge === undefined) {
      const { challenge: _dropped, ...rest } = source;
      source = rest;
    } else {
      patch.challenge = challenge;
    }
  }
  // A client's commission (#1022) likewise: one this version can't
  // regenerate is dropped and the house loads as a free build. A house has
  // a commission or a challenge, never both: the commission wins.
  if (layout.commission !== undefined) {
    const commission = repairCommission(layout.commission);
    if (commission === undefined) {
      const { commission: _dropped, ...rest } = source;
      source = rest;
    } else {
      patch.commission = commission;
      if (source.challenge !== undefined) {
        const { challenge: _dropped, ...rest } = source;
        source = rest;
        delete patch.challenge;
      }
    }
  }
  // Garden surfaces (#924) are repaired, never refused: malformed ones go.
  if (layout.grounds !== undefined) {
    const grounds = repairGrounds(layout.grounds);
    if (grounds === undefined) {
      const { grounds: _dropped, ...rest } = source;
      source = rest;
    } else {
      patch.grounds = grounds;
    }
  }
  // The true sun's site (#1106) is repaired, never refused: one that isn't
  // a site goes, and the house keeps the stylised sun.
  if (layout.sunSite !== undefined) {
    const sunSite = cleanSunSite(layout.sunSite);
    if (sunSite === null) {
      const { sunSite: _dropped, ...rest } = source;
      source = rest;
    } else {
      patch.sunSite = sunSite;
    }
  }
  // A cosy prompt (#1124) is repaired too: one this version doesn't know is
  // dropped. A brief or a commission is a game with terms: a house under
  // either is no relaxed prompt, so the prompt goes.
  if (layout.cozy !== undefined) {
    const cozy = source.challenge === undefined && source.commission === undefined ? repairCozy(layout.cozy) : undefined;
    if (cozy === undefined) {
      const { cozy: _dropped, ...rest } = source;
      source = rest;
    } else {
      patch.cozy = cozy;
    }
  }
  // The take-off's rates (#1105) are repaired field by field; nothing usable drops the key.
  if (layout.takeoff !== undefined) {
    const takeoff = repairTakeoffRates(layout.takeoff);
    if (takeoff === undefined) {
      const { takeoff: _dropped, ...rest } = source;
      source = rest;
    } else {
      patch.takeoff = takeoff;
    }
  }
  return rebuild(source, LAYOUT_KEYS, patch);
}

/**
 * Ids are the only handle the reducer has on an item, a floor, a wall or a
 * zone: two items sharing one recolour, delete and drag together (#338). A
 * repeat gets the first free `-2`, `-3`… suffix instead of failing the
 * file. The porch door and the porch's back wall are singletons the
 * reducer re-fits by id, so every copy after the first in the building is
 * dropped.
 */
function withUniqueIds(layout: RoomLayout): RoomLayout {
  const keepFirst = new Set<string>();
  const dropRepeats = <T extends { id: string }>(list: T[], singleton: string): T[] => {
    const kept = list.filter((entry) => {
      if (entry.id !== singleton) return true;
      if (keepFirst.has(singleton)) return false;
      keepFirst.add(singleton);
      return true;
    });
    return kept.length === list.length ? list : kept;
  };
  const floors = mapSame(layout.floors, (floor) => {
    const items = uniqueIds(dropRepeats(floor.items, ENTRANCE_DOOR_ID));
    const walls = floor.interiorWalls && uniqueIds(dropRepeats(floor.interiorWalls, ENTRANCE_WALL_ID));
    const zones = floor.zones && uniqueIds(floor.zones);
    if (items === floor.items && walls === floor.interiorWalls && zones === floor.zones) return floor;
    return { ...floor, items, ...(walls ? { interiorWalls: walls } : {}), ...(zones ? { zones } : {}) };
  });
  const unique = uniqueIds(floors);
  // Dormers are edited and removed by id too (#338).
  const dormers = layout.roof?.dormers && uniqueIds(layout.roof.dormers);
  const roof = layout.roof && dormers && dormers !== layout.roof.dormers ? { ...layout.roof, dormers } : layout.roof;
  if (unique === layout.floors && roof === layout.roof) return layout;
  return { ...layout, floors: unique, ...(roof ? { roof } : {}) };
}

/** `list` itself when its ids are already unique. */
function uniqueIds<T extends { id: string }>(list: T[]): T[] {
  const taken = new Set(list.map((entry) => entry.id));
  if (taken.size === list.length) return list;
  const seen = new Set<string>();
  return list.map((entry) => {
    if (!seen.has(entry.id)) {
      seen.add(entry.id);
      return entry;
    }
    let id = entry.id;
    for (let n = 2; taken.has(id); n++) {
      const suffix = `-${n}`;
      // Stay under the id cap, or the next load would refuse the house.
      id = `${entry.id.slice(0, MAX_ID_LENGTH - suffix.length)}${suffix}`;
    }
    taken.add(id);
    seen.add(id);
    return { ...entry, id };
  });
}

interface LegacySingleFloorLayout {
  id?: string;
  name: string;
  width: number;
  height: number;
  items: FurnitureItem[];
  floorColor: string;
  floorPattern?: string;
  wallPattern?: string;
  wallColors?: Record<string, string>;
  floorPlanImage?: string;
  floorPlanOpacity?: number;
  floorPlanFitMode?: FloorPlanFitMode;
}

function isLegacySingleFloorLayout(value: unknown): value is LegacySingleFloorLayout {
  if (!isPlainObject(value)) return false;
  const v = value;
  return (
    typeof v.name === 'string' &&
    isOptionalString(v.id) &&
    isRoomDimension(v.width) &&
    isRoomDimension(v.height) &&
    typeof v.floorColor === 'string' &&
    isItemList(v.items) &&
    (v.wallColors === undefined || isWallColors(v.wallColors)) &&
    !('floors' in v)
  );
}

function migrateLegacyLayout(legacy: LegacySingleFloorLayout): RoomLayout {
  const groundFloor: FloorLayout = {
    id: 'ground',
    name: 'Ground Floor',
    items: legacy.items,
    floorColor: legacy.floorColor,
    // Only carry patterns the current schema would accept: an unknown value
    // copied verbatim would fail `isRoomLayout` on the NEXT load, turning a
    // recoverable legacy save into an unreadable one (#208).
    ...(legacy.floorPattern && FLOOR_PATTERNS.includes(legacy.floorPattern as FloorPattern)
      ? { floorPattern: legacy.floorPattern as FloorPattern }
      : {}),
    ...(legacy.wallPattern && WALL_PATTERNS.includes(legacy.wallPattern as WallPattern)
      ? { wallPattern: legacy.wallPattern as WallPattern }
      : {}),
    ...(legacy.wallColors ? { wallColors: legacy.wallColors } : {}),
  };

  const layout: RoomLayout = {
    name: legacy.name,
    width: legacy.width,
    height: legacy.height,
    floors: [groundFloor],
  };
  if (legacy.id !== undefined) layout.id = legacy.id;
  // Non-destructive: keep migrating the rest of the layout even if the stored
  // floor plan isn't a safe inline data URL — just drop the image so we never
  // hand a network URL to the texture loader.
  if (isDataImageUrl(legacy.floorPlanImage)) layout.floorPlanImage = legacy.floorPlanImage;
  // Same non-destructive rule for the other floor-plan fields: the legacy
  // shape check doesn't validate them, and a value `isRoomLayout` rejects
  // would brick the migrated save on its second load (#208). Clamp opacity
  // into the accepted [0,1]; drop anything else invalid.
  if (isFiniteNumber(legacy.floorPlanOpacity)) {
    layout.floorPlanOpacity = Math.min(1, Math.max(0, legacy.floorPlanOpacity));
  }
  if (
    legacy.floorPlanFitMode !== undefined &&
    FIT_MODES.includes(legacy.floorPlanFitMode as FloorPlanFitMode)
  ) {
    layout.floorPlanFitMode = legacy.floorPlanFitMode;
  }
  return layout;
}

/** What parsing a stored house left out, by cause (#553). */
export interface StoredEntryLoss {
  /** Entries cut on floors that held more of them than the editor keeps on one floor. */
  overCap: { items: number; walls: number; zones: number };
  /** Repeated porch doors dropped from floors within the item cap. */
  porchDoors: number;
  /** Walls with no length, or repeating the porch's back wall, dropped from floors within the wall cap. */
  unusableWalls: number;
}

interface FloorCounts {
  items: number;
  walls: number;
  zones: number;
}

/** Each floor's item, wall and zone counts, in either stored shape. */
function floorCounts(value: unknown): FloorCounts[] {
  if (!isPlainObject(value)) return [];
  const length = (list: unknown): number => (Array.isArray(list) ? list.length : 0);
  const floors = Array.isArray(value.floors) ? (value.floors as unknown[]) : [value];
  return floors.map((floor) =>
    isPlainObject(floor)
      ? { items: length(floor.items), walls: length(floor.interiorWalls), zones: length(floor.zones) }
      : { items: 0, walls: 0, zones: 0 }
  );
}

/**
 * What `parsed` lost against the `raw` value it was parsed from, or null
 * when nothing was left out. Floor by floor, so each loss gets its own cause:
 * on a floor over a cap, what the cap cut; on any other floor, a repeated
 * porch door or a wall with no length or repeating the porch's back wall.
 * Zones are only ever cut by their cap.
 */
export function storedEntryLoss(raw: unknown, parsed: RoomLayout): StoredEntryLoss | null {
  const before = floorCounts(raw);
  const after = floorCounts(parsed);
  const loss: StoredEntryLoss = { overCap: { items: 0, walls: 0, zones: 0 }, porchDoors: 0, unusableWalls: 0 };
  before.forEach((floor, index) => {
    const kept = after[index] ?? { items: 0, walls: 0, zones: 0 };
    const items = Math.max(0, floor.items - kept.items);
    const walls = Math.max(0, floor.walls - kept.walls);
    if (floor.items >= MAX_ITEMS_PER_FLOOR) loss.overCap.items += items;
    else loss.porchDoors += items;
    if (floor.walls >= MAX_INTERIOR_WALLS_PER_FLOOR) loss.overCap.walls += walls;
    else loss.unusableWalls += walls;
    loss.overCap.zones += Math.max(0, floor.zones - kept.zones);
  });
  const { overCap } = loss;
  const total = overCap.items + overCap.walls + overCap.zones + loss.porchDoors + loss.unusableWalls;
  return total === 0 ? null : loss;
}
