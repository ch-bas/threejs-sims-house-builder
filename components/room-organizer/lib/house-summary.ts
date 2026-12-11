/**
 * The house as structured text (#1182): what a screen-reader user hears in
 * place of the canvas. Storeys, their rooms with sizes, the doors and windows
 * of each room and the furniture in it, grouped by name.
 *
 * Rooms are the rooms its walls make (`floorRooms`), each named after the
 * zone over it (as Statistics names them) or numbered; a storey with no
 * partitions is read by its zones when it has some, else as one room. A piece of
 * furniture belongs to the first room holding its centre; a door or window
 * counts for every room on either side of it. What stands in the house but
 * in no room is "elsewhere on this storey"; what stands outside the walls is
 * "outside". Names come through `itemLabel`; lengths are formatted by the
 * dialog, so this stays pure (no React, no Three.js).
 */
import { floorKeepOut } from './floor-keep-out';
import { footprintOutline, isInsideBuilding } from './footprint';
import { itemLabel } from './i18n/names';
import { isOpening } from './opening-snap';
import { floorRooms, ringArea } from './room-detect';
import { ENTRANCE_WALL_ID } from './street';
import { regionShape, zoneArea, zoneContains, type ZoneShape } from './zones';
import type { FurnitureItem, RoomLayout } from './types';

/** How far either side of a door or window's face its rooms are looked for, past half its depth (m). */
const OPENING_REACH = 0.25;

/** Furniture of one name: "Dining chair", 4. */
export interface SummaryItemGroup {
  label: string;
  count: number;
}

export interface SummaryRoom {
  /** The zone's name as typed; null for a room the walls make, which the dialog numbers (`number`). */
  name: string | null;
  number: number;
  /** Floor area in m², less the porch and stairwells. */
  area: number;
  /** Width × depth in m, for a plain rectangle only. */
  size: { width: number; depth: number } | null;
  doors: number;
  windows: number;
  items: SummaryItemGroup[];
}

export interface SummaryStorey {
  /** The floor as stored: the dialog shows it through `floorLabel`. */
  floor: { name: string };
  rooms: SummaryRoom[];
  /** Inside the walls, in no room. */
  elsewhere: SummaryItemGroup[];
  /** Outside the walls: the garden, a balcony. */
  outside: SummaryItemGroup[];
  doors: number;
  windows: number;
  /** Furniture (doors and windows not counted). */
  items: number;
}

export interface HouseSummary {
  /** The full rectangle the house stands in (m). */
  width: number;
  depth: number;
  /** The footprint's own floor area (m²): less a cut corner. */
  area: number;
  /** A corner is cut (`layout.cutout`): the footprint is an L. */
  lShaped: boolean;
  storeys: SummaryStorey[];
  rooms: number;
  doors: number;
  windows: number;
  items: number;
}

interface RoomSlot {
  shape: ZoneShape;
  room: SummaryRoom;
  items: FurnitureItem[];
}

/** One line per name, by count then name, in the current language. */
export function groupItems(items: readonly FurnitureItem[]): SummaryItemGroup[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    const label = itemLabel(item);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** The two points just in front of and just behind a door or window: one in each room it joins. */
export function openingSides(item: FurnitureItem): Array<{ x: number; z: number }> {
  if (!item.position) return [];
  const rotation = item.rotation ?? 0;
  // The item faces its local +Z: world direction (sin r, cos r).
  const reach = item.depth / 2 + OPENING_REACH;
  const dx = Math.sin(rotation) * reach;
  const dz = Math.cos(rotation) * reach;
  return [
    { x: item.position.x + dx, z: item.position.z + dz },
    { x: item.position.x - dx, z: item.position.z - dz },
  ];
}

/** A zone's name as typed; null for a blank one, which is numbered. */
function shownZoneName(zone: { name: string }): string | null {
  const name = zone.name.trim();
  return name.length > 0 ? name : null;
}

function storeySummary(layout: RoomLayout, floorIndex: number): SummaryStorey {
  const floor = layout.floors[floorIndex]!;
  const keepOut = floorKeepOut(layout, floorIndex);
  const zones = floor.zones ?? [];
  // Partitions close rooms, each named after the zone over it as Statistics
  // names them; an open plan is read by its zones, else as one room.
  const partitioned = (floor.interiorWalls ?? []).some((wall) => wall.id !== ENTRANCE_WALL_ID);
  const slots: RoomSlot[] =
    !partitioned && zones.length > 0
      ? zones.map((zone, index) => ({
          shape: zone,
          items: [],
          room: {
            name: shownZoneName(zone),
            number: index + 1,
            area: zoneArea(zone, keepOut),
            size: zone.outline ? null : { width: zone.w, depth: zone.d },
            doors: 0,
            windows: 0,
            items: [],
          },
        }))
      : floorRooms(layout, floorIndex).map((detected, index) => {
          const shape = regionShape(detected);
          const rectangle = detected.outline.length === 4 && !detected.holes?.length;
          const xs = detected.outline.map((point) => point.x);
          const zs = detected.outline.map((point) => point.z);
          const zone = zones.find((candidate) => zoneContains(candidate, detected.anchor.x, detected.anchor.z));
          return {
            shape,
            items: [],
            room: {
              name: zone ? shownZoneName(zone) : null,
              number: index + 1,
              area: detected.area,
              size: rectangle ? { width: Math.max(...xs) - Math.min(...xs), depth: Math.max(...zs) - Math.min(...zs) } : null,
              doors: 0,
              windows: 0,
              items: [],
            },
          };
        });

  const elsewhere: FurnitureItem[] = [];
  const outside: FurnitureItem[] = [];
  let doors = 0;
  let windows = 0;
  let items = 0;
  for (const item of floor.items) {
    if (!item.position) continue;
    if (isOpening(item.type)) {
      const door = item.type === 'door';
      if (door) doors++;
      else windows++;
      const sides = openingSides(item);
      for (const slot of slots) {
        if (!sides.some((point) => zoneContains(slot.shape, point.x, point.z))) continue;
        if (door) slot.room.doors++;
        else slot.room.windows++;
      }
      continue;
    }
    items++;
    const { x, z } = item.position;
    const slot = slots.find((candidate) => zoneContains(candidate.shape, x, z));
    if (slot) slot.items.push(item);
    else if (isInsideBuilding(layout, x, z)) elsewhere.push(item);
    else outside.push(item);
  }

  // A bare storey (no zones, no walls, nothing placed) is no room yet, only empty.
  const bare = zones.length === 0 && (floor.interiorWalls ?? []).length === 0 && items === 0 && doors === 0 && windows === 0;
  return {
    floor: { name: floor.name },
    rooms: bare ? [] : slots.map((slot) => ({ ...slot.room, items: groupItems(slot.items) })),
    elsewhere: groupItems(elsewhere),
    outside: groupItems(outside),
    doors,
    windows,
    items,
  };
}

/** The whole house, storey by storey, ground first. */
export function houseSummary(layout: RoomLayout): HouseSummary {
  const storeys = layout.floors.map((_, index) => storeySummary(layout, index));
  return {
    width: layout.width,
    depth: layout.height,
    area: ringArea(footprintOutline(layout)),
    lShaped: layout.cutout !== undefined,
    storeys,
    rooms: storeys.reduce((sum, storey) => sum + storey.rooms.length, 0),
    doors: storeys.reduce((sum, storey) => sum + storey.doors, 0),
    windows: storeys.reduce((sum, storey) => sum + storey.windows, 0),
    items: storeys.reduce((sum, storey) => sum + storey.items, 0),
  };
}
