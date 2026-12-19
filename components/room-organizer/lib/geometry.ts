import { canopyBaseAgainst } from './canopy';
import { isWallFitting } from './electrical-types';
import { LOW_PROFILE_MAX_HEIGHT, rotatedHalfExtents, shellWalls } from './footprint';
import { decorAboveHalfWall, partitionHeight } from './half-walls';
import { isCeilingHung, isWallHung, mountBand, type MountBand } from './mount-band';
import { topInFront } from './npc-seats';
import { INTERIOR_WALL_THICKNESS, interiorWallOpeningSpan, isOpening, isWallMounted } from './opening-snap';
import { isStackable, isStackSurface, restElevation, restingParent } from './stacking';
import { interiorWallHeight } from './storeys';
import { FLOOR_HEIGHT_METERS, type FootprintCutout, type FurnitureItem, type InteriorWall, type Vec2 } from './types';
import { buildWalkColliders, type WalkCollider } from './walk-collision';

export function boundingRadius(item: Pick<FurnitureItem, 'width' | 'depth'>): number {
  return Math.hypot(item.width / 2, item.depth / 2);
}

/**
 * Oriented-bounding-box overlap via the separating-axis theorem (SAT) in the
 * XZ plane. The cheap bounding-circle test runs first as a broad phase; SAT
 * then eliminates the false positives circles produce on long, thin items
 * (sofas, fences, counters) sitting diagonally near each other.
 */
export function itemsOverlap(a: FurnitureItem, b: FurnitureItem): boolean {
  if (!a.position || !b.position) return false;
  const distance = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
  if (distance >= boundingRadius(a) + boundingRadius(b)) return false;
  return obbOverlap(toObb(a), toObb(b));
}

interface Obb {
  cx: number;
  cz: number;
  hw: number;
  hd: number;
  /** Unit axis of the width dimension. */
  ax: number;
  az: number;
  /** Unit axis of the depth dimension. */
  bx: number;
  bz: number;
}

function toObb(item: FurnitureItem): Obb {
  const rotation = item.rotation ?? 0;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return {
    cx: item.position?.x ?? 0,
    cz: item.position?.z ?? 0,
    hw: item.width / 2,
    hd: item.depth / 2,
    // Three's rotY maps the local +X axis to (cosθ, −sinθ) in world XZ, so the
    // width axis is (cos, −sin) and the depth axis is (sin, cos).
    ax: cos,
    az: -sin,
    bx: sin,
    bz: cos,
  };
}

/**
 * Boxes that touch to within this (m) don't overlap: sections laid end to end
 * along a turned line (#915) meet with float error either way.
 */
const TOUCH_TOLERANCE = 1e-9;

function obbOverlap(a: Obb, b: Obb): boolean {
  // SAT: two convex boxes are disjoint iff a separating axis exists among the
  // four face normals. Project each box's half-extents and the centre delta
  // onto every axis and compare.
  const axes: ReadonlyArray<readonly [number, number]> = [
    [a.ax, a.az],
    [a.bx, a.bz],
    [b.ax, b.az],
    [b.bx, b.bz],
  ];
  const dx = b.cx - a.cx;
  const dz = b.cz - a.cz;
  for (const [x, z] of axes) {
    const projectedDistance = Math.abs(dx * x + dz * z);
    const extentA = a.hw * Math.abs(a.ax * x + a.az * z) + a.hd * Math.abs(a.bx * x + a.bz * z);
    const extentB = b.hw * Math.abs(b.ax * x + b.az * z) + b.hd * Math.abs(b.bx * x + b.bz * z);
    if (projectedDistance >= extentA + extentB - TOUCH_TOLERANCE) return false;
  }
  return true;
}

export function itemInBounds(item: FurnitureItem, roomWidth: number, roomDepth: number): boolean {
  if (!item.position) return false;
  // Rotation-aware AABB of the item's oriented footprint.
  const { halfW, halfD } = rotatedHalfExtents(item);
  return (
    item.position.x - halfW >= -roomWidth / 2 &&
    item.position.x + halfW <= roomWidth / 2 &&
    item.position.z - halfD >= -roomDepth / 2 &&
    item.position.z + halfD <= roomDepth / 2
  );
}

/** True when the item's rotation-aware AABB is entirely beyond the room rect. */
function itemFullyOutside(item: FurnitureItem, roomWidth: number, roomDepth: number): boolean {
  if (!item.position) return false;
  const { halfW, halfD } = rotatedHalfExtents(item);
  return (
    item.position.x + halfW <= -roomWidth / 2 ||
    item.position.x - halfW >= roomWidth / 2 ||
    item.position.z + halfD <= -roomDepth / 2 ||
    item.position.z - halfD >= roomDepth / 2
  );
}

export function isLowProfile(item: Pick<FurnitureItem, 'height'>): boolean {
  return item.height <= LOW_PROFILE_MAX_HEIGHT;
}

