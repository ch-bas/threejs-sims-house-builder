import { rotatedHalfExtents, type FootprintBuilding } from './footprint';
import { isLowProfile } from './geometry';
import { t } from './i18n';
import { itemLabel } from './i18n/names';
import { isCeilingHung, isWallHung, mountBand } from './mount-band';
import { isWallMounted } from './opening-snap';
import { DOOR_FRAME, doorStyle } from './opening-style';
import { barnLeafFace, BARN_LEAF, BARN_STANDOFF, barnLeafTop, openingOutsideSide } from './opening-walls';
import { doorSwings, itemWorldCorners, openingAxes, type DoorSwing, type PlacedItem, type PlanPoint } from './plan-export/plan-geometry';
import type { FurnitureItem } from './types';

/**
 * Whether a door can swing open (#917): a soft warning, never a collision.
 * A collision turns the item red, blocks Arrange and would turn existing
 * saves red overnight; this only tints the swing on the plan and names the
 * door in the item popover.
 *
 * The swing is the quarter disc the plan draws: centred on the hinge, as
 * wide as the leaf, between the shut leaf and the open one. An item stands
 * in it when its footprint, a centimetre in from each side so a piece
 * flush with the wall or the arc doesn't count, overlaps that quarter.
 */

/** A footprint this far inside the swing's edge, or less, doesn't block it. */
const FLUSH_M = 0.01;

/** Whether `item` is something a door's leaf would hit: furniture standing on the floor. */
function canBlockSwing(item: FurnitureItem): boolean {
  // People and pets step aside for a door.
  if (!item.position || item.category === 'people') return false;
  // In the wall or on it (doors, windows, cameras, pictures, pendants), or
  // flat on the floor (rugs, mats): the leaf passes them.
  return !isWallMounted(item.type) && !isWallHung(item.type) && !isLowProfile(item);
}

/** The swings of a placed door, one per leaf (none for a sliding door or an archway, #922); none for anything else. */
function swingsOf(door: FurnitureItem): DoorSwing[] {
  if (door.type !== 'door' || !door.position) return [];
  return doorSwings(door as PlacedItem);
}

/**
 * The ground a door's leaf passes over without swinging on a hinge (#1034):
 * a barn door's leaf sliding along its wall's face (hung decor there is in
 * the way too, below the leaf's top), a bi-fold folding out from its jambs,
 * a garage door tilting up and in overhead (only what stands taller than the
 * panel's edge as it passes counts). Each is a convex quad in world metres.
 */
export interface DoorSweep {
  outline: PlanPoint[];
  /** Hung decor whose band starts below this height is in a barn door's path. */
  decorBelow?: number;
  /** A garage door's panel: it turns about its head, `head` up, along `into` from `origin`, `reach` long. */
  overhead?: { origin: PlanPoint; into: PlanPoint; head: number; reach: number };
}

/** A handle or pull stands this far proud of a sliding leaf. */
const SWEEP_HANDLE = 0.03;

/**
 * The sweeps of a door that opens without a hinged swing: none for anything
 * else. With the `building`, a barn door slides along the inside of an
 * outer wall (`openingOutsideSide`); without it, along its local +Z face.
 */
