/**
 * Materials and cost take-off (#1105): what a house needs, room by room and
 * storey by storey, priced at the house's own rates. An estimate, never a
 * quote: the panel, the CSV and the printed sheet all say so.
 *
 * Rooms are the ones the walls close (`floorRooms`): the footprint outline,
 * so an L's cut corner is left out, less the porch and the stairwell holes
 * (`floorKeepOut`, the same `stairwellParts` shape the plate and the plan
 * use). Each room's floor is its net area. Its walls are the edges of its
 * outline that stand on a wall: the shell, a partition or the porch's walls,
 * never the edge of a stairwell. A face takes the finish the house shows on
 * that side: the storey's pattern for the outer walls, the partition's own
 * side (`wallSidePattern`, so `patternB` counts) for a partition. Doors and
 * windows on a face are taken off its area, doors off the skirting too.
 *
 * Pure: no React, no storage. Quantities are metric; the UI converts.
 */

import { outsidePattern } from './facade';
import { floorKeepOut } from './floor-keep-out';
import { onFootprintEdge, footprintOutline, shellWalls } from './footprint';
import { partitionHeight } from './half-walls';
import { isOpening } from './opening-snap';
import { detectRooms, floorRooms, hasTooManyWalls, keepOutRing, onRing, pointInRing, type DetectedRoom } from './room-detect';
import { fitOpeningToStorey, storeyHeight } from './storeys';
import { entrancePlanOutline } from './street';
import { MATERIAL_UNIT, resolveRates, type ResolvedRates, type TakeoffMaterial, type TakeoffUnit } from './takeoff-rates';
import { wallSideAt, wallSidePattern } from './wall-sides';
import { zoneContains } from './zones';
import type { KeepOutRect } from './geometry';
import type { FloorLayout, FloorPattern, FurnitureItem, InteriorWall, RoomLayout, Vec2, WallPattern } from './types';

/** Materials bought by the square metre with a cutting allowance on top. */
const WITH_WASTE: ReadonlySet<TakeoffMaterial> = new Set(['wallTiles', 'wallpaper', 'floorTiles', 'woodFloor', 'carpet', 'plainFloor']);

// --- Measuring ---------------------------------------------------------------

/** How far an opening's centre may sit from a wall face's line and still be in it (m). */
const OPENING_REACH = 0.25;
/** Two points this close lie on the same line (m). */
const EDGE_TOLERANCE = 0.02;
/** How far into a room the side of a partition is tested from (m). */
const SIDE_PROBE = 0.05;
/** A stairwell this close to a wall face leaves a strip too narrow to stand in (m). */
const STRIP_WIDTH = 0.3;

/** What a wall face is finished in, for buying. */
type FaceFinish = 'paint' | 'wallTiles' | 'wallpaper' | null;

/** Paint for plain and plastered walls, tiles and wallpaper bought as such; brick, panelling and siding aren't costed. */
export function wallFinishMaterial(pattern: WallPattern): FaceFinish {
  switch (pattern) {
    case 'solid':
    case 'plaster':
      return 'paint';
    case 'tile':
      return 'wallTiles';
    case 'wallpaper':
      return 'wallpaper';
    case 'brick':
    case 'panel':
    case 'siding':
      return null;
  }
}

export function floorFinishMaterial(pattern: FloorPattern): TakeoffMaterial {
  switch (pattern) {
    case 'tile':
      return 'floorTiles';
    case 'wood':
      return 'woodFloor';
    case 'carpet':
      return 'carpet';
    case 'concrete':
      return 'concrete';
    case 'solid':
      return 'plainFloor';
  }
}

interface Segment {
  a: Vec2;
  b: Vec2;
}

function ringEdges(ring: readonly Vec2[]): Segment[] {
  return ring.map((a, index) => ({ a, b: ring[(index + 1) % ring.length]! }));
}

/** Distance from a point to a segment, and how far along it (0–1) the nearest point is. */
function toSegment(segment: Segment, p: Vec2): { distance: number; along: number } {
  const dx = segment.b.x - segment.a.x;
  const dz = segment.b.z - segment.a.z;
  const lengthSq = dx * dx + dz * dz;
  const raw = lengthSq === 0 ? 0 : ((p.x - segment.a.x) * dx + (p.z - segment.a.z) * dz) / lengthSq;
  const along = Math.max(0, Math.min(1, raw));
  return { distance: Math.hypot(segment.a.x + along * dx - p.x, segment.a.z + along * dz - p.z), along: raw };
}