// Intended-stacking families (#120): small tabletop items sit ON these
// surfaces (the Office template puts the computer and lamp on the desk) and
// seats tuck UNDER tables (the Kitchen template's dining chairs). Items have
// no elevation field, so the layer model is by type. The 2D plan's draw order
// (lib/plan-order, #286) reads the same families.
const SURFACE_TYPES = new Set([
  'desk',
  'dining-table',
  'table',
  'side-table',
  'picnic-table',
  'coffee-table',
  'counter',
  'nightstand',
  'dresser',
  // Catalogue II (#1031)
  'round-dining-table',
  'bistro-table',
  'console-table',
  'farmhouse-table',
  'glass-coffee-table',
  'bar-table',
  // Catalogue II (#1032)
  'vanity-table',
  'chest-of-drawers',
  'sideboard',
  'shoe-cabinet',
  // Catalogue II (#1033): worktops a lamp, plant or books may stand on.
  'kitchen-island',
  'corner-counter',
]);
const TABLETOP_TYPES = new Set(['computer', 'lamp', 'plant', 'books', 'candles', 'flowerpot', 'wifi']);
/** Surfaces with open legroom a seat can slide under (#606); a dresser or counter has none. */
const TUCK_UNDER_TYPES = new Set([
  'desk', 'dining-table', 'table', 'picnic-table',
  // Catalogue II (#1031): their tops' undersides sit above 0.9 h, like the table's.
  'round-dining-table', 'bistro-table', 'farmhouse-table', 'bar-table',
  // Catalogue II (#1032): knee space under the vanity top.
  'vanity-table',
]);
/**
 * Seats that tuck under a table, with the height of their sitting surface
 * as a share of the item height (the seating builders' proportions). Only
 * the seat has to clear the table's underside; a backrest stays outside.
 */
const TUCK_SEAT_SURFACE: Readonly<Record<string, number>> = {
  chair: 0.55,
  'dining-chair': 0.55,
  armchair: 0.575,
  bench: 1,
  'garden-bench': 0.53,
  // Catalogue II (#1031)
  'office-chair': 0.48,
  'dining-bench': 1,
  // The high chair's seat; its tray, at 0.79 h, goes over the table top.
  'high-chair': 0.57,
};
/**
 * Catalogue II (#1031): seats that tuck under some tables only, with their
 * sitting surface as above. A bar stool goes under the bar table and
 * nothing else, so every older seat and table pair is left as it was.
 */
const TUCK_ONLY_UNDER: Readonly<Record<string, { surface: number; tables: ReadonlySet<string> }>> = {
  'bar-stool': { surface: 1, tables: new Set(['bar-table']) },
};
/** A table's top is this share of its height (three/builders/builders-tables.ts); its underside sits below it. */
const TABLE_TOP_FRACTION = 0.1;

/** Small items that sit ON a surface (desk, table, counter) rather than the floor. */
export function isTabletopType(type: string): boolean {
  return TABLETOP_TYPES.has(type);
}

/** Whether `seat` slides under `table`: a table with legroom and a seat lower than its underside (#606). */
function tucksUnder(seat: FurnitureItem, table: FurnitureItem): boolean {
  const only = Object.hasOwn(TUCK_ONLY_UNDER, seat.type) ? TUCK_ONLY_UNDER[seat.type] : undefined;
  if (only) return only.tables.has(table.type) && seat.height * only.surface < table.height * (1 - TABLE_TOP_FRACTION);
  const surface = Object.hasOwn(TUCK_SEAT_SURFACE, seat.type) ? TUCK_SEAT_SURFACE[seat.type] : undefined;
  if (surface === undefined || !TUCK_UNDER_TYPES.has(table.type)) return false;
  return seat.height * surface < table.height * (1 - TABLE_TOP_FRACTION);
}

function isIntendedStack(a: FurnitureItem, b: FurnitureItem): boolean {
  const stacksOn = (surface: FurnitureItem, top: FurnitureItem): boolean =>
    (SURFACE_TYPES.has(surface.type) && TABLETOP_TYPES.has(top.type)) || tucksUnder(top, surface);
  return stacksOn(a, b) || stacksOn(b, a);
}

/**
 * Wall-hung decor shares the floor's footprint but not its height (#376): a
 * painting over a sofa is the intended use. A pair with a hung item collides
 * only where the two mount bands overlap, so hung items still collide with
 * each other and with furniture tall enough to reach them.
 */
function bandsOverlap(a: FurnitureItem, b: FurnitureItem, storeyHeight: number | undefined): boolean {
  const bandA = mountBand(a, storeyHeight);
  const bandB = mountBand(b, storeyHeight);
  return bandA.bottom < bandB.top && bandB.bottom < bandA.top;
}

/**
 * Layer-aware pair test (#120). Wall-plane items (doors, windows, cameras)
 * collide only with EACH OTHER — two doors overlapping on one wall is real,
 * but floor furniture flush under a window or beneath a 2.4 m camera is the
 * intended use. The old symmetric 2D test flagged the shipped Living Room
 * template (rug under sofa) red on load.
 */
