/**
 * The electrical layer (#1112): sockets, switches and ceiling light points,
 * and the lamps each switch controls. Pure: the links' rules (which ids a
 * switch may keep, how they follow deletions and copies) and the plan's
 * symbols as world-space lines and circles, so the on-screen plan, the
 * blueprint, the SVG and the DXF draw the same marks.
 *
 * The symbols are one generic set in the spirit of IEC 60617 (a socket is a
 * cup on a stem, a switch a circle with a lever, a light point a circle with
 * a cross), not any one country's convention.
 */

import { CEILING_LIGHT_TYPE, DOUBLE_SOCKET_TYPE, LIGHT_SWITCH_TYPE, SOCKET_TYPE, isElectricalFitting, isLightSwitch, isWallFitting } from './electrical-types';
import { t } from './i18n';
import { isNightLit } from './night-lights';
import type { FloorLayout, FurnitureItem, Vec2 } from './types';

/** Most lamps one switch controls. */
export const MAX_SWITCH_LINKS = 32;

/** Night-lit types a switch can't control: a fire isn't on a circuit. */
const UNSWITCHED: ReadonlySet<string> = new Set(['fireplace', 'wood-stove']);

/** Whether a switch can control an item of this type: a lamp of any kind, not a fire. */
export function isSwitchableLamp(type: string): boolean {
  return isNightLit(type) && !UNSWITCHED.has(type);
}

/**
 * A switch's lamp ids kept to what a save may hold: strings, no repeats, not
 * its own id, at most `MAX_SWITCH_LINKS`. The same array when nothing goes.
 */
