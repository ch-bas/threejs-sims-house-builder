/**
 * The room-by-room checklist and shopping list (#1127): every item the
 * house holds, grouped by the room it stands in, with its price, a "bought"
 * tick and a note.
 *
 * The ticks and notes are not the house's: they live under their own key,
 * per house id, so ticking a lamp is no undo step, no autosave and no
 * restore point, and a share link never carries them. Copies of a house
 * share an id, and so share a list. A shared house being toured writes
 * nothing (the panel keeps its ticks for the page only).
 *
 * Money is the house's catalogue prices through `formatMoney`; it has
 * nothing to do with the game's funds.
 */

import { isInsideBuilding } from './footprint';
import { formatMoney } from './format';
import { escapeHtml } from './html-escape';
import { t } from './i18n';
import { floorLabel, itemLabel, shownHouseName } from './i18n/names';
import { isWallMounted } from './opening-snap';
import { floorRooms } from './room-detect';
import { ENTRANCE_DOOR_ID } from './street';
import { roomAt, zoneContains } from './zones';
import type { HouseMarks } from './shopping-marks';
import type { FurnitureItem, RoomLayout } from './types';

// --- Grouping ------------------------------------------------------------------

/** Where an item stands, for the list. */
export type ShoppingPlace =
  | { kind: 'zone'; floorIndex: number; zoneId: string; name: string }
  | { kind: 'room'; floorIndex: number; number: number }
  /** The storey itself: doors and windows, and what stands in no room. */
  | { kind: 'floor'; floorIndex: number }
  | { kind: 'garden' }
  | { kind: 'unplaced' };

export interface ShoppingEntry {
  item: FurnitureItem;
  floorIndex: number;
  price: number;
  bought: boolean;
  note: string;
}

export interface ShoppingGroup {
  key: string;
  place: ShoppingPlace;
  entries: ShoppingEntry[];
}

function placeKey(place: ShoppingPlace): string {
  switch (place.kind) {
    case 'zone':
      return `zone:${place.floorIndex}:${place.zoneId}`;
    case 'room':
      return `room:${place.floorIndex}:${place.number}`;
    case 'floor':
      return `floor:${place.floorIndex}`;
    case 'garden':
      return 'garden';
    case 'unplaced':
      return 'unplaced';
  }
}

/** Sort rank: storey by storey, zones and rooms, the storey's own; then the garden, then what isn't placed. */
function placeRank(place: ShoppingPlace): number {
  switch (place.kind) {
    case 'zone':
    case 'room':
      return place.floorIndex * 3;
    case 'floor':
      return place.floorIndex * 3 + 1;
    case 'garden':
      return 1e6;
    case 'unplaced':
      return 1e6 + 1;
  }
}

/** Every item but the porch door (structure, #382), grouped by where it stands. */
export function shoppingGroups(layout: RoomLayout, marks: HouseMarks): ShoppingGroup[] {
  const groups = new Map<string, ShoppingGroup>();
  layout.floors.forEach((floor, floorIndex) => {
    // A storey without partitions is one room: its zones, else the storey, name its places.
    const partitioned = (floor.interiorWalls ?? []).length > 0;
    const rooms = partitioned ? floorRooms(layout, floorIndex) : [];
    for (const item of floor.items) {
      if (item.id === ENTRANCE_DOOR_ID) continue;
      const position = item.position;
      let place: ShoppingPlace;
      if (!position) place = { kind: 'unplaced' };
      else if (isWallMounted(item.type)) place = { kind: 'floor', floorIndex };
      else if (!isInsideBuilding(layout, position.x, position.z)) place = { kind: 'garden' };
      else {
        const zone = floor.zones?.find((candidate) => zoneContains(candidate, position.x, position.z));
        const room = zone ? null : roomAt(rooms, position.x, position.z);
        place = zone
          ? { kind: 'zone', floorIndex, zoneId: zone.id, name: zone.name }
          : room
            ? { kind: 'room', floorIndex, number: rooms.indexOf(room) + 1 }
            : { kind: 'floor', floorIndex };
      }
      const key = placeKey(place);
      const group = groups.get(key) ?? { key, place, entries: [] };
      const mark = Object.hasOwn(marks, item.id) ? marks[item.id] : undefined;
      group.entries.push({ item, floorIndex, price: item.price ?? 0, bought: mark?.bought === true, note: mark?.note ?? '' });
      groups.set(key, group);
    }
  });
  return [...groups.values()].sort((a, b) => placeRank(a.place) - placeRank(b.place));
}