function pairCollides(a: FurnitureItem, b: FurnitureItem, storeyHeight: number | undefined): boolean {
  // A socket or a switch (#1112) is a thin plate on a wall: a sofa or a
  // cupboard against the wall stands in front of it, not in it. It collides
  // with another plate where their bands meet, and with a door or a window
  // it would sit in the gap of. The ceiling light point is hung like a
  // pendant and takes the hung rules below.
  const plateA = isWallFitting(a.type);
  const plateB = isWallFitting(b.type);
  if (plateA || plateB) {
    if (plateA && plateB) return bandsOverlap(a, b, storeyHeight) && itemsOverlap(a, b);
    if (plateA && isOpening(b.type)) return openingUnderDecor(a, [b], storeyHeight) !== null;
    if (plateB && isOpening(a.type)) return openingUnderDecor(b, [a], storeyHeight) !== null;
    return false;
  }
  if (isWallMounted(a.type) !== isWallMounted(b.type)) return false;
  // Within the wall layer, a camera mounts at 2.4 m — clear of every door
  // (2.05 m) and window, so camera-over-the-entrance is intended use, not a
  // collision (#146). Camera-vs-camera and opening-vs-opening still collide.
  if (
    (a.type === 'security-camera' && isOpening(b.type)) ||
    (b.type === 'security-camera' && isOpening(a.type))
  ) {
    return false;
  }
  if (isLowProfile(a) || isLowProfile(b)) return false;
  if (isIntendedStack(a, b)) return false;
  if ((isWallHung(a.type) || isWallHung(b.type)) && !bandsOverlap(a, b, storeyHeight)) return false;
  // Catalogue II (#1035): under a parasol's canopy only its base and pole are in the way.
  const shadedA = canopyBaseAgainst(a, b);
  if (shadedA) return itemsOverlap(shadedA, b);
  const shadedB = canopyBaseAgainst(b, a);
  if (shadedB) return itemsOverlap(a, shadedB);
  return itemsOverlap(a, b);
}

/**
 * `pairCollides` with free stacking (#1115): an item resting on a surface
 * never collides with that surface, and against anything else it meets only
 * where their heights meet (its band is its surface's level up, the other's
 * `mountBand`), the hung-decor rule generalised. Doors, windows, wall
 * fittings and rugs stay out of a resting item's way. Where nothing rests,
 * small decor on the floor may stand under or against a surface it could
 * stand on, as the tabletop types always could (a vase put down off a
 * table); other pairs are `pairCollides` as before.
 */
function stackedPairCollides(a: FurnitureItem, b: FurnitureItem, items: readonly FurnitureItem[], storeyHeight: number | undefined): boolean {
  // A placed person sitting on a seat (#1216) is on it, not in it: only that seat.
  if (sitsOn(a, b) || sitsOn(b, a)) return false;
  // ...and at the table or desk in front of it, its knees under the top (a tucked dining chair).
  if (sitsAt(a, b, items) || sitsAt(b, a, items)) return false;
  const onA = restingParent(a, items);
  const onB = restingParent(b, items);
  if (!onA && !onB) return !looseOnSurface(a, b) && !looseOnSurface(b, a) && pairCollides(a, b, storeyHeight);
  if (onA?.id === b.id || onB?.id === a.id) return false;
  if (isWallMounted(a.type) || isWallMounted(b.type) || isWallFitting(a.type) || isWallFitting(b.type)) return false;
  if ((!onA && isLowProfile(a)) || (!onB && isLowProfile(b))) return false;
  const band = (item: FurnitureItem, resting: boolean): MountBand => {
    if (!resting) return mountBand(item, storeyHeight);
    const bottom = restElevation(item, items);
    return { bottom, top: bottom + item.height };
  };
  const bandA = band(a, onA !== null);
  const bandB = band(b, onB !== null);
  return bandA.bottom < bandB.top && bandB.bottom < bandA.top && itemsOverlap(a, b);
}

/** Whether `person` is a placed person sitting on `seat` (#1216, lib/person-seat). */
function sitsOn(person: FurnitureItem, seat: FurnitureItem): boolean {
  return person.type === 'person' && person.sitsOn !== undefined && person.sitsOn === seat.id;
}

/** Whether `person` sits on a seat with `top` (a table or a desk) in front of it (#1216, `topInFront`). */
function sitsAt(person: FurnitureItem, top: FurnitureItem, items: readonly FurnitureItem[]): boolean {
  if (person.type !== 'person' || person.sitsOn === undefined || !person.position || !top.position) return false;
  if (!items.some((item) => item.id === person.sitsOn)) return false;
  return topInFront([top], { x: person.position.x, z: person.position.z, rotation: person.rotation ?? 0 }) === top;
}

/** Small decor on the floor against a surface it could stand on (not a sill: that is in the wall). */
function looseOnSurface(small: FurnitureItem, surface: FurnitureItem): boolean {
  return isStackable(small) && isStackSurface(surface) && surface.type !== 'window';
}

/** How far past the wall face hung decor may stand off and still count as hanging on it. */
const DECOR_ON_OPENING_SLOP = 0.05;
/** Decor turned this little off the opening's wall (radians, either way round) is on that wall. */
const DECOR_ON_OPENING_TURN = 1e-3;

/**
 * The door or window among `items` that wall decor would cover (#778): on
 * the same wall line, overlapping it along the wall and in height. Curtains
 * over a window are hung there on purpose. Not a collision (decor and the
 * wall layer never collide, so a picture can be placed beside a frame); the
 * rule for moves that carry or shift decor without the player placing it.
 */
