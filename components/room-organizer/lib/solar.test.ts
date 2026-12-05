import { describe, expect, it } from 'vitest';
import {
  MIN_LIGHT_ELEVATION,
  SITE_CITIES,
  SITE_CITY_LATITUDES,
  cleanSunSite,
  clampDay,
  dateOfDay,
  dayOfYearOf,
  declination,
  siteDate,
  siteDayOfYear,
  stylisedHour,
  sunDay,
  sunLightDirection,
  sunPosition,
} from './solar';

const JUNE_21 = 172;
const DEC_21 = 355;
const MARCH_20 = 79;

describe('solar position (#1106)', () => {
  it('has the declination of the solstices and the equinox', () => {
    expect(declination(JUNE_21)).toBeCloseTo(23.44, 0);
    expect(declination(DEC_21)).toBeCloseTo(-23.44, 0);
    expect(Math.abs(declination(MARCH_20))).toBeLessThan(1);
  });

  it('puts the noon sun at 90° − latitude + declination, due south in the north', () => {
    const noon = sunPosition(51.5, JUNE_21, 12);
    expect(noon.elevation).toBeCloseTo(90 - 51.5 + 23.44, 0);
    expect(noon.azimuth).toBeCloseTo(180, 3);
    // Street faces north (bearing 0): south is the garden, +Z.
    expect(noon.direction[2]).toBeGreaterThan(0);
    expect(Math.abs(noon.direction[0])).toBeLessThan(1e-9);
  });

  it('is due north at noon south of the tropics', () => {
    const noon = sunPosition(-33.9, DEC_21, 12);
    expect(noon.azimuth).toBeCloseTo(0, 3);
    expect(noon.direction[2]).toBeLessThan(0);
  });

  it('rises in the east and sets in the west', () => {
    expect(sunPosition(48.9, MARCH_20, 8).azimuth).toBeGreaterThan(90);
    expect(sunPosition(48.9, MARCH_20, 8).azimuth).toBeLessThan(135);
    expect(sunPosition(48.9, MARCH_20, 16).azimuth).toBeGreaterThan(225);
    // Bearing 0: east is +X.
    expect(sunPosition(48.9, MARCH_20, 8).direction[0]).toBeGreaterThan(0);
  });

  it('turns with the street bearing', () => {
    // The street faces south: the noon sun is on the street side (−Z).
    expect(sunPosition(51.5, JUNE_21, 12, 180).direction[2]).toBeLessThan(0);
    // The street faces east: south is a quarter turn clockwise from it, +X.
    const east = sunPosition(51.5, JUNE_21, 12, 90).direction;
    expect(east[0]).toBeGreaterThan(0.3);
    expect(Math.abs(east[2])).toBeLessThan(1e-9);
    // The azimuth itself doesn't depend on the bearing.
    expect(sunPosition(51.5, JUNE_21, 9, 137).azimuth).toBeCloseTo(sunPosition(51.5, JUNE_21, 9).azimuth, 9);
  });

  it('returns unit vectors whose height is the elevation', () => {
    for (const hour of [0, 5.5, 9, 12, 15.25, 21]) {
      const { direction, elevation } = sunPosition(40, 200, hour, 33);
      expect(Math.hypot(...direction)).toBeCloseTo(1, 9);
      expect(Math.asin(direction[1]) * (180 / Math.PI)).toBeCloseTo(elevation, 9);
    }
  });
});

describe('sunrise and sunset', () => {
  it('gives about 12 hours at the equinox and 16.5 in a London June', () => {
    const equinox = sunDay(0, MARCH_20);
    expect(equinox.kind).toBe('normal');
    expect((equinox.sunset ?? 0) - (equinox.sunrise ?? 0)).toBeCloseTo(12.1, 0);
    const london = sunDay(51.5, JUNE_21);
    expect((london.sunset ?? 0) - (london.sunrise ?? 0)).toBeGreaterThan(16.2);
    expect((london.sunset ?? 0) - (london.sunrise ?? 0)).toBeLessThan(16.8);
  });

  it('clamps polar latitudes to a midnight sun or a polar night', () => {
    expect(sunDay(89.9, JUNE_21).kind).toBe('day');
    expect(sunDay(78, DEC_21).kind).toBe('night');
    expect(sunDay(-78, JUNE_21).kind).toBe('night');
    expect(sunDay(Number.NaN, JUNE_21).kind).toBe('normal');
    // Nothing non-finite even at the clamp.
    expect(Number.isFinite(sunPosition(90, JUNE_21, 3).elevation)).toBe(true);
  });
});

