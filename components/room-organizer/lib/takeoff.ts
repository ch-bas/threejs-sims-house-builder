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
import { isOpening } from './opening-snap';
import { detectRooms, floorRooms, hasTooManyWalls, keepOutRing, onRing, pointInRing, type DetectedRoom } from './room-detect';
import { fitOpeningToStorey, storeyHeight } from './storeys';
import { wallSideAt, wallSidePattern } from './wall-sides';
import { zoneContains } from './zones';
import type { FloorLayout, FloorPattern, FurnitureItem, InteriorWall, RoomLayout, Vec2, WallPattern } from './types';

// --- Rates -----------------------------------------------------------------

/** What a line is bought as. Each has one price unit: per litre, per m² or per metre. */
export type TakeoffMaterial =
  | 'paint'
  | 'wallTiles'
  | 'wallpaper'
  | 'floorTiles'
  | 'woodFloor'
  | 'carpet'
  | 'concrete'
  | 'plainFloor'
  | 'skirting';

export const TAKEOFF_MATERIALS: readonly TakeoffMaterial[] = [
  'paint',
  'wallTiles',
  'wallpaper',
  'floorTiles',
  'woodFloor',
  'carpet',
  'concrete',
  'plainFloor',
  'skirting',
];

export type TakeoffUnit = 'L' | 'm2' | 'm';

/** The unit a material is counted and priced in. */
export const MATERIAL_UNIT: Readonly<Record<TakeoffMaterial, TakeoffUnit>> = {
  paint: 'L',
  wallTiles: 'm2',
  wallpaper: 'm2',
  floorTiles: 'm2',
  woodFloor: 'm2',
  carpet: 'm2',
  concrete: 'm2',
  plainFloor: 'm2',
  skirting: 'm',
};

/** Materials bought by the square metre with a cutting allowance on top. */
const WITH_WASTE: ReadonlySet<TakeoffMaterial> = new Set(['wallTiles', 'wallpaper', 'floorTiles', 'woodFloor', 'carpet', 'plainFloor']);

/** The house's own rates (`RoomLayout.takeoff`); a field left out takes the default. */
export interface TakeoffRates {
  /** Square metres one litre of paint covers, one coat. */
  coverage?: number;
  coats?: number;
  /** Cutting allowance on tiles and coverings, in per cent. */
  waste?: number;
  /** Unit prices, per the material's unit. */
  prices?: Partial<Record<TakeoffMaterial, number>>;
}

export interface ResolvedRates {
  coverage: number;
  coats: number;
  waste: number;
  prices: Readonly<Record<TakeoffMaterial, number>>;
}

export const DEFAULT_RATES: ResolvedRates = {
  coverage: 10,
  coats: 2,
  waste: 10,
  prices: {
    paint: 12,
    wallTiles: 35,
    wallpaper: 15,
    floorTiles: 30,
    woodFloor: 45,
    carpet: 25,
    concrete: 20,
    plainFloor: 18,
    skirting: 8,
  },
};

/** The bounds a rate may take: anything outside is clamped on input and refused on load. */
export const RATE_LIMITS = {
  coverage: { min: 1, max: 30 },
  coats: { min: 1, max: 5 },
  waste: { min: 0, max: 50 },
  price: { min: 0, max: 100_000 },
} as const;

export function resolveRates(rates: TakeoffRates | undefined): ResolvedRates {
  return {
    coverage: rates?.coverage ?? DEFAULT_RATES.coverage,
    coats: rates?.coats ?? DEFAULT_RATES.coats,
    waste: rates?.waste ?? DEFAULT_RATES.waste,
    prices: { ...DEFAULT_RATES.prices, ...rates?.prices },
  };
}

function inRange(value: unknown, limits: { min: number; max: number }): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= limits.min && value <= limits.max;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Stored rates as this version reads them, for `parseStoredLayout`: a field
 * out of range or of the wrong kind is dropped (its default stands in), an
 * unknown one ignored. Undefined when nothing is left, so the house loads
 * without the key.
 */
export function repairTakeoffRates(value: unknown): TakeoffRates | undefined {
  if (!isPlainObject(value)) return undefined;
  const prices: Partial<Record<TakeoffMaterial, number>> = {};
  if (isPlainObject(value.prices)) {
    for (const material of TAKEOFF_MATERIALS) {
      const price = Object.hasOwn(value.prices, material) ? value.prices[material] : undefined;
      if (inRange(price, RATE_LIMITS.price)) prices[material] = price;
    }
  }
  const rates: TakeoffRates = {
    ...(inRange(value.coverage, RATE_LIMITS.coverage) ? { coverage: value.coverage } : {}),
    ...(inRange(value.coats, RATE_LIMITS.coats) && Number.isInteger(value.coats) ? { coats: value.coats } : {}),
    ...(inRange(value.waste, RATE_LIMITS.waste) ? { waste: value.waste } : {}),
    ...(Object.keys(prices).length > 0 ? { prices } : {}),
  };
  return Object.keys(rates).length > 0 ? rates : undefined;
}