export function openingUnderDecor(item: FurnitureItem, items: readonly FurnitureItem[], storeyHeight?: number): FurnitureItem | null {
  if (!item.position || !isWallHung(item.type) || isCeilingHung(item.type)) return null;
  const { x, z } = item.position;
  for (const opening of items) {
    if (!opening.position || !isOpening(opening.type) || opening.id === item.id) continue;
    if (item.type === 'curtains' && opening.type === 'window') continue;
    const rotation = opening.rotation ?? 0;
    if (Math.abs(Math.sin(rotation - (item.rotation ?? 0))) > Math.sin(DECOR_ON_OPENING_TURN)) continue;
    const dx = x - opening.position.x;
    const dz = z - opening.position.z;
    const along = Math.abs(dx * Math.cos(rotation) - dz * Math.sin(rotation));
    const across = Math.abs(dx * Math.sin(rotation) + dz * Math.cos(rotation));
    if (along >= (item.width + opening.width) / 2 - 1e-6) continue;
    // Decor hangs with its back on a wall face, either face: its centre is
    // half its depth past the face, which is no further from the opening's
    // centre than half the wall or half the frame.
    const face = Math.max(opening.depth, INTERIOR_WALL_THICKNESS) / 2;
    if (across > face + item.depth / 2 + DECOR_ON_OPENING_SLOP) continue;
    if (bandsOverlap(item, opening, storeyHeight)) return opening;
  }
  return null;
}

/**
 * Wall decor and a door or window that an edit brought together (#778): a
 * wall move carrying them, or a corner cut moving them out. `before` and
 * `after` are one storey's items, index for index, and an unchanged item
 * keeps its identity. A pair that already met stays allowed.
 */
export function decorNewlyOverOpening(
  before: readonly FurnitureItem[],
  after: readonly FurnitureItem[],
  storeyHeight?: number
): { decor: FurnitureItem; opening: FurnitureItem } | null {
  const covers = (decor: FurnitureItem, opening: FurnitureItem): boolean => openingUnderDecor(decor, [opening], storeyHeight) !== null;
  for (let i = 0; i < after.length; i++) {
    if (after[i] === before[i]) continue;
    for (let j = 0; j < after.length; j++) {
      const [decor, opening] = isOpening(after[i]!.type) ? [j, i] : [i, j];
      if (j === i || !covers(after[decor]!, after[opening]!) || covers(before[decor]!, before[opening]!)) continue;
      return { decor: after[decor]!, opening: after[opening]! };
    }
  }
  return null;
}

/**
 * A world-space (x/z, metres) rectangle inside the room that furniture can't
 * occupy: the recessed entrance's porch (#285), the corner cut out of the
 * building (#727), or a stairwell hole cut by the stairs on the floor below
 * (#372).
 */
export interface KeepOutRect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Rotation (radians, Y axis) about the rect's centre; absent means axis-aligned. */
  rotation?: number;
  /**
   * A hole in the floor rather than outside space: only what stands on the
   * floor falls in. Low-profile items, wall-hung decor and stairs stacked on
   * the flight below are exempt, and outdoor items can't stand in it.
   */
  hole?: boolean;
  /** Set on the corner cut out of the building (#727): beyond the walls, not a porch within them. */
  cutout?: FootprintCutout;
  /** A pergola's or a carport's post (#1117): out on the lot, where outdoor items keep clear of it (rugs run past). */
  post?: boolean;
}

/** True when the item's footprint overlaps the rect (touching edges don't count). */
export function itemEntersRect(item: FurnitureItem, rect: KeepOutRect): boolean {
  if (!item.position) return false;
  if (rect.rotation) {
    const cos = Math.cos(rect.rotation);
    const sin = Math.sin(rect.rotation);
    return obbOverlap(toObb(item), {
      cx: (rect.x0 + rect.x1) / 2,
      cz: (rect.z0 + rect.z1) / 2,
      hw: (rect.x1 - rect.x0) / 2,
      hd: (rect.z1 - rect.z0) / 2,
      ax: cos,
      az: -sin,
      bx: sin,
      bz: cos,
    });
  }
  const { halfW, halfD } = rotatedHalfExtents(item);
  return (
    item.position.x - halfW < rect.x1 &&
    item.position.x + halfW > rect.x0 &&
    item.position.z - halfD < rect.z1 &&
    item.position.z + halfD > rect.z0
  );
}

/** True when the item's rotation-aware AABB lies wholly inside an axis-aligned rect. */
function itemInsideRect(item: FurnitureItem, rect: KeepOutRect): boolean {
  if (!item.position || rect.rotation) return false;
  const { halfW, halfD } = rotatedHalfExtents(item);
  return (
    item.position.x - halfW >= rect.x0 &&
    item.position.x + halfW <= rect.x1 &&
    item.position.z - halfD >= rect.z0 &&
    item.position.z + halfD <= rect.z1
  );
}

/** Whether the rect bars this item at all: a hole lets low-profile and hung items and stairs over it. */
function keepOutApplies(item: FurnitureItem, rect: KeepOutRect): boolean {
  if (rect.post) return !isLowProfile(item);
  return !(rect.hole && (isLowProfile(item) || isWallHung(item.type) || item.type === 'stairs'));
}

function keepsOut(item: FurnitureItem, rect: KeepOutRect): boolean {
  return keepOutApplies(item, rect) && itemEntersRect(item, rect);
}

/** Whether a floor item stands inside one of the storey's partitions (#368). */
function straddlesInteriorWall(
  item: FurnitureItem,
  allItems: readonly FurnitureItem[],
  interiorWalls: readonly InteriorWall[],
  roomWidth: number,
  roomDepth: number,
  cutout: FootprintCutout | undefined
): boolean {
  // The walker's wall boxes, door gaps included. Wall-plane items never
  // become item colliders, so passing only them returns just the walls.
  const walls: readonly WalkCollider[] = buildWalkColliders(
    allItems.filter((other) => isWallMounted(other.type)),
    interiorWalls,
    { roomWidth, roomDepth, cutout }
  );
  const box = toObb(item);
  return walls.some((wall) => obbOverlap(box, wall));
}

