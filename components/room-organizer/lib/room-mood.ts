import { isFigureItem } from './constants';
import { floorKeepOut, type KeepOutBuilding } from './floor-keep-out';
import { formatNumber } from './format';
import { t } from './i18n';
import { listPlain } from './message-lists';
import { onZoneEdge, WINDOW_EDGE_REACH } from './room-score';
import { itemsInZone, zoneArea, zoneContains, type ZoneShape } from './zones';
import type { FloorLayout, FurnitureItem, RoomZone } from './types';

/*
 * How a room feels (#1125): a cosiness reading built from warm light, plants,
 * soft furnishings, daylight, colour harmony and clutter. Pure, and nothing is
 * stored: the plan's badge, the zone chip and Statistics show it, each only
 * where the room scores already run (lib/room-score.ts), and the walkers take
 * a little of it into their mood. Unlike the stars it needs no collisions, so
 * it never costs a collision pass. Loaded on first use (hooks/room-mood-module).
 * Subjective by nature, so every point carries its reason.
 */

export type MoodReasonKey = 'warmLamps' | 'fire' | 'plants' | 'soft' | 'rug' | 'curtains' | 'window' | 'harmony' | 'clash' | 'clutter';

export interface MoodReason {
  key: MoodReasonKey;
  /** What it adds (negative: takes away). */
  points: number;
  /** How many things it counted (lamps, plants, pieces); 1 for a yes/no reason. */
  count: number;
}

export interface RoomMood {
  /** 0 to MOOD_HEARTS: the points, clamped. */
  hearts: number;
  /** Every reason that added or took a point, the ones that add first. */
  reasons: readonly MoodReason[];
}

/** The most hearts a room shows. */
export const MOOD_HEARTS = 5;
/** Warm lamps and plants each add one point per piece, up to this many. */
const MOST_PER_KIND = 2;
/** A room holds this many pieces before it can read as cluttered… */
const CLUTTER_MIN_PIECES = 6;
/** …and then this many per m² of floor. */
const CLUTTER_PER_M2 = 0.9;
/** How far a walker's mood rises at most in the room it stops in (#1125): "a little". */
export const WALKER_MOOD_SHIFT = 0.1;

/** Lamps that throw a low, warm pool of light at night. Ceiling lights, pendants and chandeliers light from overhead: no point. */
const WARM_LAMPS = new Set(['lamp', 'floor-lamp', 'arc-floor-lamp', 'wall-light']);
/** A flame: the warmest light of all. */
const FIRES = new Set(['fireplace', 'wood-stove', 'candles']);
const PLANTS = new Set(['plant', 'indoor-palm', 'cactus', 'flowerpot']);
/** Somewhere soft to sink into. */
const SOFT = new Set([
  'sofa', 'loveseat', 'corner-sofa', 'armchair', 'recliner', 'rocking-chair', 'bean-bag', 'chaise-longue', 'ottoman',
  'bed', 'single-bed', 'bunk-bed', 'cot', 'day-bed', 'wall-bed',
]);
/** The electrical layer's fittings (#1112): not furniture, so neither clutter nor colour. */
const FITTINGS = new Set(['socket', 'double-socket', 'light-switch', 'ceiling-light']);
const NOT_FURNITURE = new Set(['structure', 'security']);

/** The pieces a room is judged on: furniture and decor, not openings, people or wall fittings. */
function isPiece(item: FurnitureItem): boolean {
  return !NOT_FURNITURE.has(item.category ?? '') && !isFigureItem(item) && !FITTINGS.has(item.type);
}

export interface RoomMoodInput {
  zone: ZoneShape;
  /** Everything on the zone's storey (the windows on its edges count). */
  floorItems: readonly FurnitureItem[];
  /** The zone's floor in m² (`zoneArea` with the storey's keep-out). */
  area: number;
}

