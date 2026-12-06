import { cutoutKeepOut, floorKeepOut } from './floor-keep-out';
import {
  clampToFootprint,
  cutoutFits,
  cutoutRect,
  entersCutout,
  footprintOutline,
  isFootprintCutout,
  MIN_WING_SIZE,
  rotatedHalfExtents,
  sameCutout,
  trimRectToCutout,
  type FootprintRect,
} from './footprint';
import { formatMetres } from './format';
import { collisionReason, decorNewlyOverOpening, openingUnderDecor, type CollisionContext } from './geometry';
import { ENGLISH, t } from './i18n';
import { itemLabel } from './i18n/names';
import { isCeilingHung, isWallHung } from './mount-band';
import { INTERIOR_WALL_THICKNESS, isOpening, isWallMounted, settleWallMountedItem } from './opening-snap';
import { regionsOutside } from './room-detect';
import { storeyHeight } from './storeys';
import { ENTRANCE_DOOR_ID, ENTRANCE_WALL_ID, clipWallToPorch, entranceNewlyNearCut, entrancePlanOutline, entranceProblem } from './street';
import { MIN_WALL_LENGTH } from './wall-snap';
import { clampZoneRect, isRoomZone, MIN_ZONE_SIZE, plainZone, regionShape, sameZone, zoneRings, zoneShapeFits } from './zones';
import type { FloorLayout, FootprintCutout, FurnitureItem, InteriorWall, RoofSpec, RoomLayout, RoomZone, Vec2 } from './types';

/**
 * What cutting a corner out of the building (#727) does to the house: why it
 * may be refused, and how every storey is brought inside the new outline. Pure,
 * so the reducer, the panel and the tests share one set of rules.
 */

/**
 * Whether the roof keeps dormers an L can't build (#785): a gable or hipped
 * roof over an L is two crossing wings, and a dormer stands only on a
 * rectangle's slope. A flat roof's stored dormers aren't built either way.
 */
export function roofDormersBlockCutout(roof: Pick<RoofSpec, 'style' | 'dormers'> | undefined): boolean {
  return (roof?.style === 'gable' || roof?.style === 'hipped') && (roof.dormers?.length ?? 0) > 0;
}

/** The English refusals, for tests and callers comparing text; shown text comes from the functions below (#1040). */
export const DORMERS_ON_L_REFUSAL: string = ENGLISH.refusals.dormersOnL;
export const DORMERS_NEED_RECTANGLE_NOTE: string = ENGLISH.refusals.dormersNeedRectangle;
export const ENTRANCE_CLASH_REFUSAL: string = ENGLISH.refusals.cutoutThroughEntrance;

/** Why the corner can't be cut under a roof with dormers, in the language shown. */
export function dormersOnLRefusal(): string {
  return t('refusals.dormersOnL');
}

/** Why an L takes no dormers, in the language shown. */
export function dormersNeedRectangleNote(): string {
  return t('refusals.dormersNeedRectangle');
}

const SPOT_STEP = 0.5;
/**
 * How many spots one storey's fit tries. Each costs a collision pass over the
 * storey, and a crafted file can pile every item into the corner: once they
 * run out the rest count as stuck, which a load leaves where they stand and a
 * cut refuses.
 */
const SPOT_TRIES = 6000;

/** One storey's search: per item size, the cells already tried, and the tries spent. */
interface SpotSearch {
  tried: Map<string, Set<number>>;
  tries: number;
}

type Building = Pick<RoomLayout, 'width' | 'height'> & { cutout: FootprintCutout | undefined };

/**
 * 'clash' when the porch is built on `before` and the shape of `after` stops
 * it, 'near' when `after` newly runs its back wall into the notch's wall,
 * built or not, otherwise null.
 */
function clashesWithEntrance(before: RoomLayout, after: RoomLayout): 'clash' | 'near' | null {
  if (!before.entrance || !after.entrance) return null;
  const context = (layout: RoomLayout) => ({
    width: layout.width,
    depth: layout.height,
    cutout: layout.cutout,
    floors: layout.floors,
    ...(layout.terrain ? { terrain: layout.terrain } : {}),
  });
  if (entranceProblem(before.entrance, context(before)) === null && entranceProblem(after.entrance, context(after)) === 'cutout-clash') return 'clash';
  // Nor may the shape newly run its back wall into the notch's wall (#1144).
  return entranceNewlyNearCut({ entrance: after.entrance, ctx: context(after) }, { entrance: before.entrance, ctx: context(before) }) ? 'near' : null;
}