/** What else on the storey an item may not overlap, besides other items. */
export interface CollisionContext {
  /** Porch and stairwell rects (`floorKeepOut`). */
  keepOut?: readonly KeepOutRect[] | undefined;
  /** The storey's partitions. */
  interiorWalls?: readonly InteriorWall[] | undefined;
  /** The storey's floor-to-ceiling height (`storeyHeight(floor)`); a pendant hangs from it (#470). */
  storeyHeight?: number | undefined;
}

/**
 * The partitions an item may not stand in: all of them for a floor item; none
 * for wall decor, which hangs on them by design; for a pendant, only those
 * reaching up to it, each by its own height, so one over a half wall (a
 * breakfast bar, #1178) hangs clear of it (#470).
 */
function partitionsInTheWay(item: FurnitureItem, walls: readonly InteriorWall[], storeyHeight: number | undefined): readonly InteriorWall[] {
  if (!isWallHung(item.type)) return walls;
  if (!isCeilingHung(item.type)) return [];
  const full = interiorWallHeight(storeyHeight === undefined ? undefined : { height: storeyHeight });
  const bottom = mountBand(item, storeyHeight).bottom;
  return walls.filter((wall) => partitionHeight(wall, full) > bottom);
}

/**
 * Why an item shows red (#627). `building` is an outdoor item standing in the
 * room, `bounds` an indoor one leaving it.
 */
export type CollisionReason =
  | { kind: 'bounds' | 'building' | 'porch' | 'stairwell' | 'partition' | 'post' | 'halfWall' }
  | { kind: 'item'; id: string };

/** The first rule the item breaks, or null when it stands clear. The one home of those rules. */
export function collisionReason(
  item: FurnitureItem,
  allItems: readonly FurnitureItem[],
  roomWidth: number,
  roomDepth: number,
  context: CollisionContext = {}
): CollisionReason | null {
  if (!item.position) return null;
  const keepOut = context.keepOut ?? [];
  const interiorWalls = context.interiorWalls ?? [];
  const overlapped = (): CollisionReason | null => {
    const other = allItems.find((candidate) => candidate.id !== item.id && stackedPairCollides(item, candidate, allItems, context.storeyHeight));
    return other ? { kind: 'item', id: other.id } : null;
  };
  // Wall-plane items (doors, windows, cameras) live in — or on the exterior
  // side of — the wall by design, so the room-bounds test never applies:
  // they'd always poke through the wall and read as out-of-bounds.
  if (isWallMounted(item.type)) return overlapped();
  // Outdoor items belong outside the building footprint — flag them when any
  // part of their footprint pokes into the room. The porch is outside space
  // too, so one standing wholly on it is fine (#406). They still collide with
  // other items (e.g. two trees on the same spot).
  if (item.category === 'outdoor') {
    if (keepOut.some((rect) => rect.post && keepsOut(item, rect))) return { kind: 'post' };
    const onPorch = keepOut.some((rect) => !rect.hole && !rect.post && itemInsideRect(item, rect));
    if (!onPorch && !itemFullyOutside(item, roomWidth, roomDepth)) return { kind: 'building' };
    return overlapped();
  }
  if (!itemInBounds(item, roomWidth, roomDepth)) return { kind: 'bounds' };
  // The porch is outside too, just inside the footprint (#285); a stairwell
  // is a hole in the floor (#372).
  const barred = keepOut.find((rect) => keepsOut(item, rect));
  if (barred) return { kind: barred.hole ? 'stairwell' : barred.cutout ? 'bounds' : barred.post ? 'post' : 'porch' };
  // Rugs run under a partition's baseboard and decor hangs on it; anything
  // else standing inside one is impassable in the walkthrough too (#368).
  const inTheWay = interiorWalls.length > 0 && !isLowProfile(item) ? partitionsInTheWay(item, interiorWalls, context.storeyHeight) : [];
  if (inTheWay.length > 0 && straddlesInteriorWall(item, allItems, inTheWay, roomWidth, roomDepth, keepOut.find((rect) => rect.cutout)?.cutout)) {
    return { kind: 'partition' };
  }
  // Decor hung on a half wall ends below its top (#1178).
  if (
    interiorWalls.length > 0 &&
    decorAboveHalfWall(item, interiorWalls, context.storeyHeight ?? FLOOR_HEIGHT_METERS, roomWidth, roomDepth, keepOut.find((rect) => rect.cutout)?.cutout)
  ) {
    return { kind: 'halfWall' };
  }
  return overlapped();
}

export function hasCollisions(
  item: FurnitureItem,
  allItems: readonly FurnitureItem[],
  roomWidth: number,
  roomDepth: number,
  context: CollisionContext = {}
): boolean {
  return collisionReason(item, allItems, roomWidth, roomDepth, context) !== null;
}

export type AutoOrganizeStrategy = 'shelf' | 'by-category' | 'by-size';

export interface AutoOrganizeOptions {
  /** Gap kept between items and from the walls (m). */
  margin?: number;
  /** The storey's porch, stairwells and partitions, which the packing flows around (#577). */
  context?: CollisionContext;
  /** The rectangle to pack into (#629); the whole room when absent. */
  bounds?: { x0: number; x1: number; z0: number; z1: number };
  /** Items that stay where they are, such as another zone's, and are packed around like locked ones (#629). */
  obstacles?: readonly FurnitureItem[];
}

