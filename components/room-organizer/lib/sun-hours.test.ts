import { describe, expect, it } from 'vitest';
import { measureCpu } from './__testfixtures__/cpu-time';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { sunDay } from './solar';
import { cachedRoomSunHours, letsSunIn, roomSunHours, roundedSunHours, sunHoursColour } from './sun-hours';
import type { FurnitureItem, InteriorWall, RoomLayout, SunSite } from './types';

const LONDON_JUNE: SunSite = { latitude: 51.5, bearing: 0, day: 172 };

/** A window in the outside wall on `side` of an 8 × 8 house, at `along` metres from the middle. */
function windowOn(side: 'north' | 'south' | 'east' | 'west', along = 0, id = `w-${side}-${along}`): FurnitureItem {
  const at = {
    north: { x: along, z: -4, rotation: 0 },
    south: { x: along, z: 4, rotation: Math.PI },
    east: { x: 4, z: along, rotation: Math.PI / 2 },
    west: { x: -4, z: along, rotation: -Math.PI / 2 },
  }[side];
  return makeItem({ id, type: 'window', name: 'Window', width: 1.2, depth: 0.12, height: 1.2, position: { x: at.x, z: at.z }, rotation: at.rotation });
}

/** An 8 × 8 house split down the middle (x = 0) into a west and an east room. */
function twoRooms(items: FurnitureItem[]): RoomLayout {
  const wall: InteriorWall = { id: 'split', x1: 0, z1: -4, x2: 0, z2: 4 };
  return makeLayout({ floors: [makeFloor({ items, interiorWalls: [wall] })] });
}

const hoursAt = (layout: RoomLayout, x: number, site: SunSite = LONDON_JUNE) =>
  roomSunHours(layout, 0, site).find((entry) => entry.room.anchor.x * x > 0)?.hours ?? Number.NaN;

describe('sun hours per room (#1106)', () => {
  it('counts only windows and glazed doors', () => {
    expect(letsSunIn({ type: 'window' })).toBe(true);
    expect(letsSunIn({ type: 'door', openingStyle: 'french' })).toBe(true);
    expect(letsSunIn({ type: 'door' })).toBe(false);
    expect(letsSunIn({ type: 'door', openingStyle: 'barn' })).toBe(false);
    expect(letsSunIn({ type: 'sofa' })).toBe(false);
  });

  it('gives a room without windows no sun', () => {
    const rooms = roomSunHours(twoRooms([]), 0, LONDON_JUNE);
    expect(rooms).toHaveLength(2);
    for (const room of rooms) expect(room.hours).toBe(0);
  });

  it('gives an east room the morning and a west room the evening', () => {
    const layout = twoRooms([windowOn('east'), windowOn('west')]);
    const east = hoursAt(layout, 1);
    const west = hoursAt(layout, -1);
    // Each sees the sun from rise (or set) until it swings past its wall: about half the day.
    const { sunrise, sunset } = sunDay(51.5, 172);
    const daylight = (sunset ?? 0) - (sunrise ?? 0);
    expect(east).toBeGreaterThan(daylight * 0.4);
    expect(east).toBeLessThan(daylight * 0.6);
    expect(west).toBeCloseTo(east, 0);
  });

  it('gives a south window more winter sun than a north one in the north, and the reverse in the south', () => {
    const layout = twoRooms([windowOn('south', 2), windowOn('north', -2)]);
    const winter: SunSite = { latitude: 51.5, bearing: 0, day: 355 };
    expect(hoursAt(layout, 1, winter)).toBeGreaterThan(6);
    expect(hoursAt(layout, -1, winter)).toBe(0);
    const sydney: SunSite = { latitude: -33.9, bearing: 0, day: 172 };
    expect(hoursAt(layout, -1, sydney)).toBeGreaterThan(hoursAt(layout, 1, sydney));
  });

  it('turns with the street bearing', () => {
    // The street faces south: the plan's north wall now faces south.
    const layout = twoRooms([windowOn('north', -2)]);
    const winter: SunSite = { latitude: 51.5, bearing: 180, day: 355 };
    expect(hoursAt(layout, -1, winter)).toBeGreaterThan(6);
  });

  it('counts nothing in a polar night and nearly the whole day in a midnight sun through three walls', () => {
    const layout = twoRooms([windowOn('north', -2), windowOn('south', -2), windowOn('east'), windowOn('west')]);
    expect(hoursAt(layout, -1, { latitude: 85, bearing: 0, day: 355 })).toBe(0);
    // Only while the sun stands due east, along the north and south walls, does none come in.
    expect(hoursAt(layout, -1, { latitude: 85, bearing: 0, day: 172 })).toBeGreaterThan(22);
  });

  it('ignores a window in a partition', () => {
    const partition = makeItem({ id: 'inner', type: 'window', position: { x: 0, z: 0 }, rotation: Math.PI / 2 });
    for (const room of roomSunHours(twoRooms([partition]), 0, LONDON_JUNE)) expect(room.hours).toBe(0);
  });

  it('remembers its answer per storey object until the site changes', () => {
    const layout = twoRooms([windowOn('east')]);
    const first = cachedRoomSunHours(layout, 0, LONDON_JUNE);
    expect(cachedRoomSunHours(layout, 0, { ...LONDON_JUNE })).toBe(first);
    expect(cachedRoomSunHours(layout, 0, { ...LONDON_JUNE, day: 10 })).not.toBe(first);
  });

  it('is quick enough to run on a plan repaint', () => {
    const items = Array.from({ length: 24 }, (_, i) => windowOn(i % 2 ? 'north' : 'south', -3.5 + (i % 12) * 0.6, `w${i}`));
    const { cpuMs } = measureCpu(() => {
      for (let i = 0; i < 20; i++) roomSunHours(twoRooms(items), 0, LONDON_JUNE);
    });
    expect(cpuMs).toBeLessThan(400);
  });

  it('colours none cool and a long day warm, and rounds labels to the half hour', () => {
    const [r0, , b0] = sunHoursColour(0);
    const [r1, , b1] = sunHoursColour(12);
    expect(b0).toBeGreaterThan(r0);
    expect(r1).toBeGreaterThan(b1);
    expect(roundedSunHours(5.26)).toBe(5.5);
    expect(roundedSunHours(5.2)).toBe(5);
  });
});