/**
 * A clear spot on the storey near the item, or null. The exit from the corner
 * comes first, then the grid in widening squares around that exit, so a spot
 * near it costs no walk over the floor. A cell is tried once per item size: it
 * is taken or in the way for the next one too, so a pile spreads outwards.
 */
function clearSpot(item: FurnitureItem, items: readonly FurnitureItem[], building: Building, context: CollisionContext, search: SpotSearch): Vec2 | null {
  const { width, height, cutout } = building;
  // Wall decor stays on the wall it steps out along, and off its doors and
  // windows (#778): a spot that would float it in the room or hang it over
  // one is not clear.
  const hung = isWallHung(item.type) && !isCeilingHung(item.type);
  const clear = (position: Vec2): boolean => {
    search.tries += 1;
    const moved = { ...item, position };
    return collisionReason(moved, items, width, height, context) === null && (!hung || openingUnderDecor(moved, items, context.storeyHeight) === null);
  };
  if (search.tries >= SPOT_TRIES) return null;
  const from = item.position!;
  const exit = clampToFootprint(item, from, width, height, cutout);
  if (clear(exit)) return exit;
  const facing = { x: Math.sin(item.rotation ?? 0), z: Math.cos(item.rotation ?? 0) };
  const onExitWall = (spot: Vec2): boolean => !hung || Math.abs((spot.x - exit.x) * facing.x + (spot.z - exit.z) * facing.z) < 1e-6;
  const { halfW, halfD } = rotatedHalfExtents(item);
  const columns = Math.floor((width - 2 * halfW) / SPOT_STEP + 1e-9);
  const rows = Math.floor((height - 2 * halfD) / SPOT_STEP + 1e-9);
  if (columns < 0 || rows < 0) return null;
  const within = (value: number, top: number): number => Math.max(0, Math.min(top, value));
  const column = within(Math.round((exit.x + width / 2 - halfW) / SPOT_STEP), columns);
  const row = within(Math.round((exit.z + height / 2 - halfD) / SPOT_STEP), rows);
  const size = `${halfW}:${halfD}`;
  const tried = search.tried.get(size) ?? new Set<number>();
  search.tried.set(size, tried);
  for (let reach = 0; reach <= Math.max(columns, rows); reach++) {
    const cells: Array<{ key: number; spot: Vec2 }> = [];
    const add = (c: number, r: number): void => {
      const key = c * 4096 + r;
      const spot = { x: -width / 2 + halfW + c * SPOT_STEP, z: -height / 2 + halfD + r * SPOT_STEP };
      if (r >= 0 && r <= rows && !tried.has(key) && onExitWall(spot)) cells.push({ key, spot });
    };
    // The square's rim: what is inside it was tried at a shorter reach.
    for (let c = Math.max(0, column - reach); c <= Math.min(columns, column + reach); c++) {
      if (Math.abs(c - column) === reach) {
        for (let r = row - reach; r <= row + reach; r++) add(c, r);
      } else {
        add(c, row - reach);
        add(c, row + reach);
      }
    }
    cells.sort((a, b) => Math.hypot(a.spot.x - from.x, a.spot.z - from.z) - Math.hypot(b.spot.x - from.x, b.spot.z - from.z));
    for (const { key, spot } of cells) {
      if (search.tries >= SPOT_TRIES) return null;
      tried.add(key);
      if (clear(spot)) return spot;
    }
  }
  return null;
}

/**
 * A partition out of the corner. One along a notch wall goes too, within its
 * own half-thickness, or it would stand half outside the wall. Others keep
 * meeting the notch walls as they do any wall.
 */
export function clipWallToCutout<W extends InteriorWall>(wall: W, notch: FootprintRect | null, takenIds: Set<string> = new Set()): W[] {
  if (!notch) return [wall];
  const half = INTERIOR_WALL_THICKNESS / 2;
  const alongX = wall.z1 === wall.z2;
  const alongZ = wall.x1 === wall.x2;
  return clipWallToPorch(
    wall,
    {
      x0: notch.x0 - (alongZ ? half : 0),
      x1: notch.x1 + (alongZ ? half : 0),
      frontZ: notch.z0 - (alongX ? half : 0),
      backZ: notch.z1 + (alongX ? half : 0),
    },
    takenIds
  );
}