/** How far Arrange slides along a row past a partition or a rotated keep-out (m). */
const ARRANGE_PROBE_STEP = 0.05;

export function autoOrganize(
  items: readonly FurnitureItem[],
  roomWidth: number,
  roomDepth: number,
  strategy: AutoOrganizeStrategy = 'shelf',
  options: AutoOrganizeOptions = {}
): FurnitureItem[] {
  if (items.length === 0) return [];
  const { margin = 0.3 } = options;

  const ordered = orderItemsForStrategy(items, strategy);
  // Locked items keep their spot and rotation like every other geometry
  // path (#389), and the packing flows around them.
  // Stairs stay too: moving a flight would leave its stairwell hole above
  // behind. Hung decor stays on its wall (it is drawn over the furniture,
  // so it is no obstacle either).
  const anchored = (item: FurnitureItem) => item.locked || item.type === 'stairs';
  const lockedRects: KeepOutRect[] = [...items.filter(anchored), ...(options.obstacles ?? [])]
    .filter((item) => item.position)
    .map((item) => {
      const { halfW, halfD } = rotatedHalfExtents(item);
      const { x, z } = item.position ?? { x: 0, z: 0 };
      return { x0: x - halfW, x1: x + halfW, z0: z - halfD, z1: z + halfD };
    });
  // The storey's porch, stairwell holes and partitions are obstacles too,
  // each for the items `hasCollisions` keeps out of it (#577).
  const context = options.context ?? {};
  const keepOut = context.keepOut ?? [];
  const interiorWalls = context.interiorWalls ?? [];
  const walls: readonly WalkCollider[] =
    interiorWalls.length > 0
      ? buildWalkColliders(
          items.filter((other) => isWallMounted(other.type)),
          interiorWalls,
          { roomWidth, roomDepth, cutout: keepOut.find((rect) => rect.cutout)?.cutout }
        )
      : [];
  const { x0: left, x1: right, z0: top, z1: bottom } = options.bounds ?? {
    x0: -roomWidth / 2,
    x1: roomWidth / 2,
    z0: -roomDepth / 2,
    z1: roomDepth / 2,
  };
  const organized: FurnitureItem[] = [];
  let cursorX = left + margin;
  let cursorZ = top + margin;
  let rowMaxDepth = 0;

  for (const item of ordered) {
    if (anchored(item) || isWallHung(item.type) || isCeilingHung(item.type)) {
      organized.push(item);
      continue;
    }

    // Axis-aligned obstacles are skipped in one jump; a rotated keep-out or
    // a partition is probed (the item grown by the margin) and stepped past.
    const rects = keepOut.filter((rect) => keepOutApplies(item, rect));
    const obstacles = [...lockedRects, ...rects.filter((rect) => !rect.rotation)];
    const angled = rects.filter((rect) => rect.rotation);
    const blockedByPartition = interiorWalls.length > 0 && !isLowProfile(item) && partitionsInTheWay(item, interiorWalls, context.storeyHeight).length > 0;
    const probeHits = (centre: Vec2): boolean => {
      if (angled.length === 0 && !blockedByPartition) return false;
      const probe = { ...item, position: centre, rotation: 0, width: item.width + 2 * margin, depth: item.depth + 2 * margin };
      if (angled.some((rect) => itemEntersRect(probe, rect))) return true;
      if (!blockedByPartition) return false;
      const box = toObb(probe);
      return walls.some((wall) => obbOverlap(box, wall));
    };

    let placed: Vec2 | null = null;
    for (;;) {
      if (cursorX + item.width + margin > right) {
        cursorX = left + margin;
        // A row a locked item filled is empty; with no margin it must still
        // advance, or the skip loop below never ends.
        const rowStep = rowMaxDepth + margin;
        cursorZ += rowStep > 0 ? rowStep : item.depth;
        rowMaxDepth = 0;
      }

      // An item the grid can't hold — wider than the room even on a fresh
      // row, or the rows have consumed the remaining depth — keeps its
      // original spot and rotation: packing what fits beats stacking every
      // leftover in an overlapping pile at the origin (#128).
      const fitsWidth = cursorX + item.width + margin <= right;
      const fitsDepth = cursorZ + item.depth + margin <= bottom;
      if (!fitsWidth || !fitsDepth) break;

      // Skip past a locked item, porch or stairwell in the way (its edge
      // plus the margin is always right of the cursor, so this terminates).
      const blocker = obstacles.find(
        (rect) =>
          cursorX < rect.x1 + margin &&
          cursorX + item.width + margin > rect.x0 &&
          cursorZ < rect.z1 + margin &&
          cursorZ + item.depth + margin > rect.z0
      );
      if (blocker) {
        cursorX = blocker.x1 + margin;
        continue;
      }

      const centre = { x: cursorX + item.width / 2, z: cursorZ + item.depth / 2 };
      if (probeHits(centre)) {
        cursorX += ARRANGE_PROBE_STEP;
        continue;
      }

      placed = centre;
      cursorX += item.width + margin;
      rowMaxDepth = Math.max(rowMaxDepth, item.depth);
      break;
    }

    organized.push(placed ? { ...item, position: placed, rotation: 0 } : item);
  }

  return organized;
}

