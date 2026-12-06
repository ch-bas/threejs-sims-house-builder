/**
 * The true sun (#1106): where the sun stands over a lot at a latitude, on a
 * day of the year, at an hour of local SOLAR time (12:00 is the sun's
 * highest, so no time zone, longitude or daylight saving ever comes in).
 * Pure: no React, no Three.js.
 *
 * World axes: the street (the house's front) is −Z and the garden +Z;
 * `bearing` is the compass direction the street side faces, clockwise from
 * north. A bearing of 0 puts north up the plan and east at +X, so the noon
 * sun of the northern hemisphere stands over the garden as the stylised sun
 * of three/lighting.ts does.
 */

import type { RoomLayout, SunSite, WallId } from './types';

export type SunVector = readonly [number, number, number];

/** Latitudes are held off the poles, where the hour angle has no meaning. */
export const MAX_LATITUDE = 89;
export const DAYS_IN_YEAR = 365;

const RAD = Math.PI / 180;
/** Earth's axial tilt (degrees). */
const OBLIQUITY = 23.44;
/** The sun's centre at rise and set: refraction plus its radius (degrees). */
const HORIZON_ELEVATION = -0.833;

export function clampLatitude(latitude: number): number {
  if (!Number.isFinite(latitude)) return 0;
  return Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, latitude));
}