function wallSegment(wall: InteriorWall): Segment {
  return { a: { x: wall.x1, z: wall.z1 }, b: { x: wall.x2, z: wall.z2 } };
}

/** Whether a point is inside the room: in its outline and in none of its holes. */
function inRoom(room: DetectedRoom, p: Vec2): boolean {
  return pointInRing(room.outline, p.x, p.z) && !(room.holes ?? []).some((hole) => pointInRing(hole, p.x, p.z));
}

/** A point just inside the room off an edge's middle: the side of the wall the room sees. */
function insidePoint(room: DetectedRoom, edge: Segment): Vec2 {
  const mid = { x: (edge.a.x + edge.b.x) / 2, z: (edge.a.z + edge.b.z) / 2 };
  const length = Math.hypot(edge.b.x - edge.a.x, edge.b.z - edge.a.z) || 1;
  const nx = -(edge.b.z - edge.a.z) / length;
  const nz = (edge.b.x - edge.a.x) / length;
  // A shorter probe too: a stairwell a few centimetres off the wall swallows the first.
  for (const reach of [SIDE_PROBE, SIDE_PROBE / 10]) {
    for (const sign of [1, -1]) {
      const probe = { x: mid.x + sign * nx * reach, z: mid.z + sign * nz * reach };
      if (inRoom(room, probe)) return probe;
    }
  }
  return { x: mid.x + nx * SIDE_PROBE, z: mid.z + nz * SIDE_PROBE };
}

/** One opening on a face: its area there, and whether it is a door (which also breaks the skirting). */
interface FaceOpening {
  id: string;
  area: number;
  width: number;
  door: boolean;
}

function openingsOnEdge(edge: Segment, openings: readonly FurnitureItem[], height: number): FaceOpening[] {
  const length = Math.hypot(edge.b.x - edge.a.x, edge.b.z - edge.a.z);
  if (length === 0) return [];
  return openings.flatMap((item) => {
    if (!item.position) return [];
    const { distance, along } = toSegment(edge, item.position);
    if (distance > OPENING_REACH || along < 0 || along > 1) return [];
    const fitted = fitOpeningToStorey(item, height);
    const width = Math.min(item.width, length);
    return [{ id: item.id, area: width * fitted.height, width, door: item.type === 'door' }];
  });
}

/** The name of the zone drawn over a room, or null. */
function zoneNameAt(floor: FloorLayout, room: DetectedRoom): string | null {
  return floor.zones?.find((zone) => zoneContains(zone, room.anchor.x, room.anchor.z))?.name ?? null;
}

function roomFloorPattern(floor: FloorLayout, room: DetectedRoom): FloorPattern {
  const zone = floor.zones?.find((candidate) => candidate.floorPattern !== undefined && zoneContains(candidate, room.anchor.x, room.anchor.z));
  return zone?.floorPattern ?? floor.floorPattern ?? 'solid';
}

/** The rooms of a storey: past the room-detection cap, the whole floor as one. */
function storeyRooms(layout: RoomLayout, floorIndex: number): DetectedRoom[] {
  const floor = layout.floors[floorIndex];
  if (!floor) return [];
  if (!hasTooManyWalls(floor)) return floorRooms(layout, floorIndex);
  const keepOut = floorKeepOut(layout, floorIndex).filter((rect) => !rect.cutout);
  return detectRooms([], footprintOutline(layout), keepOut);
}

/** The total length of a set of intervals, overlaps counted once. */
function unionLength(intervals: readonly (readonly [number, number])[]): number {
  let total = 0;
  let end = -Infinity;
  for (const [lo, hi] of [...intervals].sort((p, q) => p[0] - q[0])) {
    if (hi <= end) continue;
    total += hi - Math.max(lo, end);
    end = hi;
  }
  return total;
}

/** The parts of [0, 1] no interval covers. */
function uncovered(intervals: readonly (readonly [number, number])[]): [number, number][] {
  const gaps: [number, number][] = [];
  let at = 0;
  for (const [lo, hi] of [...intervals].sort((p, q) => p[0] - q[0])) {
    if (lo > at) gaps.push([at, lo]);
    at = Math.max(at, hi);
  }
  if (at < 1) gaps.push([at, 1]);
  return gaps;
}

