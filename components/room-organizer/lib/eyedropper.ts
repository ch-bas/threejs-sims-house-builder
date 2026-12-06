import { outsideColor } from './facade';
import { isInsideBuilding, shellWalls, type FootprintBuilding } from './footprint';
import { INTERIOR_WALL_THICKNESS } from './opening-snap';
import { wallSideAt, wallSideColor, type WallSide } from './wall-sides';
import { hasFloorFinish, zoneContains } from './zones';
import type { FloorLayout, InteriorWall, RoomLayout, Vec2, WallId } from './types';

/**
 * The colour eyedropper (#1116): what a tap on the house picks up. The 3D
 * scene finds what was hit by its raycast (three/eyedropper-pick.ts) and the
 * plan by a hit test, never by reading pixels: the colour is the one the
 * house stores for that surface, whatever light or pattern shows it.
 */
export type SampleTarget =
  | { kind: 'item'; itemId: string }
  /** A partition's face: side 'a' or 'b' (lib/wall-sides). */
  | { kind: 'partition'; wallId: string; side: WallSide }
  /** An outer wall, from inside the rooms or from outdoors. */
  | { kind: 'shell'; side: WallId; outside: boolean }
  /** The floor at a point: a zone's own finish shows there (#720). */
  | { kind: 'floor'; at: Vec2 };

/**
 * The floor colour shown at a point: the topmost zone there with a finish
 * of its own (later zones are laid over earlier ones, as `zoneFloorPatches`
 * paints them), a pattern-only zone in the storey's colour; else the storey's.
 */
export function floorColourAt(floor: Pick<FloorLayout, 'zones' | 'floorColor'>, at: Vec2): string {
  const zones = floor.zones ?? [];
  for (let index = zones.length - 1; index >= 0; index -= 1) {
    const zone = zones[index]!;
    if (hasFloorFinish(zone) && zoneContains(zone, at.x, at.z)) return zone.floorColor || floor.floorColor;
  }
  return floor.floorColor;
}

/**
 * The colour stored for `target` on storey `floorIndex`; an item is looked
 * for there first, then on every storey (a ghosted storey's item). Null when
 * the house no longer has it.
 */
export function sampledColour(layout: Pick<RoomLayout, 'floors'>, floorIndex: number, target: SampleTarget): string | null {
  const floor: FloorLayout | undefined = layout.floors[floorIndex];
  switch (target.kind) {
    case 'item': {
      const item =
        floor?.items.find((candidate) => candidate.id === target.itemId) ??
        layout.floors.flatMap((other) => other.items).find((candidate) => candidate.id === target.itemId);
      return item ? normalColour(item.color) : null;
    }
    case 'partition': {
      const wall = floor?.interiorWalls?.find((candidate) => candidate.id === target.wallId);
      return wall ? normalColour(wallSideColor(wall, target.side)) : null;
    }
    case 'shell':
      if (!floor) return null;
      // Inside, a side wears its room colour; outside, the facade's (which falls back to it).
      return normalColour(target.outside ? outsideColor(floor, target.side) : (floor.wallColors?.[target.side] ?? outsideColor({}, target.side)));
    case 'floor':
      return floor ? normalColour(floorColourAt(floor, target.at)) : null;
  }
}

/** A stored colour as the colour input wants it: `#rrggbb`, lower case; null for anything else. */
export function normalColour(colour: string): string | null {
  const value = colour.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(value)) return value;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(value);
  return short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : null;
}

/** How far from its centre line the plan counts a tap as on an outer wall (m): half its drawn thickness. */
const SHELL_WALL_REACH = 0.12;

function segmentDistance(p: Vec2, x1: number, z1: number, x2: number, z2: number): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length2 = dx * dx + dz * dz;
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - x1) * dx + (p.z - z1) * dz) / length2));
  return Math.hypot(p.x - (x1 + dx * t), p.z - (z1 + dz * t));
}

/**
 * What a tap on the plan at `point` picks, apart from the items (the plan's
 * own item hit test goes first): a partition's face, an outer wall, or the
 * floor inside the house. `slop` (m) widens the walls for a finger. Null
 * outdoors, where the plan stores no colour.
 */
export function planSampleTarget(
  floor: Pick<FloorLayout, 'interiorWalls'>,
  building: FootprintBuilding,
  point: Vec2,
  slop = 0
): SampleTarget | null {
  let best: { distance: number; target: SampleTarget } | null = null;
  for (const wall of floor.interiorWalls ?? []) {
    const distance = segmentDistance(point, wall.x1, wall.z1, wall.x2, wall.z2);
    if (distance > INTERIOR_WALL_THICKNESS / 2 + slop || (best && best.distance <= distance)) continue;
    best = { distance, target: { kind: 'partition', wallId: wall.id, side: wallSideAt(wall, point) } };
  }
  const inside = isInsideBuilding(building, point.x, point.z);
  for (const wall of shellWalls(building)) {
    const distance = segmentDistance(point, wall.x1, wall.z1, wall.x2, wall.z2);
    if (distance > SHELL_WALL_REACH + slop || (best && best.distance <= distance)) continue;
    best = { distance, target: { kind: 'shell', side: wall.side, outside: !inside } };
  }
  if (best) return best.target;
  return inside ? { kind: 'floor', at: point } : null;
}

/**
 * What the 3D raycast hit (three/eyedropper-pick.ts): a piece by id, or a
 * wall or floor with the storey it was built for and, for a wall, a point a
 * little off the face that was hit, on the viewer's side, and that face's
 * normal across the ground (x, z; near zero on a top).
 */
export type ScenePick =
  | { kind: 'item'; itemId: string }
  | { kind: 'partition'; wallId: string; probe: Vec2; normal: Vec2; storey: number | null }
  | { kind: 'shell'; side: WallId; probe: Vec2; storey: number | null }
  | { kind: 'floor'; at: Vec2; storey: number | null };

/** The storey a scene pick belongs to: its own, or the active one. */
export function pickStorey(pick: ScenePick, activeFloorIndex: number): number {
  return pick.kind === 'item' || pick.storey === null ? activeFloorIndex : pick.storey;
}

/**
 * The side a partition's face shows: a long face by where it looks; its top
 * and ends wear side 'a', as three/interior-walls.ts paints them.
 */
function partitionFaceSide(wall: InteriorWall, pick: { probe: Vec2; normal: Vec2 }): WallSide {
  const length = Math.hypot(wall.x2 - wall.x1, wall.z2 - wall.z1);
  if (length === 0) return 'a';
  // Across the wall: the normal against the wall's own normal (−dz, dx).
  const across = Math.abs((-(wall.z2 - wall.z1) * pick.normal.x + (wall.x2 - wall.x1) * pick.normal.z) / length);
  return across > 0.7 ? wallSideAt(wall, pick.probe) : 'a';
}

/** The surface a scene pick stands for: the partition face or the outer wall's side the viewer looked at. */
export function sceneSampleTarget(
  pick: ScenePick,
  floor: Pick<FloorLayout, 'interiorWalls'> | undefined,
  building: FootprintBuilding
): SampleTarget | null {
  switch (pick.kind) {
    case 'item':
      return { kind: 'item', itemId: pick.itemId };
    case 'partition': {
      const wall = floor?.interiorWalls?.find((candidate) => candidate.id === pick.wallId);
      return wall ? { kind: 'partition', wallId: wall.id, side: partitionFaceSide(wall, pick) } : null;
    }
    case 'shell':
      return { kind: 'shell', side: pick.side, outside: !isInsideBuilding(building, pick.probe.x, pick.probe.z) };
    case 'floor':
      return { kind: 'floor', at: pick.at };
  }
}