/** A compass bearing in [0, 360). */
export function normaliseBearing(bearing: number): number {
  if (!Number.isFinite(bearing)) return 0;
  const wrapped = bearing % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

/** A day of the year in 1..365 (whole days). */
export function clampDay(day: number): number {
  if (!Number.isFinite(day)) return 1;
  return Math.max(1, Math.min(DAYS_IN_YEAR, Math.round(day)));
}

/** The day of the year (1..365) a date falls on; 29 February counts as 28 February. */
export function dayOfYearOf(date: Date): number {
  const start = Date.UTC(date.getFullYear(), 0, 1);
  const today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const day = Math.floor((today - start) / 86_400_000) + 1;
  const leap = new Date(date.getFullYear(), 1, 29).getMonth() === 1;
  return clampDay(leap && day > 59 ? day - 1 : day);
}

/** The sun's declination (degrees) on `day`: Cooper's approximation, within half a degree. */
export function declination(day: number): number {
  return OBLIQUITY * Math.sin((2 * Math.PI * (284 + day)) / DAYS_IN_YEAR);
}

/** Toward the sun as (east, north, up), a unit vector. */
function sunEnu(latitude: number, day: number, hour: number): SunVector {
  const phi = clampLatitude(latitude) * RAD;
  const delta = declination(day) * RAD;
  const h = (hour - 12) * 15 * RAD;
  return [
    -Math.cos(delta) * Math.sin(h),
    Math.sin(delta) * Math.cos(phi) - Math.cos(delta) * Math.cos(h) * Math.sin(phi),
    Math.sin(delta) * Math.sin(phi) + Math.cos(delta) * Math.cos(h) * Math.cos(phi),
  ];
}

export interface SunPlace {
  /** Unit vector toward the sun in world axes (see the module note). */
  direction: SunVector;
  /** Degrees above the horizon; negative below it. */
  elevation: number;
  /** Compass azimuth, degrees clockwise from north. */
  azimuth: number;
}

/** Where the sun stands at solar `hour` on `day`, for a lot at `latitude` whose street faces `bearing`. */
export function sunPosition(latitude: number, day: number, hour: number, bearing = 0): SunPlace {
  const [east, north, up] = sunEnu(latitude, day, hour);
  const b = normaliseBearing(bearing) * RAD;
  const x = east * Math.cos(b) - north * Math.sin(b);
  const z = -east * Math.sin(b) - north * Math.cos(b);
  const elevation = Math.asin(Math.max(-1, Math.min(1, up))) / RAD;
  const azimuth = normaliseBearing(Math.atan2(east, north) / RAD);
  return { direction: [x, up, z], elevation, azimuth };
}

export interface SunDay {
  /** Solar hour of sunrise, or null when the sun doesn't rise or set that day. */
  sunrise: number | null;
  sunset: number | null;
  /** 'day' all 24 hours (midnight sun), 'night' all 24 (polar night), else 'normal'. */
  kind: 'normal' | 'day' | 'night';
}

/** Sunrise and sunset in solar hours, symmetric about noon. */
export function sunDay(latitude: number, day: number): SunDay {
  const phi = clampLatitude(latitude) * RAD;
  const delta = declination(day) * RAD;
  const cosH = (Math.sin(HORIZON_ELEVATION * RAD) - Math.sin(phi) * Math.sin(delta)) / (Math.cos(phi) * Math.cos(delta));
  if (cosH <= -1) return { sunrise: null, sunset: null, kind: 'day' };
  if (cosH >= 1) return { sunrise: null, sunset: null, kind: 'night' };
  const half = Math.acos(cosH) / RAD / 15;
  return { sunrise: 12 - half, sunset: 12 + half, kind: 'normal' };
}

/** Degrees of the sun's depression per stylised hour of twilight: full night at 18° (astronomical). */
const DEPRESSION_PER_HOUR = 12;

/**
 * The hour of the stylised day (sunrise 06:00, sunset 18:00, three/lighting)
 * whose sky, fills and lamps match the true sun's height. Its profile is
 * symmetric about noon and midnight, so morning and afternoon may land on
 * either half: by day the height sets it, by night the depth below the
 * horizon, at 12° a stylised hour, so astronomical twilight ends at full
 * night as the stylised 1.5 hours do. A midnight sun reads as a low sun,
 * a polar night as night.
 */
export function stylisedHour(latitude: number, day: number, hour: number): number {
  const time = ((hour % 24) + 24) % 24;
  const { elevation } = sunPosition(latitude, day, time);
  const morning = time < 12;
  if (elevation >= 0) {
    // sin of the stylised arc is the true sun's sine: 90° is noon, 0° the horizon.
    const arc = (Math.min(90, elevation) / 90) * 6;
    return morning ? 6 + arc : 18 - arc;
  }
  const hoursFromSun = Math.min(6, -elevation / DEPRESSION_PER_HOUR);
  return morning ? 6 - hoursFromSun : 18 + hoursFromSun;
}

/**
 * The shadow-casting light's lowest height (degrees): the stylised arc's own
 * lowest, at 06:00 and 18:00 (three/lighting.ts lifts the arc's ends by 4 m
 * over 10 m: atan(0.4) ≈ 21.8°). A lower light throws shadows past the shadow
 * camera's far plane, where they are cut off, and grazes walls into acne.
 * Only the light is held up: the sky, the sun disc, sunrise and sunset and
 * the sun hours keep the true sun (docs/design-notes.md).
 */
export const MIN_LIGHT_ELEVATION = Math.atan(4 / 10) / RAD;

/** The sun light's direction: the true one, held at least `MIN_LIGHT_ELEVATION` up. */
export function sunLightDirection(place: SunPlace): SunVector {
  if (place.elevation >= MIN_LIGHT_ELEVATION) return place.direction;
  const [x, , z] = place.direction;
  const flat = Math.hypot(x, z) || 1;
  const lift = MIN_LIGHT_ELEVATION * RAD;
  return [(x / flat) * Math.cos(lift), Math.sin(lift), (z / flat) * Math.cos(lift)];
}

// --- hours that read the true sun ------------------------------------------

/**
 * The hour-panel preset's hour (#1106): with a site, Dawn is the true
 * sunrise and Dusk the true sunset (to the minute); on a day without one,
 * and for Noon, Midnight and every preset without a site, `hour` itself.
 */
export function sitePresetHour(key: string, hour: number, site: SunSite | null | undefined): number {
  if (!site || (key !== 'dawn' && key !== 'dusk')) return hour;
  const { sunrise, sunset } = sunDay(site.latitude, site.day);
  const at = key === 'dawn' ? sunrise : sunset;
  return at === null ? hour : Math.round(at * 60) / 60;
}

/**
 * Whether the walk's clock shows the moon (#1106): before 06:00 or from
 * 19:00 on the stylised day; with a site the same test on the hour whose sun
 * stands as high as the true one, so it reads the sun's elevation.
 */
export function isNightHour(hour: number, site: SunSite | null | undefined): boolean {
  const time = site ? stylisedHour(site.latitude, site.day, hour) : ((hour % 24) + 24) % 24;
  return time < 6 || time >= 19;
}

// --- compass sides ----------------------------------------------------------

const SIDES_CLOCKWISE: readonly WallId[] = ['north', 'east', 'south', 'west'];

/**
 * The true compass side a plan side faces (#1106). The plan's "north" is the
 * street side, which faces the site's bearing; the nearest of the four
 * points is taken. No site: the plan's own side, as before.
 */
export function trueCompassSide(side: WallId, site: Pick<SunSite, 'bearing'> | null | undefined): WallId {
  if (!site) return side;
  const steps = Math.round(normaliseBearing(site.bearing) / 90) % 4;
  return SIDES_CLOCKWISE[(SIDES_CLOCKWISE.indexOf(side) + steps) % 4] ?? side;
}

/**
 * How far an exported north arrow turns from the plan's up (#1106), degrees
 * counter-clockwise on the sheet: the street side faces `bearing`, so true
 * north is that far round to its left. 0 without a site.
 */
export function northArrowTurn(site: Pick<SunSite, 'bearing'> | null | undefined): number {
  return site ? normaliseBearing(site.bearing) : 0;
}

// --- the house's site -------------------------------------------------------

/** Where the sun is read for a house: its site when set; null keeps the stylised sun. */
export function sunSiteOf(layout: Pick<RoomLayout, 'sunSite'>): SunSite | null {
  return layout.sunSite ?? null;
}

/**
 * The house's chosen day of the year (1..365), or null without a site. The
 * one accessor for the date (the seasons read it too).
 */
export function siteDayOfYear(layout: Pick<RoomLayout, 'sunSite'>): number | null {
  return layout.sunSite ? clampDay(layout.sunSite.day) : null;
}

/** The chosen day as a date in a fixed non-leap year (UTC midnight), or null without a site. */
export function siteDate(layout: Pick<RoomLayout, 'sunSite'>): Date | null {
  const day = siteDayOfYear(layout);
  return day === null ? null : dateOfDay(day);
}

/** `day` (1..365) as a UTC date in 2025, a non-leap year. */
export function dateOfDay(day: number): Date {
  return new Date(Date.UTC(2025, 0, clampDay(day)));
}

/** A site with every field in range, or null when `value` isn't one (schema and reducer). */
export function cleanSunSite(value: unknown): SunSite | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.latitude !== 'number' || !Number.isFinite(raw.latitude)) return null;
  const bearing = typeof raw.bearing === 'number' && Number.isFinite(raw.bearing) ? raw.bearing : 0;
  const day = typeof raw.day === 'number' && Number.isFinite(raw.day) ? raw.day : 172;
  const city = typeof raw.city === 'string' && Object.hasOwn(SITE_CITY_LATITUDES, raw.city) ? raw.city : undefined;
  return {
    latitude: Math.round(clampLatitude(raw.latitude) * 100) / 100,
    bearing: Math.round(normaliseBearing(bearing)),
    day: clampDay(day),
    ...(city !== undefined ? { city } : {}),
  };
}

export function sameSunSite(a: SunSite | undefined, b: SunSite | undefined): boolean {
  if (!a || !b) return a === b;
  return a.latitude === b.latitude && a.bearing === b.bearing && a.day === b.day && a.city === b.city;
}

/**
 * The short built-in city list: a latitude to start from. Names are shown
 * through the `sun` namespace (`sun.city.<id>`); the house stores the id.
 */
export const SITE_CITY_LATITUDES = {
  oslo: 59.91,
  london: 51.51,
  berlin: 52.52,
  paris: 48.86,
  madrid: 40.42,
  istanbul: 41.01,
  newYork: 40.71,
  mexicoCity: 19.43,
  saoPaulo: -23.55,
  capeTown: -33.92,
  delhi: 28.61,
  beijing: 39.9,
  tokyo: 35.68,
  jakarta: -6.21,
  sydney: -33.87,
} as const satisfies Record<string, number>;

export type SiteCity = keyof typeof SITE_CITY_LATITUDES;

export const SITE_CITIES = Object.keys(SITE_CITY_LATITUDES) as SiteCity[];

export function isSiteCity(value: unknown): value is SiteCity {
  return typeof value === 'string' && Object.hasOwn(SITE_CITY_LATITUDES, value);
}