/**
 * How much of a room edge runs along a stairwell that stands closer to it
 * than `STRIP_WIDTH`, on the room's side. Nobody stands in that strip, so
 * that stretch of the face gets neither finish nor skirting, as when the
 * stairwell touches the wall (#1105). Only straight-on edges are trimmed.
 */
function stripBesideWells(edge: Segment, inside: Vec2, wells: readonly KeepOutRect[]): number {
  const alongX = Math.abs(edge.a.z - edge.b.z) < 1e-6;
  const alongZ = Math.abs(edge.a.x - edge.b.x) < 1e-6;
  if (!alongX && !alongZ) return 0;
  const line = alongX ? edge.a.z : edge.a.x;
  const towards = (alongX ? inside.z : inside.x) > line ? 1 : -1;
  const lo = alongX ? Math.min(edge.a.x, edge.b.x) : Math.min(edge.a.z, edge.b.z);
  const hi = alongX ? Math.max(edge.a.x, edge.b.x) : Math.max(edge.a.z, edge.b.z);
  const spans: [number, number][] = [];
  for (const well of wells) {
    if (well.rotation) continue;
    const near = towards > 0 ? (alongX ? well.z0 : well.x0) - line : line - (alongX ? well.z1 : well.x1);
    if (near < -EDGE_TOLERANCE || near > STRIP_WIDTH) continue;
    const from = Math.max(lo, alongX ? well.x0 : well.z0);
    const to = Math.min(hi, alongX ? well.x1 : well.z1);
    if (to > from) spans.push([from, to]);
  }
  return unionLength(spans);
}

/** What one room (or a storey's loose walls) adds up to while its faces are walked. */
interface Tally {
  wallAreas: Partial<Record<'paint' | 'wallTiles' | 'wallpaper', number>>;
  bareWallArea: number;
  skirting: number;
}

function addFace(tally: Tally, pattern: WallPattern, area: number, skirting: number): void {
  const finish = wallFinishMaterial(pattern);
  if (finish) tally.wallAreas[finish] = (tally.wallAreas[finish] ?? 0) + area;
  else tally.bareWallArea += area;
  tally.skirting += skirting;
}

/** Which stretches (0–1 along the wall) of a partition's two sides a room edge already costs. */
type Covered = Map<InteriorWall, { a: [number, number][]; b: [number, number][] }>;

/** Marks the stretch of every partition an edge lies on as costed, on the side the room sees. */
function coverWalls(covered: Covered, walls: readonly InteriorWall[], edge: Segment, inside: Vec2): void {
  for (const wall of walls) {
    const segment = wallSegment(wall);
    const from = toSegment(segment, edge.a);
    const to = toSegment(segment, edge.b);
    // Both ends on the wall's line, and some of the edge on the wall itself.
    const length = Math.hypot(segment.b.x - segment.a.x, segment.b.z - segment.a.z);
    if (length === 0) continue;
    const off = (p: Vec2): number => Math.abs((p.x - segment.a.x) * (segment.b.z - segment.a.z) - (p.z - segment.a.z) * (segment.b.x - segment.a.x)) / length;
    if (off(edge.a) > EDGE_TOLERANCE || off(edge.b) > EDGE_TOLERANCE) continue;
    const lo = Math.max(0, Math.min(from.along, to.along));
    const hi = Math.min(1, Math.max(from.along, to.along));
    if (hi <= lo) continue;
    const entry = covered.get(wall) ?? { a: [], b: [] };
    entry[wallSideAt(wall, inside)].push([lo, hi]);
    covered.set(wall, entry);
  }
}

/** One room of a storey, measured. Areas in m², lengths in m. */
export interface RoomMeasure {
  floorIndex: number;
  /**
   * The room's place among its storey's rooms, from 1: names an unnamed room.
   * `LOOSE_WALLS` for the partitions that stand in no room of the storey.
   */
  number: number;
  /** The zone drawn over it, if any; a second room under the same zone is "Kitchen (2)". */
  zoneName: string | null;
  /** The only room of a storey without partitions. */
  wholeFloor: boolean;
  floorArea: number;
  floorMaterial: TakeoffMaterial;
  /** Net wall area per finish, openings taken off. */
  wallAreas: Readonly<Partial<Record<'paint' | 'wallTiles' | 'wallpaper', number>>>;
  /** Wall faces left as they are (brick, panelling, siding). */
  bareWallArea: number;
  skirting: number;
}