export function doorSweeps(door: FurnitureItem, building?: FootprintBuilding): DoorSweep[] {
  if (door.type !== 'door' || !door.position) return [];
  const style = doorStyle(door);
  if (style !== 'barn' && style !== 'bifold' && style !== 'garage') return [];
  const placed = door as PlacedItem;
  const { along, into } = openingAxes(placed);
  const at = (a: number, i: number): PlanPoint => ({
    x: placed.position.x + along.x * a + into.x * i,
    z: placed.position.z + along.z * a + into.z * i,
  });
  const quad = (a0: number, a1: number, i0: number, i1: number): PlanPoint[] => [at(a0, i0), at(a1, i0), at(a1, i1), at(a0, i1)];
  const half = door.width / 2;
  const inner = Math.max(0, half - DOOR_FRAME);
  const flip = door.mirrored ? -1 : 1;
  if (style === 'barn') {
    const outside = building ? openingOutsideSide(door, building) : 0;
    const side = outside === 0 ? 1 : -outside;
    const face = barnLeafFace(outside !== 0, door.depth);
    const near = side * (face + BARN_STANDOFF);
    const far = side * (face + BARN_STANDOFF + BARN_LEAF + SWEEP_HANDLE);
    // From the far jamb to where the leaf parks, past the opening.
    return [{ outline: quad(flip * -half, flip * (half + door.width - DOOR_FRAME), near, far), decorBelow: barnLeafTop(door.height) }];
  }
  if (style === 'bifold') {
    const side = door.swingOut ? -1 : 1;
    return [{ outline: quad(-inner, inner, side * (door.depth / 2), side * (door.depth / 2 + inner)) }];
  }
  const head = door.height - DOOR_FRAME;
  return [{ outline: quad(-inner, inner, door.depth / 2, door.depth / 2 + head), overhead: { origin: placed.position, into, head, reach: head } }];
}

/** Whether `item` is in a door's way along `sweep`. */
function inSweep(item: FurnitureItem, sweep: DoorSweep): boolean {
  if (!item.position) return false;
  const decor = sweep.decorBelow !== undefined && isWallHung(item.type) && !isCeilingHung(item.type);
  if (!canBlockSwing(item) && !(decor && mountBand(item).bottom < sweep.decorBelow!)) return false;
  const placed = item as PlacedItem;
  const hw = item.width / 2 - FLUSH_M;
  const hd = item.depth / 2 - FLUSH_M;
  if (hw <= 0 || hd <= 0) return false;
  const rect = itemWorldCorners({ ...placed, width: hw * 2, depth: hd * 2 });
  if (!convexOverlap(rect, sweep.outline)) return false;
  const lift = sweep.overhead;
  if (!lift) return true;
  // The panel's edge passes this high at the item's nearest point to the wall.
  const nearest = Math.max(0, Math.min(...rect.map((p) => (p.x - lift.origin.x) * lift.into.x + (p.z - lift.origin.z) * lift.into.z)));
  const clear = lift.head - Math.sqrt(Math.max(0, lift.reach * lift.reach - nearest * nearest));
  return item.height > clear;
}

/** Whether two convex polygons overlap (separating axes); touching doesn't count. */
function convexOverlap(a: readonly PlanPoint[], b: readonly PlanPoint[]): boolean {
  for (const polygon of [a, b]) {
    for (let i = 0; i < polygon.length; i++) {
      const p = polygon[i]!;
      const q = polygon[(i + 1) % polygon.length]!;
      const nx = q.z - p.z;
      const nz = p.x - q.x;
      const project = (points: readonly PlanPoint[]) => points.map((v) => v.x * nx + v.z * nz);
      const pa = project(a);
      const pb = project(b);
      if (Math.max(...pa) <= Math.min(...pb) + 1e-9 || Math.max(...pb) <= Math.min(...pa) + 1e-9) return false;
    }
  }
  return true;
}

/** The items whose footprint stands in `door`'s swing, or its sweep (#1034), in `items` order. */
export function doorSwingBlockedBy(door: FurnitureItem, items: readonly FurnitureItem[], building?: FootprintBuilding): FurnitureItem[] {
  const sweeps = doorSweeps(door, building);
  if (sweeps.length > 0) return items.filter((item) => item.id !== door.id && sweeps.some((sweep) => inSweep(item, sweep)));
  const swings = swingsOf(door);
  if (swings.length === 0) return [];
  const reach = swingReach(swings);
  return items.filter(
    (item) =>
      item.id !== door.id &&
      canBlockSwing(item) &&
      nearSwing(item as PlacedItem, reach) &&
      swings.some((swing) => footprintInSwing(item as PlacedItem, swing))
  );
}