function orderItemsForStrategy(items: readonly FurnitureItem[], strategy: AutoOrganizeStrategy): readonly FurnitureItem[] {
  if (strategy === 'shelf') return items;

  if (strategy === 'by-size') {
    return [...items].sort((a, b) => b.width * b.depth - a.width * a.depth);
  }

  // by-category: cluster items with the same category together.
  return [...items].sort((a, b) => (a.category ?? 'zzz').localeCompare(b.category ?? 'zzz'));
}

export function snapToGrid(value: number, gridSize: number): number {
  return Math.round(value / gridSize) * gridSize;
}

export interface SnapToWallOptions {
  position: Vec2;
  item: Pick<FurnitureItem, 'width' | 'depth' | 'rotation' | 'category'>;
  roomWidth: number;
  roomDepth: number;
  /** The corner cut out of the building (#727): its two walls snap, the stretches it took don't. */
  cutout?: FootprintCutout | undefined;
  /** The storey's partitions (#914): an indoor item snaps to the face of an axis-aligned one too. */
  interiorWalls?: readonly InteriorWall[] | undefined;
  /** The storey's items: an item whose centre is in a doorway of a partition doesn't snap to it. */
  items?: readonly FurnitureItem[] | undefined;
  /** Maximum distance (m) from the wall at which snapping is applied. */
  threshold?: number;
}

/** Below this (m), a partition's ends differ too little on an axis for it to count as running along the other one. */
const AXIS_EPSILON = 1e-6;

/**
 * Where an item's centre sits flush against a partition face (#914): `axis`
 * is the coordinate the face fixes, `value` that coordinate, `id` names the
 * face (the partition and its side). Only axis-aligned partitions, and only
 * ones beside the item (its extent overlaps their run, the shell's rule);
 * the face on the side the centre is on. Angled partitions have none, and
 * neither has one with a door or window in it across from the item's centre:
 * an item in a doorway isn't pulled against the wall beside it.
 */
export interface PartitionFace {
  id: string;
  axis: 'x' | 'z';
  value: number;
}

export function partitionFaces(
  position: Vec2,
  halfW: number,
  halfD: number,
  interiorWalls: readonly InteriorWall[],
  items: readonly FurnitureItem[] = []
): PartitionFace[] {
  const faces: PartitionFace[] = [];
  const reach = INTERIOR_WALL_THICKNESS / 2;
  const openings = items.filter((item) => item.position && isOpening(item.type));
  for (const wall of interiorWalls) {
    if (openings.length > 0 && inDoorway(position, wall, openings)) continue;
    if (Math.abs(wall.x2 - wall.x1) < AXIS_EPSILON) {
      // Runs north-south: the face fixes x.
      const z1 = Math.min(wall.z1, wall.z2);
      const z2 = Math.max(wall.z1, wall.z2);
      if (z2 - z1 < AXIS_EPSILON || position.z - halfD >= z2 || position.z + halfD <= z1) continue;
      const side = position.x >= wall.x1 ? 1 : -1;
      faces.push({ id: `${wall.id}:${side > 0 ? 'east' : 'west'}`, axis: 'x', value: wall.x1 + side * (reach + halfW) });
    } else if (Math.abs(wall.z2 - wall.z1) < AXIS_EPSILON) {
      // Runs east-west: the face fixes z.
      const x1 = Math.min(wall.x1, wall.x2);
      const x2 = Math.max(wall.x1, wall.x2);
      if (position.x - halfW >= x2 || position.x + halfW <= x1) continue;
      const side = position.z >= wall.z1 ? 1 : -1;
      faces.push({ id: `${wall.id}:${side > 0 ? 'south' : 'north'}`, axis: 'z', value: wall.z1 + side * (reach + halfD) });
    }
  }
  return faces;
}

/** Whether `position` lies across from an opening in the partition, within its span along it. */
function inDoorway(position: Vec2, wall: InteriorWall, openings: readonly FurnitureItem[]): boolean {
  const length = Math.hypot(wall.x2 - wall.x1, wall.z2 - wall.z1);
  if (length < AXIS_EPSILON) return false;
  const ux = (wall.x2 - wall.x1) / length;
  const uz = (wall.z2 - wall.z1) / length;
  const midX = (wall.x1 + wall.x2) / 2;
  const midZ = (wall.z1 + wall.z2) / 2;
  const along = (point: Vec2): number => (point.x - midX) * ux + (point.z - midZ) * uz;
  const across = (point: Vec2): number => Math.abs((point.x - midX) * uz - (point.z - midZ) * ux);
  return openings.some((opening) => {
    const at = opening.position!;
    // In this partition: on its line, as the walker's door gaps take it.
    if (across(at) > INTERIOR_WALL_THICKNESS) return false;
    const span = interiorWallOpeningSpan(wall, { width: opening.width, position: at });
    return span !== null && Math.abs(along(position) - span.centre) < span.width / 2;
  });
}

/**
 * Snap a position flush against the nearest wall face when within
 * `threshold` of it, on either side. Indoor items snap to the inner face,
 * outdoor items to the outer one (they live outside the footprint), and only
 * alongside the wall: an item far from the building is left alone (#380).
 * An indoor item also snaps to the nearer face of a partition beside it
 * (#914), when that is closer than the shell's. Uses the item's rotated
 * axis-aligned half-extents.
 */
