import { describe, expect, it } from 'vitest';
import { makeItem } from './__testfixtures__/fixtures';
import { gardenChoreSpots } from './garden-chores';
import {
  DAY_WEATHER_ODDS, SEASONS, decorSeason, foliageOfType, houseSeason, inSeason, passedMidnight, pickDayWeather,
  seasonFoliage, seasonFoliageHex, seasonGroundColor, seasonOfDay,
} from './seasons';

describe('seasons (#1121)', () => {
  it('reads meteorological seasons, flipped south of the equator', () => {
    expect(seasonOfDay(15)).toBe('winter');
    expect(seasonOfDay(100)).toBe('spring');
    expect(seasonOfDay(172)).toBe('summer');
    expect(seasonOfDay(280)).toBe('autumn');
    expect(seasonOfDay(340)).toBe('winter');
    expect(seasonOfDay(172, -33.9)).toBe('winter');
    expect(seasonOfDay(15, -33.9)).toBe('summer');
  });

  it("takes the true sun's date with a site, else today's", () => {
    expect(houseSeason({ sunSite: { latitude: 51.5, bearing: 0, day: 280 } }, new Date(2026, 6, 1))).toEqual({ season: 'autumn', source: 'site' });
    expect(houseSeason({ sunSite: { latitude: -33.9, bearing: 0, day: 172 } }, new Date(2026, 6, 1))).toEqual({ season: 'winter', source: 'site' });
    expect(houseSeason({}, new Date(2026, 11, 6))).toEqual({ season: 'winter', source: 'today' });
    expect(houseSeason({}, new Date(2026, 6, 1))).toEqual({ season: 'summer', source: 'today' });
  });

  it('keeps summer as drawn, bares deciduous crowns and flowers in winter, frosts evergreens', () => {
    expect(seasonFoliage(0x3e7a2e, 'deciduous', 'summer')).toEqual({ color: 0x3e7a2e, visible: true });
    expect(seasonFoliage(0x3e7a2e, 'deciduous', 'winter').visible).toBe(false);
    expect(seasonFoliage(0xff0000, 'flower', 'winter').visible).toBe(false);
    expect(seasonFoliage(0x2b5a2a, 'evergreen', 'winter').visible).toBe(true);
    const autumn = seasonFoliage(0x3e7a2e, 'deciduous', 'autumn').color;
    expect((autumn >> 16) & 0xff).toBeGreaterThan((autumn >> 8) & 0xff);
    expect(seasonFoliageHex('#2E7D32', 'hedge', 'summer')).toBe('#2e7d32');
    expect(seasonFoliageHex('#2E7D32', 'deciduous', 'autumn')).not.toBe('#2e7d32');
  });

  it('lets snow lie only in winter', () => {
    expect(seasonGroundColor('clear', 'summer')).toBe(0x6a9445);
    expect(seasonGroundColor('snow', 'summer')).toBe(seasonGroundColor('rain', 'summer'));
    const luma = (hex: number) => ((hex >> 16) & 255) + ((hex >> 8) & 255) + (hex & 255);
    expect(luma(seasonGroundColor('clear', 'winter'))).toBeGreaterThan(luma(seasonGroundColor('clear', 'summer')) * 2);
  });

  it('draws snow only in winter and rain most in autumn', () => {
    for (const season of SEASONS) {
      const odds = DAY_WEATHER_ODDS[season];
      expect(odds.clear + odds.rain + odds.snow).toBeCloseTo(1);
      if (season !== 'winter') expect(odds.snow).toBe(0);
    }
    expect(Math.max(...SEASONS.map((s) => DAY_WEATHER_ODDS[s].rain))).toBe(DAY_WEATHER_ODDS.autumn.rain);
    expect(pickDayWeather('summer', () => 0.999)).toBe('rain');
    expect(pickDayWeather('winter', () => 0.99)).toBe('snow');
    expect(pickDayWeather('autumn', () => 0)).toBe('clear');
  });

  it('sees the cycle pass midnight, not a drag back', () => {
    expect(passedMidnight(23.75, 0)).toBe(true);
    expect(passedMidnight(23.5, 0.25)).toBe(true);
    expect(passedMidnight(20, 2)).toBe(false);
    expect(passedMidnight(10, 10.25)).toBe(false);
  });

  it('lists seasonal pieces in their season only', () => {
    expect(decorSeason('pumpkin')).toBe('autumn');
    expect(decorSeason('constructor')).toBeNull();
    expect(inSeason('pumpkin', 'autumn')).toBe(true);
    expect(inSeason('pumpkin', 'winter')).toBe(false);
    expect(inSeason('snowman', 'winter')).toBe(true);
    expect(inSeason('sofa', 'winter')).toBe(true);
    expect(foliageOfType('tree')).toBe('deciduous');
    expect(foliageOfType('toString')).toBeNull();
  });

  it('gives a snowman a chore spot either side', () => {
    const spots = gardenChoreSpots([makeItem({ id: 's', type: 'snowman', width: 0.7, depth: 0.7, height: 1.5, position: { x: 1, z: 2 }, rotation: 0 })]);
    expect(spots.map((spot) => spot.care)).toEqual(['snowman', 'snowman']);
    expect(spots[0]!.z).toBeCloseTo(2 + 0.35 + 0.35);
    expect(spots[0]!.need).toBe('fun');
  });
});