describe('stylised hour', () => {
  it('is noon for an overhead sun and the horizon hour at sunrise', () => {
    // Equator, equinox: the sun goes nearly overhead.
    expect(stylisedHour(0, MARCH_20, 12)).toBeGreaterThan(11.5);
    const { sunrise } = sunDay(51.5, JUNE_21);
    expect(stylisedHour(51.5, JUNE_21, (sunrise ?? 0) + 0.02)).toBeCloseTo(6, 0);
  });

  it('is night when the sun is well below the horizon, and day in a midnight sun', () => {
    const midnight = stylisedHour(40, DEC_21, 0);
    expect(midnight < 6 || midnight > 18).toBe(true);
    const polar = stylisedHour(78, JUNE_21, 0);
    expect(polar).toBeGreaterThanOrEqual(6);
    expect(polar).toBeLessThanOrEqual(18);
    const polarNight = stylisedHour(78, DEC_21, 12);
    expect(polarNight < 6 || polarNight > 18).toBe(true);
  });

  it('is symmetric about solar noon in what it means', () => {
    const morning = stylisedHour(45, 120, 9);
    const afternoon = stylisedHour(45, 120, 15);
    expect(morning - 6).toBeCloseTo(18 - afternoon, 9);
  });
});

describe('light direction', () => {
  it('lifts a low sun to the least height and keeps a high one', () => {
    const low = sunLightDirection(sunPosition(51.5, JUNE_21, 4));
    expect(Math.asin(low[1]) * (180 / Math.PI)).toBeCloseTo(MIN_LIGHT_ELEVATION, 6);
    const high = sunPosition(51.5, JUNE_21, 12);
    expect(sunLightDirection(high)).toBe(high.direction);
  });
});

describe('site fields', () => {
  it('cleans a site to range and refuses what is not one', () => {
    expect(cleanSunSite({ latitude: 120, bearing: -90, day: 900 })).toEqual({ latitude: 89, bearing: 270, day: 365 });
    expect(cleanSunSite({ latitude: 51.5071, bearing: 10.4, day: 3.6, city: 'london' })).toEqual({ latitude: 51.51, bearing: 10, day: 4, city: 'london' });
    expect(cleanSunSite({ latitude: 10, city: 'constructor' })).toEqual({ latitude: 10, bearing: 0, day: 172 });
    expect(cleanSunSite({ bearing: 4 })).toBeNull();
    expect(cleanSunSite('north')).toBeNull();
    expect(cleanSunSite(null)).toBeNull();
    expect(cleanSunSite({ latitude: Number.POSITIVE_INFINITY })).toBeNull();
  });

  it('reads the day and the date, or null without a site', () => {
    expect(siteDayOfYear({})).toBeNull();
    expect(siteDate({})).toBeNull();
    expect(siteDayOfYear({ sunSite: { latitude: 0, bearing: 0, day: 32 } })).toBe(32);
    const date = siteDate({ sunSite: { latitude: 0, bearing: 0, day: 32 } });
    expect(date?.getUTCMonth()).toBe(1);
    expect(date?.getUTCDate()).toBe(1);
  });

  it('numbers the days of the year', () => {
    expect(dayOfYearOf(new Date(2026, 0, 1))).toBe(1);
    expect(dayOfYearOf(new Date(2026, 11, 31))).toBe(365);
    expect(dayOfYearOf(new Date(2024, 11, 31))).toBe(365);
    expect(dayOfYearOf(new Date(2024, 2, 1))).toBe(60);
    expect(dateOfDay(365).getUTCDate()).toBe(31);
    expect(clampDay(0)).toBe(1);
  });

  it('lists cities with real latitudes', () => {
    expect(SITE_CITIES.length).toBeGreaterThanOrEqual(10);
    for (const city of SITE_CITIES) expect(Math.abs(SITE_CITY_LATITUDES[city])).toBeLessThan(70);
  });
});