/**
 * A zone on the new outline, or null when none of it is left. A rectangle keeps
 * its larger part. A polygon that fits stays as it is; one that doesn't is
 * clipped to the floor, its largest piece kept, or falls back to what's left
 * of its rectangle: never a polygon the outline can't hold. A rectangle clear
 * of the notch isn't touched, so a loaded zone stays where it was stored. With
 * `polygonsFollow` the walls are about to speak: a resize leaves polygons to
 * `followRooms`, which fits each to its room.
 */
function fitZone(zone: RoomZone, building: Building, footprint: readonly Vec2[], polygonsFollow: boolean): RoomZone | null {
  const { width, height, cutout } = building;
  const rect = (): RoomZone | null => {
    const fitted = clampZoneRect(zone, width, height, cutout);
    return fitted && { ...plainZone(zone), ...fitted };
  };
  if (!zone.outline) return trimRectToCutout(zone, cutoutRect(building)) === zone ? zone : rect();
  if (polygonsFollow || zoneShapeFits(zone, footprint)) return zone;
  const [outline, ...holes] = zoneRings(zone);
  const pieces = regionsOutside(outline!, holes, cutoutKeepOut(building)).sort((a, b) => b.area - a.area);
  const piece = pieces[0];
  const clipped = piece && piece.area >= MIN_ZONE_SIZE * MIN_ZONE_SIZE ? { ...plainZone(zone), ...regionShape(piece) } : null;
  return clipped && isRoomZone(clipped) && zoneShapeFits(clipped, footprint) ? clipped : rect();
}

interface FloorFit {
  floor: FloorLayout;
  /** An item with no clear spot left on the storey. */
  stuck: FurnitureItem | null;
  /** Two openings the fit put on top of each other. */
  clash: [FurnitureItem, FurnitureItem] | null;
}

interface FitOptions {
  /** A saved house: only what stands in the corner moves, and the rest comes back as it was stored. */
  loading?: boolean;
  /** A resize: `followRooms` fits polygon zones, from the rooms the new size leaves. */
  polygonsFollow?: boolean;
  /**
   * A resize (#1138): the shape the house had. Partitions are cut back to the
   * new walls, and what stood inside and wouldn't is brought in.
   */
  resizedFrom?: Building;
  /**
   * The shape the house had before a cut or resize (#1158): furniture that
   * didn't stand wholly inside it, in the corner or past the walls, stays
   * where it is when the new shape puts no more of it outside (`staysOutside`).
   */
  shapedFrom?: Building;
}

/** Whether an item's rotated footprint at `position` stands wholly on the building. */
function standsInside(item: FurnitureItem, position: Vec2, building: Building): boolean {
  const { halfW, halfD } = rotatedHalfExtents(item);
  const eps = 1e-6;
  return (
    Math.abs(position.x) + halfW <= building.width / 2 + eps &&
    Math.abs(position.z) + halfD <= building.height / 2 + eps &&
    !entersCutout(item, position, building)
  );
}

type Box = { x0: number; x1: number; z0: number; z1: number };

/** An item's true footprint at `position`: its rotated rectangle, as the collision check takes it. */
function footprintCorners(item: Pick<FurnitureItem, 'width' | 'depth' | 'rotation'>, position: Vec2): Vec2[] {
  const rotation = item.rotation ?? 0;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  const hw = item.width / 2;
  const hd = item.depth / 2;
  // Three's rotY takes the width axis to (cos, -sin) and the depth axis to (sin, cos).
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([u, v]) => ({ x: position.x + u! * hw * cos + v! * hd * sin, z: position.z - u! * hw * sin + v! * hd * cos }));
}

/** The area of a convex polygon clipped to a box (Sutherland–Hodgman, one side at a time). */
function areaInBox(polygon: readonly Vec2[], box: Box): number {
  const sides: Array<(p: Vec2) => number> = [(p) => p.x - box.x0, (p) => box.x1 - p.x, (p) => p.z - box.z0, (p) => box.z1 - p.z];
  let points: Vec2[] = [...polygon];
  for (const inside of sides) {
    const next: Vec2[] = [];
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length]!;
      const dp = inside(p);
      const dq = inside(q);
      if (dp >= 0) next.push(p);
      if ((dp >= 0) !== (dq >= 0)) {
        const t = dp / (dp - dq);
        next.push({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t });
      }
    });
    points = next;
    if (points.length < 3) return 0;
  }
  let twice = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!;
    twice += p.x * q.z - q.x * p.z;
  });
  return Math.abs(twice) / 2;
}

