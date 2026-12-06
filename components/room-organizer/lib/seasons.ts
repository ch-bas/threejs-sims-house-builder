/**
 * Seasons (#1121): the house's date drives the season, and the season the
 * foliage, the lawn, the day's weather and the seasonal decor. Pure: no
 * React, no Three.js.
 *
 * The date is the true sun's (`siteDayOfYear`, #1106) when the house has a
 * site, read with the site's hemisphere. Without one a house has no season
 * and looks as it always did (summer, every seasonal piece listed), unless
 * this device's switch makes seasons follow today's date
 * (lib/season-today), read in the device's hemisphere.
 */

import { dayOfYearOf, siteDayOfYear } from './solar';
import type { RoomLayout, Weather } from './types';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];

/** Where the season comes from: the house's own date, the device's, or nowhere (no season). */
export type SeasonSource = 'site' | 'today' | 'none';

/** The meteorological season of a day of the year (1..365): March–May is spring in the north, autumn in the south. */
export function seasonOfDay(day: number, latitude = 1): Season {
  // 1 Mar = 60, 1 Jun = 152, 1 Sep = 244, 1 Dec = 335 (a non-leap year).
  const north: Season = day >= 335 || day < 60 ? 'winter' : day < 152 ? 'spring' : day < 244 ? 'summer' : 'autumn';
  if (latitude >= 0) return north;
  return SEASONS[(SEASONS.indexOf(north) + 2) % 4]!;
}

/**
 * The house's season and where it came from: the site's date when it has
 * one; else today's (in `hemisphere`) when the device follows it; else none.
 */
export function houseSeason(
  layout: Pick<RoomLayout, 'sunSite'>,
  today: Date,
  followToday = false,
  hemisphere: -1 | 1 = 1
): { season: Season | null; source: SeasonSource } {
  const day = siteDayOfYear(layout);
  if (day !== null && layout.sunSite) return { season: seasonOfDay(day, layout.sunSite.latitude), source: 'site' };
  if (followToday) return { season: seasonOfDay(dayOfYearOf(today), hemisphere), source: 'today' };
  return { season: null, source: 'none' };
}

// --- foliage ----------------------------------------------------------------

/**
 * What a piece of planting does through the year: a deciduous crown turns
 * and falls, an evergreen frosts over, a hedge or shrub dulls, a flower
 * shows from spring to autumn.
 */
export type FoliageKind = 'deciduous' | 'evergreen' | 'hedge' | 'flower';