/** A rate edit: a number sets the field, null hands it back to the default. */
export interface TakeoffRatesEdit {
  coverage?: number | null;
  coats?: number | null;
  waste?: number | null;
  prices?: Partial<Record<TakeoffMaterial, number | null>>;
}

function sameRates(a: TakeoffRates | undefined, b: TakeoffRates | undefined): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/**
 * The layout with an edit to its rates applied, for the reducer: clamped
 * into range, a field equal to the default stored as nothing, and the same
 * object when nothing changes (no undo step, no autosave).
 */
export function withTakeoffRates(layout: RoomLayout, edit: TakeoffRatesEdit | null): RoomLayout {
  if (edit === null) {
    if (layout.takeoff === undefined) return layout;
    const { takeoff: _dropped, ...rest } = layout;
    return rest;
  }
  const current = layout.takeoff ?? {};
  const clamp = (value: number, limits: { min: number; max: number }): number => Math.min(limits.max, Math.max(limits.min, value));
  const field = (
    key: 'coverage' | 'coats' | 'waste',
    given: number | null | undefined,
    limits: { min: number; max: number }
  ): number | undefined => {
    if (given === undefined) return current[key];
    if (given === null || !Number.isFinite(given)) return undefined;
    const value = key === 'coats' ? Math.round(clamp(given, limits)) : clamp(given, limits);
    return value === DEFAULT_RATES[key] ? undefined : value;
  };
  const prices: Partial<Record<TakeoffMaterial, number>> = { ...current.prices };
  for (const material of TAKEOFF_MATERIALS) {
    if (!edit.prices || !Object.hasOwn(edit.prices, material)) continue;
    const given = edit.prices[material];
    if (given === null || given === undefined || !Number.isFinite(given)) {
      delete prices[material];
      continue;
    }
    const price = Math.round(clamp(given, RATE_LIMITS.price) * 100) / 100;
    if (price === DEFAULT_RATES.prices[material]) delete prices[material];
    else prices[material] = price;
  }
  const coverage = field('coverage', edit.coverage, RATE_LIMITS.coverage);
  const coats = field('coats', edit.coats, RATE_LIMITS.coats);
  const waste = field('waste', edit.waste, RATE_LIMITS.waste);
  const next: TakeoffRates = {
    ...(coverage !== undefined ? { coverage } : {}),
    ...(coats !== undefined ? { coats } : {}),
    ...(waste !== undefined ? { waste } : {}),
    ...(Object.keys(prices).length > 0 ? { prices } : {}),
  };
  const empty = Object.keys(next).length === 0;
  if (sameRates(empty ? undefined : next, layout.takeoff)) return layout;
  if (empty) {
    const { takeoff: _dropped, ...rest } = layout;
    return rest;
  }
  return { ...layout, takeoff: next };
}

// --- Measuring ---------------------------------------------------------------

/** How far an opening's centre may sit from a wall face's line and still be in it (m). */
const OPENING_REACH = 0.25;
/** Two points this close lie on the same line (m). */
const EDGE_TOLERANCE = 0.02;
/** How far into a room the side of a partition is tested from (m). */
const SIDE_PROBE = 0.05;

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
  const left = { x: mid.x + nx * SIDE_PROBE, z: mid.z + nz * SIDE_PROBE };
  return inRoom(room, left) ? left : { x: mid.x - nx * SIDE_PROBE, z: mid.z - nz * SIDE_PROBE };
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