/** How much of an item's footprint lies off the building: past its walls or in its corner. */
function areaOutside(item: FurnitureItem, position: Vec2, building: Building): number {
  const corners = footprintCorners(item, position);
  const walls = { x0: -building.width / 2, x1: building.width / 2, z0: -building.height / 2, z1: building.height / 2 };
  const notch = cutoutRect(building);
  return item.width * item.depth - areaInBox(corners, walls) + (notch ? areaInBox(corners, notch) : 0);
}

const AREA_EPS = 1e-9;

/**
 * Whether a change of shape leaves an item where it stands (#1158): it
 * already stood partly off the building, in the corner or past the walls,
 * and the new shape puts no more of it outside. Free-standing furniture
 * and stairs both go by this.
 */
function staysOutside(item: FurnitureItem, position: Vec2, before: Building, after: Building): boolean {
  const was = areaOutside(item, position, before);
  return was > AREA_EPS && areaOutside(item, position, after) <= was + AREA_EPS;
}

const FAR = 1e6;

/**
 * How far a partition reaches past the outer walls of a `width` × `height`
 * house, counting one along an outer wall within its half thickness as
 * past it, as `clipWallToWalls` does; zero or less when it stands inside.
 */
function overhang(wall: InteriorWall, width: number, height: number): number {
  const half = INTERIOR_WALL_THICKNESS / 2;
  const east = width / 2 - (wall.x1 === wall.x2 ? half : 0);
  const south = height / 2 - (wall.z1 === wall.z2 ? half : 0);
  return Math.max(Math.abs(wall.x1) - east, Math.abs(wall.x2) - east, Math.abs(wall.z1) - south, Math.abs(wall.z2) - south, 0);
}

/**
 * A partition cut back to the outer walls of a `width` × `height` house
 * (#1138): what runs past them goes, and so does one along an outer wall
 * within its own half thickness, or it would stand in that wall. A piece
 * shorter than a drawn wall can be goes too. The wall itself when it fits.
 */
function clipWallToWalls<W extends InteriorWall>(wall: W, width: number, height: number): W[] {
  const half = INTERIOR_WALL_THICKNESS / 2;
  const alongX = wall.z1 === wall.z2;
  const alongZ = wall.x1 === wall.x2;
  const east = width / 2 - (alongZ ? half : 0);
  const south = height / 2 - (alongX ? half : 0);
  const outside = [
    { x0: east, x1: FAR, frontZ: -FAR, backZ: FAR },
    { x0: -FAR, x1: -east, frontZ: -FAR, backZ: FAR },
    { x0: -FAR, x1: FAR, frontZ: south, backZ: FAR },
    { x0: -FAR, x1: FAR, frontZ: -FAR, backZ: -south },
  ];
  // Each side leaves at most one piece: the house is convex.
  const [kept] = outside.reduce<W[]>((pieces, side) => pieces.flatMap((piece) => clipWallToPorch(piece, side)), [wall]);
  if (!kept) return [];
  if (kept === wall) return [wall];
  return Math.hypot(kept.x2 - kept.x1, kept.z2 - kept.z1) >= MIN_WALL_LENGTH - 1e-9 ? [kept] : [];
}

/** Whether two openings share a wall and overlap along it. */
function openingsOverlap(a: FurnitureItem, b: FurnitureItem): boolean {
  if (!a.position || !b.position) return false;
  const rotation = a.rotation ?? 0;
  if (Math.abs(Math.sin(rotation - (b.rotation ?? 0))) > 1e-6) return false;
  const dx = b.position.x - a.position.x;
  const dz = b.position.z - a.position.z;
  const along = Math.abs(dx * Math.cos(rotation) - dz * Math.sin(rotation));
  const across = Math.abs(dx * Math.sin(rotation) + dz * Math.cos(rotation));
  return across < INTERIOR_WALL_THICKNESS && along < (a.width + b.width) / 2 - 1e-6;
}