/** The square round every leaf's hinge, as far as its leaf reaches: nothing outside it can be in the swing. */
function swingReach(swings: readonly DoorSwing[]): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const reach = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const { hinge, strike } of swings) {
    const radius = Math.hypot(strike.x - hinge.x, strike.z - hinge.z);
    reach.minX = Math.min(reach.minX, hinge.x - radius);
    reach.maxX = Math.max(reach.maxX, hinge.x + radius);
    reach.minZ = Math.min(reach.minZ, hinge.z - radius);
    reach.maxZ = Math.max(reach.maxZ, hinge.z + radius);
  }
  return reach;
}

/** A cheap first test (#917): whether the item's bounding box meets the swing's reach. */
function nearSwing(item: PlacedItem, reach: ReturnType<typeof swingReach>): boolean {
  const { halfW: hx, halfD: hz } = rotatedHalfExtents(item);
  const { x, z } = item.position;
  return x + hx > reach.minX && x - hx < reach.maxX && z + hz > reach.minZ && z - hz < reach.maxZ;
}

/** The doors on the storey whose swing, or sweep (#1034), `item` stands in, in `items` order. */
export function doorsSwingingInto(item: FurnitureItem, items: readonly FurnitureItem[], building?: FootprintBuilding): FurnitureItem[] {
  return items.filter((door) => {
    if (door.id === item.id) return false;
    const sweeps = doorSweeps(door, building);
    if (sweeps.length > 0) return sweeps.some((sweep) => inSweep(item, sweep));
    if (!canBlockSwing(item)) return false;
    const swings = swingsOf(door);
    return swings.length > 0 && nearSwing(item as PlacedItem, swingReach(swings)) && swings.some((swing) => footprintInSwing(item as PlacedItem, swing));
  });
}

/** Ids of every door on the storey with something in its swing: what the plan tints. */
export function blockedDoorIds(items: readonly FurnitureItem[], building?: FootprintBuilding): Set<string> {
  const blocked = new Set<string>();
  for (const door of items) {
    if (door.type === 'door' && doorSwingBlockedBy(door, items, building).length > 0) blocked.add(door.id);
  }
  return blocked;
}

/**
 * Ids of every item on the storey standing in some door's swing (#917): what
 * the room score's "room to move" check reads. Each door's swings are worked
 * out once, so a storey costs doors × items cheap box tests.
 */
export function swingBlockerIds(items: readonly FurnitureItem[], building?: FootprintBuilding): Set<string> {
  const blockers = new Set<string>();
  for (const door of items) {
    const sweeps = doorSweeps(door, building);
    for (const item of sweeps.length > 0 ? items : []) {
      // Furniture only: the room score's space check counts what stands on the floor.
      if (item.id !== door.id && !blockers.has(item.id) && canBlockSwing(item) && sweeps.some((sweep) => inSweep(item, sweep))) blockers.add(item.id);
    }
    const swings = swingsOf(door);
    if (swings.length === 0) continue;
    const reach = swingReach(swings);
    for (const item of items) {
      if (item.id === door.id || blockers.has(item.id) || !canBlockSwing(item)) continue;
      const placed = item as PlacedItem;
      if (nearSwing(placed, reach) && swings.some((swing) => footprintInSwing(placed, swing))) blockers.add(item.id);
    }
  }
  return blockers;
}

/** The warning for the item popover, or null when no swing (or sweep, #1034) is in the way. */
export function swingClearanceNote(item: FurnitureItem, items: readonly FurnitureItem[], building?: FootprintBuilding): string | null {
  if (item.type === 'door') {
    const blockers = doorSwingBlockedBy(item, items, building);
    return blockers.length === 0 ? null : t('refusals.doorSwingBlocked', { names: namesOf(blockers), count: blockers.length, how: howOpens([item]) });
  }
  const doors = doorsSwingingInto(item, items, building);
  if (doors.length === 0) return null;
  return t('refusals.itemInDoorSwing', { names: namesOf(doors), count: doors.length, how: howOpens(doors), hung: isWallHung(item.type) ? 1 : 0 });
}

/** How doors open, for the note: they swing, or a barn door slides, a bi-fold folds, a garage door lifts (#1034); a mix just opens. */
function howOpens(doors: readonly FurnitureItem[]): 'swing' | 'slide' | 'fold' | 'lift' | 'mixed' {
  const verbs = new Set(
    doors.map((door) => {
      const style = doorStyle(door);
      return style === 'barn' ? 'slide' : style === 'bifold' ? 'fold' : style === 'garage' ? 'lift' : 'swing';
    })
  );
  return verbs.size === 1 ? [...verbs][0]! : 'mixed';
}