/** The "room" number of a storey's partitions that stand in none of its rooms. */
export const LOOSE_WALLS = -1;

/** The outside of one storey's outer walls. */
export interface FacadeMeasure {
  floorIndex: number;
  area: number;
  finish: FaceFinish;
}

/** Zone names made unique within a storey: the second room under "Kitchen" is "Kitchen (2)". */
function uniqueZoneNames(names: readonly (string | null)[]): (string | null)[] {
  // A later room may already be named "Kitchen (2)" by the player.
  const reserved = new Set(names);
  const seen = new Map<string, number>();
  return names.map((name) => {
    if (name === null) return null;
    let count = (seen.get(name) ?? 0) + 1;
    while (count > 1 && reserved.has(`${name} (${count})`)) count++;
    seen.set(name, count);
    return count === 1 ? name : `${name} (${count})`;
  });
}

/**
 * Every room of every storey, measured. Walls are taken at the storey's full
 * height, floor to ceiling: the estimate doesn't take off a ceiling void or
 * a cornice. A partition, or the part of one, that bounds no room (a stub, a
 * divider standing free, every partition past the room-detection cap) is
 * costed on both faces in the room it stands in, or on the storey.
 */
export function measureRooms(layout: RoomLayout): RoomMeasure[] {
  return layout.floors.flatMap((floor, floorIndex) => {
    const height = storeyHeight(floor);
    const keepOut = floorKeepOut(layout, floorIndex);
    // A stairwell's edge is a rail, not a wall: no paint, no skirting.
    const wells = keepOut.filter((rect) => rect.hole === true);
    const stairwells = wells.map(keepOutRing);
    const walls = floor.interiorWalls ?? [];
    const openings = floor.items.filter((item) => isOpening(item.type));
    const insidePattern: WallPattern = floor.wallPattern ?? 'solid';
    const rooms = storeyRooms(layout, floorIndex);
    const covered: Covered = new Map();
    const outline = footprintOutline(layout);
    const tallies = rooms.map((room): Tally => {
      const tally: Tally = { wallAreas: {}, bareWallArea: 0, skirting: 0 };
      const seen = new Set<string>();
      for (const ring of [room.outline, ...(room.holes ?? [])]) {
        for (const edge of ringEdges(ring)) {
          const length = Math.hypot(edge.b.x - edge.a.x, edge.b.z - edge.a.z);
          if (length < EDGE_TOLERANCE) continue;
          const mid = { x: (edge.a.x + edge.b.x) / 2, z: (edge.a.z + edge.b.z) / 2 };
          if (stairwells.some((well) => onRing(well, mid.x, mid.z, EDGE_TOLERANCE))) continue;
          const inside = insidePoint(room, edge);
          // The face's finish: a partition's own side, else the storey's (shell and porch walls).
          let pattern = insidePattern;
          // A half wall (#1178) is finished to its top.
          let faceHeight = height;
          if (!onFootprintEdge(layout, mid.x, mid.z, EDGE_TOLERANCE)) {
            coverWalls(covered, walls, edge, inside);
            const wall = walls.find((candidate) => toSegment(wallSegment(candidate), mid).distance <= EDGE_TOLERANCE);
            if (wall) pattern = wallSidePattern(wall, wallSideAt(wall, inside));
            if (wall) faceHeight = partitionHeight(wall, height);
          }
          const open = length - stripBesideWells(edge, inside, wells);
          if (open < EDGE_TOLERANCE) continue;
          // An opening counts once per room, on the first face it sits in.
          const onFace = openingsOnEdge(edge, openings, height).filter((opening) => !seen.has(opening.id));
          for (const opening of onFace) seen.add(opening.id);
          const net = Math.max(0, open * faceHeight - onFace.reduce((sum, opening) => sum + opening.area, 0));
          const doorWidth = onFace.filter((opening) => opening.door).reduce((sum, opening) => sum + opening.width, 0);
          addFace(tally, pattern, net, Math.max(0, open - doorWidth));
        }
      }
      return tally;
    });

    // What no room edge costed: both faces of stubs and free-standing partitions.
    const loose: Tally = { wallAreas: {}, bareWallArea: 0, skirting: 0 };
    for (const wall of walls) {
      const segment = wallSegment(wall);
      const length = Math.hypot(segment.b.x - segment.a.x, segment.b.z - segment.a.z);
      if (length < EDGE_TOLERANCE) continue;
      const normal = { x: -(segment.b.z - segment.a.z) / length, z: (segment.b.x - segment.a.x) / length };
      for (const side of ['a', 'b'] as const) {
        const towards = side === 'a' ? SIDE_PROBE : -SIDE_PROBE;
        for (const [lo, hi] of uncovered(covered.get(wall)?.[side] ?? [])) {
          const piece = (hi - lo) * length;
          if (piece < EDGE_TOLERANCE) continue;
          const at = (lo + hi) / 2;
          const probe = {
            x: segment.a.x + at * (segment.b.x - segment.a.x) + normal.x * towards,
            z: segment.a.z + at * (segment.b.z - segment.a.z) + normal.z * towards,
          };
          // Off the floor altogether (in the porch, a stairwell or beyond the walls): nothing to finish.
          if (!pointInRing(outline, probe.x, probe.z) || keepOut.some((rect) => pointInRing(keepOutRing(rect), probe.x, probe.z))) continue;
          const index = rooms.findIndex((room) => inRoom(room, probe));
          const gaps = openings.flatMap((item) => {
            if (!item.position) return [];
            const { distance, along } = toSegment(segment, item.position);
            if (distance > OPENING_REACH || along < lo || along > hi) return [];
            const width = Math.min(item.width, piece);
            return [{ area: width * fitOpeningToStorey(item, height).height, width: item.type === 'door' ? width : 0 }];
          });
          const net = Math.max(0, piece * partitionHeight(wall, height) - gaps.reduce((sum, gap) => sum + gap.area, 0));
          const skirting = Math.max(0, piece - gaps.reduce((sum, gap) => sum + gap.width, 0));
          addFace(tallies[index] ?? loose, wallSidePattern(wall, side), net, skirting);
        }
      }
    }

    const names = uniqueZoneNames(rooms.map((room) => zoneNameAt(floor, room)));
    const measures = rooms.map(
      (room, index): RoomMeasure => ({
        floorIndex,
        number: index + 1,
        zoneName: names[index] ?? null,
        wholeFloor: rooms.length === 1 && walls.length === 0,
        floorArea: room.area,
        floorMaterial: floorFinishMaterial(roomFloorPattern(floor, room)),
        ...tallies[index]!,
      })
    );
    if (loose.skirting > 0 || loose.bareWallArea > 0 || Object.keys(loose.wallAreas).length > 0) {
      measures.push({ floorIndex, number: LOOSE_WALLS, zoneName: null, wholeFloor: false, floorArea: 0, floorMaterial: 'plainFloor', ...loose });
    }
    return measures;
  });
}