function fitFloor(layout: RoomLayout, floor: FloorLayout, index: number, { loading = false, polygonsFollow = false, resizedFrom, shapedFrom }: FitOptions = {}): FloorFit {
  const { width, height, cutout } = layout;
  const building = { width, height, cutout };
  const notch = cutoutRect(building);

  // Partitions: the corner is outside, so nothing runs through it, and after
  // a resize nothing runs further past the new walls than it did the old
  // ones (one on an outer line that didn't move stays as drawn). The
  // porch's back wall is the entrance re-fit's to place, and a stored one
  // loads as it was saved (#1144).
  const taken = new Set((floor.interiorWalls ?? []).map((wall) => wall.id));
  const walls = floor.interiorWalls?.flatMap((wall) => {
    if (wall.id === ENTRANCE_WALL_ID) return [wall];
    const pieces = clipWallToCutout(wall, notch, taken);
    if (!resizedFrom) return pieces;
    return pieces.flatMap((piece) =>
      overhang(piece, width, height) > overhang(piece, resizedFrom.width, resizedFrom.height) + 1e-9 ? clipWallToWalls(piece, width, height) : [piece]
    );
  });
  const wallsChanged = walls !== undefined && (walls.length !== floor.interiorWalls?.length || walls.some((wall, i) => wall !== floor.interiorWalls?.[i]));

  // Openings resettle on the walls that are left; indoor items step out of the
  // corner, each onto a spot that is clear of those already moved. Stairs stay:
  // the cut refuses them, and only a loaded file gets here with stairs there.
  // A load moves no free-standing item (#1139): the editor lets one stand in
  // the corner, flagged as outside like one past the walls, and a save loads
  // as it was stored. After a resize, what stood inside and wouldn't comes in
  // the same way (#1138); what already stood outside, in the corner too,
  // stays (#1158).
  const frontGap = entrancePlanOutline(layout, index);
  const context: CollisionContext = { keepOut: floorKeepOut(layout, index), interiorWalls: walls ?? [], storeyHeight: storeyHeight(floor) };
  let itemsChanged = false;
  let stuck: FurnitureItem | null = null;
  const search: SpotSearch = { tried: new Map(), tries: 0 };
  const items = [...floor.items];
  const movedOpenings: number[] = [];
  // Openings settle first, so hung decor stepping out of the corner sees
  // where they now stand (#778). Nothing else collides with the wall layer,
  // so the order changes no other spot.
  items.forEach((item, at) => {
    if (item.id === ENTRANCE_DOOR_ID || !item.position) return;
    if (isWallMounted(item.type)) {
      if (loading && !entersCutout(item, item.position, building)) return;
      // A plain rectangle's resize has settled them already; only a partition it cut back moves them again.
      if (resizedFrom && !notch && !wallsChanged) return;
      const settled = settleWallMountedItem(item, item.position, width, height, walls ?? [], frontGap, cutout);
      if (!settled) return;
      const moved = { ...item, ...settled };
      if (moved.position.x === item.position.x && moved.position.z === item.position.z && moved.rotation === item.rotation) return;
      itemsChanged = true;
      items[at] = moved;
      if (isOpening(item.type)) movedOpenings.push(at);
    }
  });
  items.forEach((item, at) => {
    if (loading || item.id === ENTRANCE_DOOR_ID || !item.position || isWallMounted(item.type)) return;
    if (item.type === 'stairs' || item.category === 'outdoor') return;
    if (shapedFrom && staysOutside(item, item.position, shapedFrom, building)) return;
    const leaves = resizedFrom !== undefined && standsInside(item, item.position, resizedFrom) && !standsInside(item, item.position, building);
    if (!leaves && !entersCutout(item, item.position, building)) return;
    const position = clearSpot(item, items, building, context, search);
    if (!position) {
      stuck ??= item;
      return;
    }
    itemsChanged = true;
    items[at] = { ...item, position };
  });

  // Zones keep the larger part of themselves; one wholly in the corner goes.
  let zonesChanged = false;
  const footprint = footprintOutline(building);
  const zones = floor.zones?.flatMap((zone) => {
    const next = fitZone(zone, building, footprint, polygonsFollow);
    if (!next) {
      zonesChanged = true;
      return [];
    }
    if (sameZone(zone, next)) return [zone];
    zonesChanged = true;
    return [next];
  });

  let clash: [FurnitureItem, FurnitureItem] | null = null;
  for (const at of movedOpenings) {
    const moved = items[at]!;
    const other = items.find((item, other) => other !== at && isOpening(item.type) && openingsOverlap(moved, item));
    if (other) {
      clash = [moved, other];
      break;
    }
  }
  // Hung decor stepping out of the corner, or a door or window resettling,
  // can land one over the other (#778).
  if (!clash && itemsChanged) {
    const covered = decorNewlyOverOpening(floor.items, items, storeyHeight(floor));
    if (covered) clash = [covered.decor, covered.opening];
  }

  if (!wallsChanged && !itemsChanged && !zonesChanged) return { floor, stuck, clash };
  const { zones: _zones, interiorWalls: _walls, ...rest } = floor;
  return {
    floor: {
      ...rest,
      items,
      ...(walls && walls.length > 0 ? { interiorWalls: walls } : {}),
      ...(zones && zones.length > 0 ? { zones } : {}),
    },
    stuck,
    clash,
  };
}