/** A zone's cosiness, or null when nothing stands in it to judge. */
export function roomMood({ zone, floorItems, area }: RoomMoodInput): RoomMood | null {
  const pieces = itemsInZone(zone, floorItems).filter(isPiece);
  if (pieces.length === 0) return null;
  const count = (kinds: ReadonlySet<string>): number => pieces.filter((item) => kinds.has(item.type)).length;
  const reasons: MoodReason[] = [];
  const add = (key: MoodReasonKey, points: number, counted = 1): void => {
    if (points !== 0) reasons.push({ key, points, count: counted });
  };
  const lamps = count(WARM_LAMPS);
  add('warmLamps', Math.min(MOST_PER_KIND, lamps), lamps);
  add('fire', count(FIRES) > 0 ? 1 : 0);
  const plants = count(PLANTS);
  add('plants', Math.min(MOST_PER_KIND, plants), plants);
  add('soft', count(SOFT) > 0 ? 1 : 0);
  add('rug', pieces.some((item) => item.type === 'rug') ? 1 : 0);
  add('curtains', pieces.some((item) => item.type === 'curtains') ? 1 : 0);
  const window = floorItems.some(
    (item) => item.type === 'window' && item.position !== undefined && onZoneEdge(zone, item.position, WINDOW_EDGE_REACH)
  );
  add('window', window ? 1 : 0);
  // Plants are green whatever the scheme, and a rug lies flat under it all: neither is cluttered, and plants clash with nothing.
  const families = hueFamilies(pieces.filter((item) => !PLANTS.has(item.type)).map((item) => item.color));
  if (families !== null) {
    if (families <= 2) add('harmony', 1);
    else if (families >= 4) add('clash', -1);
  }
  const standing = pieces.filter((item) => item.type !== 'rug').length;
  if (standing > Math.max(CLUTTER_MIN_PIECES, area * CLUTTER_PER_M2)) add('clutter', -1, standing);
  reasons.sort((a, b) => Math.sign(b.points) - Math.sign(a.points));
  // What adds is capped first, so a minus listed always costs a heart.
  const gained = reasons.reduce((sum, reason) => sum + Math.max(0, reason.points), 0);
  const lost = reasons.reduce((sum, reason) => sum + Math.min(0, reason.points), 0);
  return { hearts: Math.max(0, Math.min(MOOD_HEARTS, gained) + lost), reasons };
}

/** Coloured pieces needed before the colours are judged at all. */
const HARMONY_MIN_COLOURED = 3;
/** Hues closer than this (degrees) are one family… */
const HUE_FAMILY_GAP = 40;
/** …unless the run spans more than this: each such stretch of it is a family of its own. */
const HUE_FAMILY_SPAN = 60;

/**
 * How many families of hue the coloured pieces fall in, or null when fewer
 * than HARMONY_MIN_COLOURED are coloured. Greys, near-blacks, near-whites
 * and wood tones (dull oranges) go with anything, so they aren't counted.
 */
export function hueFamilies(colours: readonly string[]): number | null {
  const hues: number[] = [];
  for (const colour of colours) {
    const hue = vividHue(colour);
    if (hue !== null) hues.push(hue);
  }
  if (hues.length < HARMONY_MIN_COLOURED) return null;
  hues.sort((a, b) => a - b);
  // Families are runs of hues with gaps under HUE_FAMILY_GAP, round the
  // wheel; a run wider than HUE_FAMILY_SPAN (a rainbow) counts as several.
  let start = 0;
  let widest = -1;
  for (let i = 0; i < hues.length; i++) {
    const gap = (i + 1 < hues.length ? hues[i + 1]! : hues[0]! + 360) - hues[i]!;
    if (gap > widest) {
      widest = gap;
      start = (i + 1) % hues.length;
    }
  }
  let families = 0;
  let runStart = hues[start]!;
  let previous = runStart;
  for (let k = 1; k <= hues.length; k++) {
    const raw = k < hues.length ? hues[(start + k) % hues.length]! : Number.NaN;
    const hue = raw < previous ? raw + 360 : raw;
    if (k === hues.length || hue - previous >= HUE_FAMILY_GAP) {
      families += Math.max(1, Math.ceil((previous - runStart) / HUE_FAMILY_SPAN));
      runStart = hue;
    }
    previous = hue;
  }
  return families;
}