function mix(from: number, to: number, amount: number): number {
  const channel = (shift: number) => {
    const a = (from >> shift) & 0xff;
    const b = (to >> shift) & 0xff;
    return Math.round(a + (b - a) * amount) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}

/** Autumn's two crown colours: rust and gold. */
const AUTUMN = [0xc8622a, 0xe0a628] as const;

/**
 * A foliage colour in a season, and whether it shows at all: summer is the
 * colour as drawn; spring is fresher, autumn turns crowns rust and gold
 * (`alt` picks which), winter leaves deciduous crowns and flowers bare.
 */
export function seasonFoliage(base: number, kind: FoliageKind, season: Season, alt = false): { color: number; visible: boolean } {
  if (season === 'summer') return { color: base, visible: true };
  if (season === 'spring') return { color: kind === 'flower' ? base : mix(base, 0x9ccc4a, kind === 'evergreen' ? 0.1 : 0.3), visible: true };
  if (season === 'autumn') {
    if (kind === 'deciduous') return { color: mix(base, AUTUMN[alt ? 1 : 0], 0.8), visible: true };
    return { color: kind === 'flower' ? base : mix(base, 0x8a8a3a, kind === 'evergreen' ? 0.1 : 0.35), visible: true };
  }
  if (kind === 'deciduous' || kind === 'flower') return { color: base, visible: false };
  return { color: mix(base, kind === 'evergreen' ? 0xdfe8ee : 0x5d6b4c, kind === 'evergreen' ? 0.3 : 0.45), visible: true };
}

/** `seasonFoliage` for a '#rrggbb' (or '#rgb') colour, as the furniture builders take it; anything else unchanged. */
export function seasonFoliageHex(hex: string, kind: FoliageKind, season: Season): string {
  const digits = hex.replace('#', '');
  const full = /^[0-9a-f]{3}$/i.test(digits) ? [...digits].map((digit) => digit + digit).join('') : digits;
  if (!/^[0-9a-f]{6}$/i.test(full)) return hex;
  const base = Number.parseInt(full, 16);
  return `#${seasonFoliage(base, kind, season).color.toString(16).padStart(6, '0')}`;
}

/** The catalogue's planting that follows the season, and how. */
const FOLIAGE_OF_TYPE: Readonly<Record<string, FoliageKind>> = {
  tree: 'deciduous',
  'pine-tree': 'evergreen',
  bush: 'hedge',
  hedge: 'hedge',
};

/** How a catalogue type's foliage follows the season; null for anything else (and prototype keys). */
export function foliageOfType(type: string): FoliageKind | null {
  return Object.hasOwn(FOLIAGE_OF_TYPE, type) ? FOLIAGE_OF_TYPE[type]! : null;
}

// --- the lawn and the weather -------------------------------------------------

const GRASS = 0x6a9445;

/**
 * The lawn's colour (#189, #1121): snow lies only in winter, white whatever
 * falls but rain (slush); out of winter falling snow melts, so the lawn
 * looks wet. Summer in clear weather is the old grass colour.
 */
export function seasonGroundColor(weather: Weather, season: Season): number {
  if (season === 'winter') return weather === 'rain' ? 0xa9b3a6 : weather === 'snow' ? 0xcfd6de : 0xdfe6ec;
  if (weather !== 'clear') return 0x5b8240;
  return season === 'spring' ? 0x72a246 : season === 'autumn' ? 0x7d8a45 : GRASS;
}

/** The chance of each weather on a new day: snow only in winter, rain likeliest in autumn. */
export const DAY_WEATHER_ODDS: Readonly<Record<Season, Readonly<Record<Weather, number>>>> = {
  spring: { clear: 0.7, rain: 0.3, snow: 0 },
  summer: { clear: 0.85, rain: 0.15, snow: 0 },
  autumn: { clear: 0.5, rain: 0.5, snow: 0 },
  winter: { clear: 0.5, rain: 0.15, snow: 0.35 },
};

/** The weather for a new day of the time cycle in `season`; one random draw. */
export function pickDayWeather(season: Season, random: () => number): Weather {
  const odds = DAY_WEATHER_ODDS[season];
  let roll = random();
  for (const weather of ['clear', 'rain', 'snow'] as const) {
    roll -= odds[weather];
    if (roll < 0) return weather;
  }
  return 'clear';
}

/** Whether a clock step from `from` to `to` (hours, [0, 24)) passed midnight going forward by less than an hour. */
export function passedMidnight(from: number, to: number): boolean {
  return to < from && to + 24 - from <= 1;
}

// --- seasonal decor -------------------------------------------------------------

/** The catalogue's seasonal pieces: neutral, not tied to any holiday. */
const DECOR_SEASON: Readonly<Record<string, Season>> = {
  'spring-flowers': 'spring',
  'string-lights': 'summer',
  pumpkin: 'autumn',
  wreath: 'winter',
  snowman: 'winter',
};

/** The season a catalogue type belongs to, or null for an all-year one. */
export function decorSeason(type: string): Season | null {
  return Object.hasOwn(DECOR_SEASON, type) ? DECOR_SEASON[type]! : null;
}

/** Whether the catalogue lists a type now: all-year pieces always, seasonal ones in their season (all of them with no season). */
export function inSeason(type: string, season: Season | null): boolean {
  const own = decorSeason(type);
  return own === null || season === null || own === season;
}

// --- how a garden piece is drawn ---------------------------------------------------

/**
 * How a garden piece is drawn now: in its season (#1121), and while it
 * grows (#1122) at a fraction of its size, wilted, or with its crop not yet
 * ripe. Only types that read a field get it, so it rebuilds only those.
 */
export interface GardenLook {
  season?: Season;
  /** 0..1 of the way to its catalogue size; absent is full size. */
  growth?: number;
  wilted?: boolean;
  unripe?: boolean;
}