/** "Sofa", "Sofa and Lamp", "Sofa, Lamp and Desk": each name once. */
function namesOf(items: readonly FurnitureItem[]): string {
  const names = [...new Set(items.map((item) => itemLabel(item)))];
  if (names.length === 1) return names[0]!;
  return t('refusals.namesAnd', { first: names.slice(0, -1).join(', '), last: names[names.length - 1]! });
}

/** Whether an item's footprint, pulled in by `FLUSH_M`, overlaps the swing's quarter disc. */
export function footprintInSwing(item: PlacedItem, swing: DoorSwing): boolean {
  const hw = item.width / 2 - FLUSH_M;
  const hd = item.depth / 2 - FLUSH_M;
  if (hw <= 0 || hd <= 0) return false;
  const rect = itemWorldCorners({ ...item, width: hw * 2, depth: hd * 2 });
  const { hinge, strike, leafTip } = swing;
  const radius = Math.hypot(strike.x - hinge.x, strike.z - hinge.z);
  if (radius === 0) return false;
  const shut = { x: (strike.x - hinge.x) / radius, z: (strike.z - hinge.z) / radius };
  const open = { x: (leafTip.x - hinge.x) / radius, z: (leafTip.z - hinge.z) / radius };
  const inSwing = (p: PlanPoint): boolean => {
    const dx = p.x - hinge.x;
    const dz = p.z - hinge.z;
    return dx * dx + dz * dz <= radius * radius && dx * shut.x + dz * shut.z >= 0 && dx * open.x + dz * open.z >= 0;
  };
  // Both shapes are convex: they overlap when a corner of one lies in the
  // other, or an edge of the footprint crosses the swing's outline.
  if (rect.some(inSwing)) return true;
  if ([hinge, strike, leafTip].some((p) => inConvex(rect, p))) return true;
  for (let i = 0; i < rect.length; i++) {
    const a = rect[i]!;
    const b = rect[(i + 1) % rect.length]!;
    if (segmentsCross(a, b, hinge, strike) || segmentsCross(a, b, hinge, leafTip)) return true;
    if (segmentCircle(a, b, hinge, radius).some(inSwing)) return true;
  }
  return false;
}

/** Whether `p` lies inside a convex polygon, either winding. */
function inConvex(polygon: readonly PlanPoint[], p: PlanPoint): boolean {
  let sign = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const cross = (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
    if (cross === 0) continue;
    const s = Math.sign(cross);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

function segmentsCross(a: PlanPoint, b: PlanPoint, c: PlanPoint, d: PlanPoint): boolean {
  const cross = (o: PlanPoint, p: PlanPoint, q: PlanPoint): number => (p.x - o.x) * (q.z - o.z) - (p.z - o.z) * (q.x - o.x);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** Where segment ab meets the circle about `centre`, nudged a hair inside so the swing test takes them. */
function segmentCircle(a: PlanPoint, b: PlanPoint, centre: PlanPoint, radius: number): PlanPoint[] {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const fx = a.x - centre.x;
  const fz = a.z - centre.z;
  const qa = dx * dx + dz * dz;
  if (qa === 0) return [];
  const qb = 2 * (fx * dx + fz * dz);
  const qc = fx * fx + fz * fz - radius * radius;
  const disc = qb * qb - 4 * qa * qc;
  if (disc < 0) return [];
  const root = Math.sqrt(disc);
  const points: PlanPoint[] = [];
  for (const t of [(-qb - root) / (2 * qa), (-qb + root) / (2 * qa)]) {
    if (t < 0 || t > 1) continue;
    const x = a.x + dx * t;
    const z = a.z + dz * t;
    const scale = 1 - 1e-9;
    points.push({ x: centre.x + (x - centre.x) * scale, z: centre.z + (z - centre.z) * scale });
  }
  return points;
}