/** Wood tones: hues up to this (degrees, from red through orange)… */
const WOOD_HUE_MAX = 50;
/**
 * …that are dull (under this saturation), dark (under this lightness) or
 * pale (over this one: cream, wheat, a candle's wax). 0.6 rather than 0.5
 * keeps the catalogue's default wooden tables (#CD853F, #A0522D) neutral;
 * a mustard (#e0c020, 0.76) or a bright orange stays a colour.
 */
const WOOD_MAX_SATURATION = 0.6;
const WOOD_MAX_LIGHTNESS = 0.4;
const WOOD_MIN_PALE = 0.8;

/** A colour's hue in degrees when it is vivid, or null for a neutral (or anything not "#rrggbb"). */
export function vividHue(colour: string): number | null {
  const match = /^#([0-9a-f]{6})$/i.exec(colour.trim());
  if (!match) return null;
  const value = parseInt(match[1]!, 16);
  const r = ((value >> 16) & 255) / 255;
  const g = ((value >> 8) & 255) / 255;
  const b = (value & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 2;
  const chroma = max - min;
  const saturation = chroma === 0 ? 0 : chroma / (1 - Math.abs(2 * light - 1));
  if (saturation < 0.25 || light < 0.15 || light > 0.9) return null;
  let hue = max === r ? ((g - b) / chroma) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4;
  hue = (hue * 60 + 360) % 360;
  // Wood, leather and cream: a dull, dark or pale red-to-orange is a neutral; a mustard or a bright orange is not.
  if (hue <= WOOD_HUE_MAX && (saturation < WOOD_MAX_SATURATION || light < WOOD_MAX_LIGHTNESS || light > WOOD_MIN_PALE)) return null;
  return hue;
}

export type MoodFeel = 'bare' | 'homely' | 'cosy';

export function moodFeel(hearts: number): MoodFeel {
  return hearts >= 4 ? 'cosy' : hearts >= 2 ? 'homely' : 'bare';
}

const FEEL_IDS = { bare: 'mood.feelBare', homely: 'mood.feelHomely', cosy: 'mood.feelCosy' } as const;

/** "Cosy ♥♥♥♥♡": the reading on the plan's badge. */
export function roomMoodBadge(mood: Pick<RoomMood, 'hearts'>): string {
  const hearts = Math.max(0, Math.min(MOOD_HEARTS, Math.round(mood.hearts)));
  return t('mood.badge', { feel: t(FEEL_IDS[moodFeel(hearts)]), hearts: `${'♥'.repeat(hearts)}${'♡'.repeat(MOOD_HEARTS - hearts)}` });
}

/** "Cosy (4 of 5 hearts)": the reading without glyphs, for screen readers and the zone chip's live region. */
export function roomMoodSpoken(mood: Pick<RoomMood, 'hearts'>): string {
  const hearts = Math.max(0, Math.min(MOOD_HEARTS, Math.round(mood.hearts)));
  return t('mood.badgeSpoken', { feel: t(FEEL_IDS[moodFeel(hearts)]), hearts: t('mood.heartsOf', { count: formatNumber(hearts), total: formatNumber(MOOD_HEARTS) }) });
}

const REASON_IDS = {
  warmLamps: 'mood.warmLamps',
  fire: 'mood.fire',
  plants: 'mood.plants',
  soft: 'mood.soft',
  rug: 'mood.rug',
  curtains: 'mood.curtains',
  window: 'mood.window',
  harmony: 'mood.harmony',
  clash: 'mood.clash',
  clutter: 'mood.clutter',
} as const satisfies Record<MoodReasonKey, string>;

/** "3 lamps with warm light (+2)", "crowded: 9 pieces (−1)": one reason and what it adds or takes. */
export function moodReasonText(reason: MoodReason): string {
  const what = t(REASON_IDS[reason.key], { count: reason.count });
  const points = formatNumber(Math.abs(reason.points));
  return reason.points >= 0 ? t('mood.reasonUp', { points, what }) : t('mood.reasonDown', { points, what });
}

/** Every reason of a room, as a list. */
export function moodReasonsText(mood: RoomMood): string {
  return mood.reasons.length === 0 ? t('mood.nothingYet') : listPlain(mood.reasons.map(moodReasonText));
}

/**
 * "Cosy (4 of 5 hearts): 2 lamps with warm light (+2), a rug (+1)": the
 * reading with its reasons, as the zone chip writes it. In words, not
 * glyphs: the chip is a live region.
 */
export function roomMoodLine(mood: RoomMood): string {
  return t('mood.line', { badge: roomMoodSpoken(mood), reasons: moodReasonsText(mood) });
}

/** A room this cosy or less leaves a walker's mood as it is. */
const WALKER_NEUTRAL_HEARTS = 1;

/**
 * How much a room lifts the mood of a walker standing in it (#1125): none
 * at WALKER_NEUTRAL_HEARTS or less, up to WALKER_MOOD_SHIFT at full hearts.
 * Only upward: a bare room is no punishment, just no lift.
 */
export function walkerMoodShift(mood: Pick<RoomMood, 'hearts'> | null): number {
  if (!mood || mood.hearts <= WALKER_NEUTRAL_HEARTS) return 0;
  return ((mood.hearts - WALKER_NEUTRAL_HEARTS) / (MOOD_HEARTS - WALKER_NEUTRAL_HEARTS)) * WALKER_MOOD_SHIFT;
}

/** A storey's room moods by zone id, kept while the storey and its keep-out are unchanged. */
const storeyCache = new WeakMap<FloorLayout, { key: string; moods: ReadonlyMap<string, RoomMood> }>();

/** A storey's zones that read anything, by zone id. */
export function storeyRoomMoods(building: KeepOutBuilding, floorIndex: number): ReadonlyMap<string, RoomMood> {
  const floor = building.floors[floorIndex];
  if (!floor || !floor.zones || floor.zones.length === 0) return EMPTY;
  const keepOut = floorKeepOut(building, floorIndex);
  const key = JSON.stringify(keepOut);
  const cached = storeyCache.get(floor);
  if (cached?.key === key) return cached.moods;
  const moods = new Map<string, RoomMood>();
  for (const zone of floor.zones) {
    const mood = roomMood({ zone, floorItems: floor.items, area: zoneArea(zone, keepOut) });
    if (mood) moods.set(zone.id, mood);
  }
  storeyCache.set(floor, { key, moods });
  return moods;
}

const EMPTY: ReadonlyMap<string, RoomMood> = new Map();

export interface HouseRoomMood {
  floorIndex: number;
  zone: RoomZone;
  mood: RoomMood;
}

/** Every zone of the house that reads anything, storey by storey. */
export function houseRoomMoods(building: KeepOutBuilding): HouseRoomMood[] {
  return building.floors.flatMap((floor, floorIndex) => {
    const moods = storeyRoomMoods(building, floorIndex);
    return (floor.zones ?? []).flatMap((zone) => {
      const mood = moods.get(zone.id);
      return mood ? [{ floorIndex, zone, mood }] : [];
    });
  });
}

/** A storey's zones with the walker mood shift each gives, for finding the one a walker stands in. */
export interface ZoneMoodShift {
  zone: ZoneShape;
  shift: number;
}

export function storeyMoodShifts(building: KeepOutBuilding, floorIndex: number): ZoneMoodShift[] {
  const moods = storeyRoomMoods(building, floorIndex);
  const zones = building.floors[floorIndex]?.zones ?? [];
  return zones.flatMap((zone) => {
    const shift = walkerMoodShift(moods.get(zone.id) ?? null);
    return shift === 0 ? [] : [{ zone, shift }];
  });
}

/** The shift of the first zone holding (x, z), or 0 outside every zone. */
export function moodShiftAt(shifts: readonly ZoneMoodShift[], x: number, z: number): number {
  for (const entry of shifts) if (zoneContains(entry.zone, x, z)) return entry.shift;
  return 0;
}