function fitFloors(layout: RoomLayout, options: FitOptions = {}): { layout: RoomLayout; stuck: FurnitureItem | null; clash: [FurnitureItem, FurnitureItem] | null } {
  let changed = false;
  let stuck: FurnitureItem | null = null;
  let clash: [FurnitureItem, FurnitureItem] | null = null;
  const floors = layout.floors.map((floor, index) => {
    const fit = fitFloor(layout, floor, index, options);
    stuck ??= fit.stuck;
    clash ??= fit.clash;
    if (fit.floor !== floor) changed = true;
    return fit.floor;
  });
  return { layout: changed ? { ...layout, floors } : layout, stuck, clash };
}

/**
 * Bring a loaded house's storeys inside `layout.cutout`. Only the walls,
 * openings and zones in the corner move, which the editor never puts there;
 * furniture stays (#1139): a save loads as it was stored. Floors that need no change
 * keep their identity, and so does the layout when none does.
 */
export function fitFloorsToCutout(layout: RoomLayout): RoomLayout {
  return fitFloors(layout, { loading: true }).layout;
}

/** The first locked item the fit would move, comparing each storey's items by id. */
function movedLockedItem(before: RoomLayout, after: RoomLayout): FurnitureItem | null {
  for (const [index, floor] of after.floors.entries()) {
    if (floor === before.floors[index]) continue;
    for (const item of before.floors[index]?.items ?? []) {
      if (!item.locked) continue;
      const moved = floor.items.find((candidate) => candidate.id === item.id);
      if (moved && (moved.position?.x !== item.position?.x || moved.position?.z !== item.position?.z || moved.rotation !== item.rotation)) return item;
    }
  }
  return null;
}

/**
 * Take the house from `before` to the shape of `next`, or say why not. `next`
 * carries the new cut and size with its floors as they stand. Returns the
 * layout with every storey fitted, and the reason when it can't be done.
 */
export function fitNewShape(before: RoomLayout, next: RoomLayout, options: FitOptions = {}): { layout: RoomLayout; refusal: string | null } {
  const entranceClash = clashesWithEntrance(before, next);
  if (entranceClash) {
    // A resize that brings the porch's back wall to the cut's wall, or changes
    // the depth the porch is measured from: the porch is what runs into the
    // cut. A wider or narrower house brings the corner to it (M3).
    const from = options.resizedFrom;
    const porchMoves = from !== undefined && (entranceClash === 'near' || from.height !== next.height);
    return { layout: before, refusal: porchMoves ? t('refusals.entranceCutoutClash') : t('refusals.cutoutThroughEntrance') };
  }
  const building = { width: next.width, height: next.height, cutout: next.cutout };
  const shapedFrom = { width: before.width, height: before.height, cutout: before.cutout };
  const from = options.resizedFrom;
  const outside = from && next.floors
    .flatMap((floor) => floor.items)
    .find((item) => item.type === 'stairs' && item.position && standsInside(item, item.position, from) && !standsInside(item, item.position, building));
  // A resize can't leave a flight in the garden, with no stairwell above it (#1138).
  if (outside) return { layout: before, refusal: t('fixBuildShape.stairsOutside', { item: itemLabel(outside) }) };
  const stairs = next.floors
    .flatMap((floor) => floor.items)
    .find((item) => item.type === 'stairs' && item.position && entersCutout(item, item.position, building) && !staysOutside(item, item.position, shapedFrom, building));
  // Moving a flight drags the stairwell under what stands upstairs. A flight
  // a save left in the corner never moves, and stays as long as the change
  // puts no more of it outside (#1158).
  if (stairs) return { layout: before, refusal: t('refusals.stairsInCorner', { item: itemLabel(stairs) }) };
  const fitted = fitFloors(next, { ...options, shapedFrom });
  if (fitted.stuck) return { layout: before, refusal: t('refusals.noClearSpot', { item: itemLabel(fitted.stuck) }) };
  if (fitted.clash) {
    const [moved, other] = fitted.clash;
    return { layout: before, refusal: t('refusals.wouldLandOn', { item: itemLabel(moved), other: itemLabel(other) }) };
  }
  const locked = movedLockedItem(next, fitted.layout);
  if (locked) return { layout: before, refusal: t('refusals.lockedWouldMove', { item: itemLabel(locked) }) };
  return { layout: fitted.layout, refusal: null };
}