/**
 * The outside of each storey's outer walls, net of the doors and windows in
 * them. A party wall (a neighbour against it) has no outside to finish. A
 * recessed entrance takes its mouth out of the front wall and adds the
 * porch's back and side walls, whose outside faces the porch.
 */
export function measureFacades(layout: RoomLayout): FacadeMeasure[] {
  const walls = shellWalls(layout);
  return layout.floors.map((floor, floorIndex) => {
    const height = storeyHeight(floor);
    const openings = floor.items.filter((item) => isOpening(item.type));
    const recess = entrancePlanOutline(layout, floorIndex);
    const faces: { edge: Segment; length: number }[] = [];
    for (const wall of walls) {
      if ((wall.side === 'west' || wall.side === 'east') && layout.neighbours?.[wall.side] === true) continue;
      const edge = { a: { x: wall.x1, z: wall.z1 }, b: { x: wall.x2, z: wall.z2 } };
      let length = Math.hypot(edge.b.x - edge.a.x, edge.b.z - edge.a.z);
      if (recess && wall.z1 === wall.z2 && Math.abs(wall.z1 - recess.frontZ) <= EDGE_TOLERANCE) {
        const mouth = Math.min(Math.max(wall.x1, wall.x2), recess.x1) - Math.max(Math.min(wall.x1, wall.x2), recess.x0);
        length -= Math.max(0, mouth);
      }
      faces.push({ edge, length });
    }
    if (recess) {
      const back = { a: { x: recess.x0, z: recess.backZ }, b: { x: recess.x1, z: recess.backZ } };
      const depth = Math.abs(recess.backZ - recess.frontZ);
      faces.push(
        { edge: back, length: recess.x1 - recess.x0 },
        { edge: { a: { x: recess.x0, z: recess.frontZ }, b: { x: recess.x0, z: recess.backZ } }, length: depth },
        { edge: { a: { x: recess.x1, z: recess.frontZ }, b: { x: recess.x1, z: recess.backZ } }, length: depth }
      );
    }
    // An opening counts once, on the first face it sits in.
    const seen = new Set<string>();
    let area = 0;
    for (const { edge, length } of faces) {
      const onFace = openingsOnEdge(edge, openings, height).filter((opening) => !seen.has(opening.id));
      for (const opening of onFace) seen.add(opening.id);
      area += Math.max(0, length * height - onFace.reduce((sum, opening) => sum + opening.area, 0));
    }
    return { floorIndex, area, finish: wallFinishMaterial(outsidePattern(floor)) };
  });
}