export function cleanLinkIds(ids: readonly string[], selfId: string): readonly string[] {
  const seen = new Set<string>();
  const kept = ids.filter((id) => {
    if (typeof id !== 'string' || id === '' || id === selfId || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const capped = kept.length > MAX_SWITCH_LINKS ? kept.slice(0, MAX_SWITCH_LINKS) : kept;
  return capped.length === ids.length ? ids : capped;
}

/** The item without its links. */
function withoutLinks(item: FurnitureItem): FurnitureItem {
  const { controlsLamps: _gone, ...rest } = item;
  return rest;
}

/** The item with `ids` as its links (none: the key goes); the item itself when they are the same. */
function withLinks(item: FurnitureItem, ids: readonly string[]): FurnitureItem {
  if (ids.length === 0) return item.controlsLamps === undefined ? item : withoutLinks(item);
  const current = item.controlsLamps;
  if (current && current.length === ids.length && current.every((id, index) => id === ids[index])) return item;
  return { ...item, controlsLamps: [...ids] };
}

/**
 * A storey's items with every switch's links kept to the switchable lamps
 * still on it, and links taken off anything that isn't a switch. The same
 * array when nothing changes, so a reducer step that removed no lamp keeps
 * its identity.
 */
export function pruneSwitchLinks(items: FurnitureItem[]): FurnitureItem[] {
  if (!items.some((item) => item.controlsLamps !== undefined)) return items;
  const lamps = new Set(items.filter((item) => isSwitchableLamp(item.type)).map((item) => item.id));
  let changed = false;
  const next = items.map((item) => {
    if (item.controlsLamps === undefined) return item;
    const kept = isLightSwitch(item.type) ? cleanLinkIds(item.controlsLamps, item.id).filter((id) => lamps.has(id)) : [];
    const pruned = withLinks(item, kept);
    if (pruned !== item) changed = true;
    return pruned;
  });
  return changed ? next : items;
}

/**
 * Copies of `sources` (the same order, fresh ids) with their links moved to
 * the copies' ids (#1112): a copied room's switch controls the copied lamps.
 * A link to a lamp that wasn't copied is dropped. `copies` itself when no
 * copy carries a link.
 */
export function remapSwitchLinks<T extends FurnitureItem>(sources: readonly Pick<FurnitureItem, 'id'>[], copies: T[]): T[] {
  if (!copies.some((copy) => copy.controlsLamps !== undefined)) return copies;
  const fresh = new Map<string, string>();
  sources.forEach((source, index) => {
    const copy = copies[index];
    if (copy) fresh.set(source.id, copy.id);
  });
  return copies.map((copy) => {
    if (copy.controlsLamps === undefined) return copy;
    const ids = copy.controlsLamps.flatMap((id) => {
      const mapped = fresh.get(id);
      return mapped === undefined ? [] : [mapped];
    });
    return withLinks(copy, ids) as T;
  });
}

/**
 * The links a multi-item duplicate gives its copied switches (#1112), as
 * paste does: a copied switch controls the copies of the lamps it controlled,
 * and loses a link to a lamp that wasn't copied. `copyOf` maps each source
 * id to its copy's. A lone switch's duplicate keeps its links instead (two
 * switches for one light), so this is for a selection of several items.
 */
export function duplicatedSwitchLinks(sources: readonly FurnitureItem[], copyOf: ReadonlyMap<string, string>): { id: string; lampIds: string[] }[] {
  return sources.flatMap((source) => {
    const copy = copyOf.get(source.id);
    if (copy === undefined || !isLightSwitch(source.type) || !source.controlsLamps?.length) return [];
    const lampIds = source.controlsLamps.flatMap((id) => {
      const mapped = copyOf.get(id);
      return mapped === undefined ? [] : [mapped];
    });
    return [{ id: copy, lampIds }];
  });
}

/**
 * The switch `switchId` set to control `lampIds` among `items` (the
 * storey's): only switchable lamps on the storey count. Null when the item
 * isn't a switch or nothing changes.
 */
export function relinkedSwitch(items: readonly FurnitureItem[], switchId: string, lampIds: readonly string[]): FurnitureItem | null {
  const target = items.find((item) => item.id === switchId);
  if (!target || !isLightSwitch(target.type)) return null;
  const lamps = new Set(items.filter((item) => isSwitchableLamp(item.type)).map((item) => item.id));
  const next = withLinks(target, cleanLinkIds(lampIds, switchId).filter((id) => lamps.has(id)));
  return next === target ? null : next;
}

/** The lamps a switch controls that are still on its storey, in its order; null for anything but a linked switch. */
export function switchLamps(items: readonly FurnitureItem[], switchId: string): string[] | null {
  const target = items.find((item) => item.id === switchId);
  if (!target || !isLightSwitch(target.type) || !target.controlsLamps?.length) return null;
  const lamps = new Set(items.filter((item) => isSwitchableLamp(item.type)).map((item) => item.id));
  const ids = target.controlsLamps.filter((id) => lamps.has(id));
  return ids.length > 0 ? ids : null;
}

/** `switchLamps` for the switch `id` on whichever storey holds it; null for anything but a linked switch. */
export function wiredLamps(floors: readonly Pick<FloorLayout, 'items'>[], id: string): string[] | null {
  for (const floor of floors) {
    if (floor.items.some((item) => item.id === id)) return switchLamps(floor.items, id);
  }
  return null;
}

/** Whether `E` at this switch lights its lamps: when every one is off. Otherwise it puts them all out. */
export function switchTurnsOn(lampIds: readonly string[], isOff: (id: string) => boolean): boolean {
  return lampIds.every(isOff);
}

// -- the plan ---------------------------------------------------------------

/** What a plan symbol stands for, and the legend's rows in order. */
export type ElectricalSymbolKind = 'socket' | 'double-socket' | 'switch' | 'light';

export const ELECTRICAL_LEGEND_ORDER: readonly ElectricalSymbolKind[] = ['socket', 'double-socket', 'switch', 'light'];

/** A symbol's marks: open polylines and circles, in the plan's coordinates. */
export interface SymbolShape {
  lines: Vec2[][];
  circles: Array<{ center: Vec2; radius: number }>;
}

/** The layer's ink on the plan, the blueprint and the SVG: a violet no other plan mark uses. */
export const ELECTRICAL_INK = '#6a1b9a';

/** The symbols' size on the plan: a socket's cup radius, metres. */
export const SYMBOL_SIZE_M = 0.11;

/** Points along a half circle from `from` to `from + π`, centred on `center`. */
function halfCircle(center: Vec2, radius: number, from: number): Vec2[] {
  const steps = 10;
  return Array.from({ length: steps + 1 }, (_, index) => {
    const angle = from + (Math.PI * index) / steps;
    return { x: center.x + Math.cos(angle) * radius, z: center.z + Math.sin(angle) * radius };
  });
}

/**
 * A symbol's marks at `at`, `size` across, facing `facing` (radians, three's
 * rotation.y: out from the wall along (sin, cos)). For a wall fitting `at`
 * is the point on the wall face; for a light, its centre. Any coordinates
 * with z (or y) down work, world metres or canvas pixels.
 */
export function symbolShape(kind: ElectricalSymbolKind, at: Vec2, facing: number, size: number): SymbolShape {
  const f = { x: Math.sin(facing), z: Math.cos(facing) };
  const u = { x: Math.cos(facing), z: -Math.sin(facing) };
  const p = (along: number, out: number): Vec2 => ({ x: at.x + u.x * along + f.x * out, z: at.z + u.z * along + f.z * out });
  if (kind === 'light') {
    const r = size;
    const d = r * Math.SQRT1_2;
    return {
      lines: [
        [{ x: at.x - d, z: at.z - d }, { x: at.x + d, z: at.z + d }],
        [{ x: at.x - d, z: at.z + d }, { x: at.x + d, z: at.z - d }],
      ],
      circles: [{ center: at, radius: r }],
    };
  }
  if (kind === 'switch') {
    const r = size * 0.45;
    const centre = p(0, size * 1.1);
    const lever = { x: (f.x + u.x) * Math.SQRT1_2, z: (f.z + u.z) * Math.SQRT1_2 };
    const start = { x: centre.x + lever.x * r, z: centre.z + lever.z * r };
    const end = { x: centre.x + lever.x * (r + size * 1.1), z: centre.z + lever.z * (r + size * 1.1) };
    const tick = { x: (f.x - u.x) * Math.SQRT1_2, z: (f.z - u.z) * Math.SQRT1_2 };
    return {
      lines: [
        [p(0, 0), p(0, size * 1.1 - r)],
        [start, end, { x: end.x + tick.x * size * 0.4, z: end.z + tick.z * size * 0.4 }],
      ],
      circles: [{ center: centre, radius: r }],
    };
  }
  // A socket: a stem off the wall to a cup, its rim (the diameter) away from the wall.
  const rim = size * 1.4;
  const centre = p(0, rim);
  // The cup's bottom faces the wall: the half circle on the wall's side of the rim.
  const towardWall = Math.atan2(-f.z, -f.x);
  const lines: Vec2[][] = [
    [p(0, 0), p(0, rim - size)],
    halfCircle(centre, size, towardWall - Math.PI / 2),
    [p(-size, rim), p(size, rim)],
  ];
  if (kind === 'double-socket') {
    // Two outlets: two strokes off the rim.
    lines.push([p(-size * 0.4, rim), p(-size * 0.4, rim + size * 0.6)], [p(size * 0.4, rim), p(size * 0.4, rim + size * 0.6)]);
  }
  return { lines, circles: [] };
}

/** The plan symbol kind of an item, or null when it draws none. */
export function symbolKind(type: string): ElectricalSymbolKind | null {
  switch (type) {
    case SOCKET_TYPE:
      return 'socket';
    case DOUBLE_SOCKET_TYPE:
      return 'double-socket';
    case LIGHT_SWITCH_TYPE:
      return 'switch';
    case CEILING_LIGHT_TYPE:
      return 'light';
    default:
      return null;
  }
}

/** A placed fitting's symbol. */
export interface PlanSymbol {
  id: string;
  kind: ElectricalSymbolKind;
  shape: SymbolShape;
  /** Where a link line meets it: a switch's circle, a light's centre. */
  anchor: Vec2;
}

/** A switch's link to one of its lamps, drawn dashed. */
export interface PlanLink {
  switchId: string;
  lampId: string;
  from: Vec2;
  to: Vec2;
}

/** A legend row: a symbol and how many the storey has. */
export interface LegendRow {
  kind: ElectricalSymbolKind | 'link';
  count: number;
}

export interface ElectricalPlan {
  symbols: PlanSymbol[];
  links: PlanLink[];
  /** The kinds drawn, in `ELECTRICAL_LEGEND_ORDER`, then the links when there are any. */
  legend: LegendRow[];
}

/** The wall point behind a wall fitting: its back face, half its depth behind its centre. */
function wallPoint(item: FurnitureItem & { position: Vec2 }): Vec2 {
  const facing = item.rotation ?? 0;
  return { x: item.position.x - Math.sin(facing) * (item.depth / 2), z: item.position.z - Math.cos(facing) * (item.depth / 2) };
}

/** Whether a storey has anything for the electrical layer to draw. */
export function hasElectricalPlan(floor: Pick<FloorLayout, 'items'>): boolean {
  return floor.items.some((item) => item.position !== undefined && isElectricalFitting(item.type));
}

/**
 * The storey's electrical layer in world metres: a symbol per placed
 * fitting, a dashed line from each switch to each lamp it controls, and the
 * legend's rows. `size` is the symbols' size (`SYMBOL_SIZE_M`).
 */
export function electricalPlan(floor: Pick<FloorLayout, 'items'>, size: number = SYMBOL_SIZE_M): ElectricalPlan {
  const symbols: PlanSymbol[] = [];
  const counts = new Map<ElectricalSymbolKind, number>();
  for (const item of floor.items) {
    const kind = symbolKind(item.type);
    if (!kind || !item.position) continue;
    const placed = item as FurnitureItem & { position: Vec2 };
    const facing = item.rotation ?? 0;
    const at = isWallFitting(item.type) ? wallPoint(placed) : placed.position;
    const anchor = kind === 'switch' ? { x: at.x + Math.sin(facing) * size * 1.1, z: at.z + Math.cos(facing) * size * 1.1 } : at;
    symbols.push({ id: item.id, kind, shape: symbolShape(kind, at, facing, size), anchor });
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  const anchors = new Map(symbols.map((symbol) => [symbol.id, symbol.anchor]));
  const links: PlanLink[] = [];
  for (const item of floor.items) {
    if (!item.position || !isLightSwitch(item.type)) continue;
    const from = anchors.get(item.id);
    for (const lampId of switchLamps(floor.items, item.id) ?? []) {
      const lamp = floor.items.find((candidate) => candidate.id === lampId);
      if (!from || !lamp?.position) continue;
      links.push({ switchId: item.id, lampId, from, to: anchors.get(lampId) ?? lamp.position });
    }
  }
  const legend: LegendRow[] = ELECTRICAL_LEGEND_ORDER.flatMap((kind) => {
    const count = counts.get(kind) ?? 0;
    return count > 0 ? [{ kind, count }] : [];
  });
  if (links.length > 0) legend.push({ kind: 'link', count: links.length });
  return { symbols, links, legend };
}

/** A legend row's message key in the `electrical` namespace. */
export function legendKey(kind: LegendRow['kind']): 'legendSocket' | 'legendDoubleSocket' | 'legendSwitch' | 'legendLight' | 'legendLink' {
  switch (kind) {
    case 'socket':
      return 'legendSocket';
    case 'double-socket':
      return 'legendDoubleSocket';
    case 'switch':
      return 'legendSwitch';
    case 'light':
      return 'legendLight';
    case 'link':
      return 'legendLink';
  }
}

/** A legend row's words, in the shown language (the DXF reads the English, `legendKey`). */
export function legendLabel(kind: LegendRow['kind']): string {
  return t(`electrical.${legendKey(kind)}`);
}

/** The lamps at the far end of the links that aren't light points: the plan marks them with a dot. */
export function linkedLampEnds(plan: ElectricalPlan): Vec2[] {
  const lights = new Set(plan.symbols.filter((symbol) => symbol.kind === 'light').map((symbol) => symbol.id));
  const seen = new Set<string>();
  return plan.links.flatMap((link) => {
    if (lights.has(link.lampId) || seen.has(link.lampId)) return [];
    seen.add(link.lampId);
    return [link.to];
  });
}