function withoutCutout(layout: RoomLayout): RoomLayout {
  const { cutout: _filled, ...rest } = layout;
  return rest;
}

/** Why this cut can't be made, or the corner filled in, or null. The reducer refuses on exactly these. */
export function cutoutRefusal(layout: RoomLayout, cutout: FootprintCutout | null): string | null {
  if (cutout === null) return fitNewShape(layout, withoutCutout(layout)).refusal;
  if (!cutoutFits(cutout, layout.width, layout.height)) {
    return t('refusals.cutoutWings', { length: formatMetres(MIN_WING_SIZE) });
  }
  // Only a new cut: an L's gable or hipped roof keeps no dormers, so resizing the cut never meets one.
  if (!layout.cutout && roofDormersBlockCutout(layout.roof)) return dormersOnLRefusal();
  return fitNewShape(layout, { ...layout, cutout }).refusal;
}

/** Whether an item has to give way to the cut: indoors and overlapping it, or on a wall that goes. */
function inCorner(item: FurnitureItem, building: Building): boolean {
  if (!item.position || item.category === 'outdoor') return false;
  if (!isWallMounted(item.type)) return entersCutout(item, item.position, building);
  const notch = cutoutRect(building)!;
  const { x, z } = item.position;
  return x >= notch.x0 && x <= notch.x1 && z >= notch.z0 && z <= notch.z1;
}

/** The indoor items a cut would move, across every storey: the panel tells the user. Furniture already outside stays (#1158). */
export function itemsInCorner(layout: RoomLayout, cutout: FootprintCutout): FurnitureItem[] {
  const building = { width: layout.width, height: layout.height, cutout };
  const now = { width: layout.width, height: layout.height, cutout: layout.cutout };
  const stays = (item: FurnitureItem): boolean => !isWallMounted(item.type) && item.position !== undefined && staysOutside(item, item.position, now, building);
  return layout.floors.flatMap((floor) => floor.items.filter((item) => item.id !== ENTRANCE_DOOR_ID && inCorner(item, building) && !stays(item)));
}

/** The zones a cut leaves nothing of, across every storey: the panel tells the user. */
export function zonesInCorner(layout: RoomLayout, cutout: FootprintCutout): RoomZone[] {
  const fitted = fitFloors({ ...layout, cutout }).layout;
  return layout.floors.flatMap((floor, index) =>
    (floor.zones ?? []).filter((zone) => !fitted.floors[index]?.zones?.some((kept) => kept.id === zone.id))
  );
}

/**
 * The outdoor items that end up indoors when a corner is filled in or made
 * smaller: they stood on open ground, and stay put for the player to move.
 */
export function outdoorItemsTakenIn(layout: RoomLayout, cutout: FootprintCutout | null): FurnitureItem[] {
  const after = { width: layout.width, height: layout.height, cutout };
  const notch = cutoutRect(after);
  return layout.floors
    .flatMap((floor) => floor.items)
    .filter((item) => {
      if (item.category !== 'outdoor' || !item.position || !entersCutout(item, item.position, layout)) return false;
      if (!notch) return true;
      const { halfW, halfD } = rotatedHalfExtents(item);
      const { x, z } = item.position;
      return x - halfW < notch.x0 || x + halfW > notch.x1 || z - halfD < notch.z0 || z + halfD > notch.z1;
    });
}

/** The layout with the corner cut, changed or filled back in, or the same layout when refused or unchanged. */
export function withCutout(layout: RoomLayout, requested: FootprintCutout | null): RoomLayout {
  if (requested === null) {
    if (!layout.cutout) return layout;
    return fitNewShape(layout, withoutCutout(layout)).layout;
  }
  if (!isFootprintCutout(requested) || sameCutout(layout.cutout, requested) || cutoutRefusal(layout, requested)) return layout;
  return fitNewShape(layout, { ...layout, cutout: requested }).layout;
}