/** One room of a storey, measured. Areas in m², lengths in m. */
export interface RoomMeasure {
  floorIndex: number;
  /** The room's place among its storey's rooms, from 1: names an unnamed room. */
  number: number;
  /** The zone drawn over it, if any. */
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

/** The outside of one storey's outer walls. */
export interface FacadeMeasure {
  floorIndex: number;
  area: number;
  finish: FaceFinish;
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

/** Every room of every storey, measured. */
export function measureRooms(layout: RoomLayout): RoomMeasure[] {
  return layout.floors.flatMap((floor, floorIndex) => {
    const height = storeyHeight(floor);
    const keepOut = floorKeepOut(layout, floorIndex);
    // A stairwell's edge is a rail, not a wall: no paint, no skirting.
    const stairwells = keepOut.filter((rect) => rect.hole === true).map(keepOutRing);
    const walls = floor.interiorWalls ?? [];
    const openings = floor.items.filter((item) => isOpening(item.type));
    const insidePattern: WallPattern = floor.wallPattern ?? 'solid';
    const rooms = storeyRooms(layout, floorIndex);
    return rooms.map((room, index): RoomMeasure => {
      const wallAreas: Partial<Record<'paint' | 'wallTiles' | 'wallpaper', number>> = {};
      let bareWallArea = 0;
      let skirting = 0;
      const seen = new Set<string>();
      for (const ring of [room.outline, ...(room.holes ?? [])]) {
        for (const edge of ringEdges(ring)) {
          const length = Math.hypot(edge.b.x - edge.a.x, edge.b.z - edge.a.z);
          if (length < EDGE_TOLERANCE) continue;
          const mid = { x: (edge.a.x + edge.b.x) / 2, z: (edge.a.z + edge.b.z) / 2 };
          if (stairwells.some((well) => onRing(well, mid.x, mid.z, EDGE_TOLERANCE))) continue;
          // The face's finish: a partition's own side, else the storey's (shell and porch walls).
          let pattern = insidePattern;
          if (!onFootprintEdge(layout, mid.x, mid.z, EDGE_TOLERANCE)) {
            const wall = walls.find((candidate) => toSegment(wallSegment(candidate), mid).distance <= EDGE_TOLERANCE);
            if (wall) pattern = wallSidePattern(wall, wallSideAt(wall, insidePoint(room, edge)));
          }
          // An opening counts once per room, on the first face it sits in.
          const onFace = openingsOnEdge(edge, openings, height).filter((opening) => !seen.has(opening.id));
          for (const opening of onFace) seen.add(opening.id);
          const net = Math.max(0, length * height - onFace.reduce((sum, opening) => sum + opening.area, 0));
          const finish = wallFinishMaterial(pattern);
          if (finish) wallAreas[finish] = (wallAreas[finish] ?? 0) + net;
          else bareWallArea += net;
          const doorWidth = onFace.filter((opening) => opening.door).reduce((sum, opening) => sum + opening.width, 0);
          skirting += Math.max(0, length - doorWidth);
        }
      }
      return {
        floorIndex,
        number: index + 1,
        zoneName: zoneNameAt(floor, room),
        wholeFloor: rooms.length === 1 && walls.length === 0,
        floorArea: room.area,
        floorMaterial: floorFinishMaterial(roomFloorPattern(floor, room)),
        wallAreas,
        bareWallArea,
        skirting,
      };
    });
  });
}

/**
 * The outside of each storey's outer walls, net of the doors and windows in
 * them. A party wall (a neighbour against it) has no outside to finish.
 */
export function measureFacades(layout: RoomLayout): FacadeMeasure[] {
  const walls = shellWalls(layout);
  return layout.floors.map((floor, floorIndex) => {
    const height = storeyHeight(floor);
    const openings = floor.items.filter((item) => isOpening(item.type));
    let area = 0;
    for (const wall of walls) {
      if ((wall.side === 'west' || wall.side === 'east') && layout.neighbours?.[wall.side] === true) continue;
      const edge = { a: { x: wall.x1, z: wall.z1 }, b: { x: wall.x2, z: wall.z2 } };
      const length = Math.hypot(edge.b.x - edge.a.x, edge.b.z - edge.a.z);
      const gaps = openingsOnEdge(edge, openings, height).reduce((sum, opening) => sum + opening.area, 0);
      area += Math.max(0, length * height - gaps);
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
    where: Pick<TakeoffLine, 'floorIndex' | 'roomNumber' | 'zoneName' | 'wholeFloor'>,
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
    for (const room of rooms.filter((entry) => entry.floorIndex === floorIndex)) {
      const where = { floorIndex, roomNumber: room.number, zoneName: room.zoneName, wholeFloor: room.wholeFloor };
      add(where, 'floor', room.floorMaterial, room.floorArea);
      for (const finish of ['paint', 'wallTiles', 'wallpaper'] as const) add(where, 'walls', finish, room.wallAreas[finish] ?? 0);
      add(where, 'skirting', 'skirting', room.skirting);
    }
    const facade = facades[floorIndex];
    if (facade?.finish) add({ floorIndex, roomNumber: 0, zoneName: null, wholeFloor: false }, 'outside', facade.finish, facade.area);
  }
  return { rooms, facades, lines, total: cents(lines.reduce((sum, line) => sum + line.cost, 0)), rates };
}