export interface ShoppingTotals {
  total: number;
  bought: number;
  left: number;
}

export function shoppingTotals(groups: readonly ShoppingGroup[]): ShoppingTotals {
  let total = 0;
  let bought = 0;
  for (const entry of groups.flatMap((group) => group.entries)) {
    total += entry.price;
    if (entry.bought) bought += entry.price;
  }
  return { total, bought, left: total - bought };
}

/** A group's heading in the shown language, the storey added once the house has several. */
export function placeLabel(place: ShoppingPlace, layout: Pick<RoomLayout, 'floors'>): string {
  const storey = (floorIndex: number): string => floorLabel(layout.floors[floorIndex] ?? { name: '' });
  const several = layout.floors.length > 1;
  const withStorey = (name: string, floorIndex: number): string => (several ? `${name} · ${storey(floorIndex)}` : name);
  switch (place.kind) {
    case 'zone':
      return withStorey(place.name, place.floorIndex);
    case 'room':
      return withStorey(t('takeoff.roomNumber', { number: place.number }), place.floorIndex);
    case 'floor':
      return storey(place.floorIndex);
    case 'garden':
      return t('takeoff.garden');
    case 'unplaced':
      return t('takeoff.notPlaced');
  }
}

function totalsLine(groups: readonly ShoppingGroup[]): string {
  const totals = shoppingTotals(groups);
  return t('takeoff.shoppingTotals', { total: formatMoney(totals.total), bought: formatMoney(totals.bought), left: formatMoney(totals.left) });
}

/** The list as plain text, to paste into a message: one block per room, a tick box per item. */
export function shoppingText(layout: RoomLayout, groups: readonly ShoppingGroup[]): string {
  const house = shownHouseName(layout.name, layout.commission, layout.challenge);
  const blocks = groups.map((group) => {
    const lines = group.entries.map((entry) => {
      const parts = [`${entry.bought ? '[x]' : '[ ]'} ${itemLabel(entry.item)}`, formatMoney(entry.price)];
      if (entry.note !== '') parts.push(entry.note);
      return parts.join(' — ');
    });
    return [placeLabel(group.place, layout), ...lines].join('\n');
  });
  return [t('takeoff.listTitle', { house }), totalsLine(groups), ...blocks].join('\n\n') + '\n';
}

/** The list as a printable page: a table per room with a box to tick, the price and the note. */
export function shoppingSheetBody(layout: RoomLayout, groups: readonly ShoppingGroup[]): { title: string; body: string } {
  const house = shownHouseName(layout.name, layout.commission, layout.challenge);
  const title = t('takeoff.listTitle', { house });
  const head = `<tr><th style="width:9%">${escapeHtml(t('takeoff.colBought'))}</th><th>${escapeHtml(t('takeoff.colItem'))}</th><th class="n" style="width:16%">${escapeHtml(
    t('takeoff.colPrice')
  )}</th><th style="width:35%">${escapeHtml(t('takeoff.colNote'))}</th></tr>`;
  const tables = groups.map((group) => {
    const rows = group.entries
      .map(
        (entry) =>
          `<tr><td>${entry.bought ? '☑' : '☐'}</td><td>${escapeHtml(itemLabel(entry.item))}</td><td class="n">${escapeHtml(formatMoney(entry.price))}</td><td>${escapeHtml(entry.note)}</td></tr>`
      )
      .join('');
    return `<h2>${escapeHtml(placeLabel(group.place, layout))}</h2><table><thead>${head}</thead><tbody>${rows}</tbody></table>`;
  });
  const body = `<h1>${escapeHtml(title)}</h1><p>${escapeHtml(totalsLine(groups))}</p>${tables.join('\n')}`;
  return { title, body };
}