export function snapToWall({
  position,
  item,
  roomWidth,
  roomDepth,
  cutout,
  interiorWalls,
  items,
  threshold = 0.35,
}: SnapToWallOptions): Vec2 {
  const { halfW, halfD } = rotatedHalfExtents(item);
  // Inner face: the centre sits half an extent inside the wall; outer: outside.
  const sign = item.category === 'outdoor' ? 1 : -1;

  let { x, z } = position;
  let gapX = threshold;
  let gapZ = threshold;
  const walls = shellWalls({ width: roomWidth, height: roomDepth, cutout });
  // Beside the wall: the item's extent overlaps the wall's run.
  for (const wall of walls) {
    if (wall.side !== 'west' && wall.side !== 'east') continue;
    if (position.z - halfD >= wall.z2 || position.z + halfD <= wall.z1) continue;
    const face = wall.x1 + (wall.side === 'east' ? 1 : -1) * sign * halfW;
    if (Math.abs(position.x - face) < threshold) {
      x = face;
      gapX = Math.abs(position.x - face);
      break;
    }
  }
  for (const wall of walls) {
    if (wall.side !== 'north' && wall.side !== 'south') continue;
    if (position.x - halfW >= wall.x2 || position.x + halfW <= wall.x1) continue;
    const face = wall.z1 + (wall.side === 'south' ? 1 : -1) * sign * halfD;
    if (Math.abs(position.z - face) < threshold) {
      z = face;
      gapZ = Math.abs(position.z - face);
      break;
    }
  }
  // Partitions stand inside: an outdoor item never meets one.
  if (sign < 0 && interiorWalls && interiorWalls.length > 0) {
    for (const face of partitionFaces(position, halfW, halfD, interiorWalls, items)) {
      const gap = Math.abs((face.axis === 'x' ? position.x : position.z) - face.value);
      if (face.axis === 'x' && gap < gapX) {
        x = face.value;
        gapX = gap;
      } else if (face.axis === 'z' && gap < gapZ) {
        z = face.value;
        gapZ = gap;
      }
    }
  }

  return { x, z };
}

export function totalCost(items: readonly FurnitureItem[]): number {
  return items.reduce((sum, item) => sum + (item.price ?? 0), 0);
}

/**
 * Interior floor area covered by furniture: what stands on the floor. Left
 * out are outdoor items, which must sit outside the room (#164); doors,
 * windows and cameras, which live in the wall plane, and hung decor, which
 * hangs above the floor (#462); and a tabletop item standing on a surface,
 * whose floor the surface already counts. A plant or lamp on the bare floor
 * still covers it.
 */
export function footprintArea(items: readonly FurnitureItem[]): number {
  const surfaces = items.filter((item) => SURFACE_TYPES.has(item.type));
  let area = 0;
  for (const item of items) {
    if (item.category === 'outdoor' || isWallMounted(item.type) || isWallHung(item.type)) continue;
    if (isTabletopType(item.type) && surfaces.some((surface) => itemsOverlap(item, surface))) continue;
    // Standing on a surface (#1115): the surface already counts its floor.
    if (restingParent(item, items)) continue;
    // A placed person on a seat (#1216): the seat counts the floor.
    if (item.type === 'person' && item.sitsOn !== undefined && items.some((seat) => seat.id === item.sitsOn)) continue;
    area += item.width * item.depth;
  }
  return area;
}

export function itemCountByCategory(items: readonly FurnitureItem[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = item.category ?? 'uncategorized';
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

export interface SnapToNeighborOptions {
  position: Vec2;
  movingItem: Pick<FurnitureItem, 'id' | 'width' | 'depth' | 'rotation'>;
  otherItems: readonly FurnitureItem[];
  /** Items moving with this one (a group drag): their positions are stale, never targets (#380). */
  excludeIds?: ReadonlySet<string>;
  threshold?: number;
}

/**
 * Snap a candidate position so that the moving item's edges or centers align
 * with the nearest neighbor's edges or centers (within `threshold`). Returns
 * the adjusted position. Works in rotated-bounding-box space.
 */
export function snapToNeighbors({
  position,
  movingItem,
  otherItems,
  excludeIds,
  threshold = 0.2,
}: SnapToNeighborOptions): Vec2 {
  const { halfW, halfD } = rotatedHalfExtents(movingItem);

  let bestX = position.x;
  let bestZ = position.z;
  let bestXDelta = threshold;
  let bestZDelta = threshold;

  for (const other of otherItems) {
    if (other.id === movingItem.id || excludeIds?.has(other.id) || !other.position) continue;
    const { halfW: otherHalfW, halfD: otherHalfD } = rotatedHalfExtents(other);

    const candidatesX = [
      other.position.x,
      other.position.x - otherHalfW + halfW,
      other.position.x + otherHalfW - halfW,
      other.position.x - otherHalfW - halfW,
      other.position.x + otherHalfW + halfW,
    ];
    const candidatesZ = [
      other.position.z,
      other.position.z - otherHalfD + halfD,
      other.position.z + otherHalfD - halfD,
      other.position.z - otherHalfD - halfD,
      other.position.z + otherHalfD + halfD,
    ];

    for (const cx of candidatesX) {
      const delta = Math.abs(cx - position.x);
      if (delta < bestXDelta) {
        bestXDelta = delta;
        bestX = cx;
      }
    }
    for (const cz of candidatesZ) {
      const delta = Math.abs(cz - position.z);
      if (delta < bestZDelta) {
        bestZDelta = delta;
        bestZ = cz;
      }
    }
  }

  return { x: bestX, z: bestZ };
}