// --- Lines -----------------------------------------------------------------

/** What a line measures. */
export type TakeoffSurface = 'floor' | 'walls' | 'skirting' | 'outside';

/** One priced line: a material for one room (or one storey's outside walls). */
export interface TakeoffLine {
  floorIndex: number;
  /** The room's number on its storey; 0 for the outside walls. */
  roomNumber: number;
  zoneName: string | null;
  /**
   * On a line with no zone name, the names typed on its storey: its fallback
   * label ("Room 2") keeps clear of them. Absent when the storey has none.
   */
  typedNames?: readonly string[];
  wholeFloor: boolean;
  surface: TakeoffSurface;
  material: TakeoffMaterial;
  /** The measured amount: m² of floor or wall, m of skirting. */
  measured: number;
  /** What to buy, in the material's unit: litres of paint, m² with waste, m. */
  quantity: number;
  unit: TakeoffUnit;
  unitPrice: number;
  cost: number;
}

export interface Takeoff {
  rooms: RoomMeasure[];
  facades: FacadeMeasure[];
  lines: TakeoffLine[];
  total: number;
  rates: ResolvedRates;
}

/** Money to the cent. */
const cents = (value: number): number => Math.round(value * 100) / 100;

/** What to buy for a measured amount: litres for paint, the allowance on coverings. */
function quantityFor(material: TakeoffMaterial, measured: number, rates: ResolvedRates): number {
  if (material === 'paint') return (measured * rates.coats) / rates.coverage;
  if (WITH_WASTE.has(material)) return measured * (1 + rates.waste / 100);
  return measured;
}

/** The whole take-off of a house at its rates (or the defaults). */
export function houseTakeoff(layout: RoomLayout): Takeoff {
  const rates = resolveRates(layout.takeoff);
  const rooms = measureRooms(layout);
  const facades = measureFacades(layout);
  const lines: TakeoffLine[] = [];
  const add = (
    where: Pick<TakeoffLine, 'floorIndex' | 'roomNumber' | 'zoneName' | 'typedNames' | 'wholeFloor'>,
    surface: TakeoffSurface,
    material: TakeoffMaterial,
    measured: number
  ): void => {
    if (measured <= 0) return;
    const quantity = quantityFor(material, measured, rates);
    const unitPrice = rates.prices[material];
    lines.push({ ...where, surface, material, measured, quantity, unit: MATERIAL_UNIT[material], unitPrice, cost: cents(quantity * unitPrice) });
  };
  for (const floorIndex of layout.floors.keys()) {
    const storey = rooms.filter((entry) => entry.floorIndex === floorIndex);
    const names = storey.flatMap((entry) => (entry.zoneName === null ? [] : [entry.zoneName]));
    // A typed name wins over a fallback label that reads the same.
    const typed = names.length > 0 ? { typedNames: names } : {};
    for (const room of storey) {
      const where = { floorIndex, roomNumber: room.number, zoneName: room.zoneName, wholeFloor: room.wholeFloor, ...(room.zoneName === null ? typed : {}) };
      add(where, 'floor', room.floorMaterial, room.floorArea);
      for (const finish of ['paint', 'wallTiles', 'wallpaper'] as const) add(where, 'walls', finish, room.wallAreas[finish] ?? 0);
      add(where, 'skirting', 'skirting', room.skirting);
    }
    const facade = facades[floorIndex];
    if (facade?.finish) add({ floorIndex, roomNumber: 0, zoneName: null, wholeFloor: false, ...typed }, 'outside', facade.finish, facade.area);
  }
  return { rooms, facades, lines, total: cents(lines.reduce((sum, line) => sum + line.cost, 0)), rates };
}
