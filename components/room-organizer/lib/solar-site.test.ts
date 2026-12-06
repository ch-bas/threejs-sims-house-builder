import { describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { describePlacement } from './announce';
import { layoutToDxf } from './plan-export/dxf';
import { layoutToSvg } from './plan-export/svg';
import { isNightHour, northArrowTurn, sitePresetHour, sunDay, trueCompassSide } from './solar';
import { cachedRoomSunHours } from './sun-hours';
import type { InteriorWall, SunSite } from './types';

// What a true-sun site (#1106) changes beyond the light: compass names,
// north arrows, the hour presets and the walk's night. Without a site,
// every one of them is as before.

const EAST_FACING: SunSite = { latitude: 51.5, bearing: 90, day: 172 };

describe('compass sides', () => {
  it('names the side a wall really faces, to the nearest point', () => {
    expect(trueCompassSide('north', null)).toBe('north');
    expect(trueCompassSide('north', EAST_FACING)).toBe('east');
    expect(trueCompassSide('east', EAST_FACING)).toBe('south');
    expect(trueCompassSide('west', { bearing: 200 })).toBe('east');
    expect(trueCompassSide('south', { bearing: 314 })).toBe('east');
  });

  it('speaks the true side in placement lines, and the plan side without a site', () => {
    const sofa = makeItem({ name: 'Sofa', width: 2, depth: 1, position: { x: -2, z: -1 } });
    const house = { width: 8, height: 6 };
    expect(describePlacement(sofa, house)).toBe('Sofa, 1 m from the west wall, 1.5 m from the north wall.');
    expect(describePlacement(sofa, { ...house, sunSite: EAST_FACING })).toBe('Sofa, 1 m from the north wall, 1.5 m from the east wall.');
  });
});

describe('north arrows', () => {
  it('turn to true north with a site and stay put without', () => {
    expect(northArrowTurn(null)).toBe(0);
    expect(northArrowTurn(EAST_FACING)).toBe(90);
    const plain = makeLayout();
    const sited = makeLayout({ sunSite: EAST_FACING });
    const floor = plain.floors[0]!;
    const arrow = (svg: string) => /<g class="north-arrow"[^>]*>(.*?)<\/g>(?:<\/g>)?/.exec(svg)?.[1] ?? '';
    expect(arrow(layoutToSvg(plain, floor))).not.toContain('rotate(');
    expect(arrow(layoutToSvg(sited, floor))).toContain('<g transform="rotate(-90 ');
    // DXF: the same file without a site; the arrow's head moves with one.
    expect(layoutToDxf(plain, floor)).toBe(layoutToDxf(makeLayout(), floor));
    expect(layoutToDxf(sited, floor)).not.toBe(layoutToDxf(plain, floor));
  });
});

describe('hours that read the true sun', () => {
  it('puts Dawn and Dusk at the true sunrise and sunset', () => {
    const { sunrise, sunset } = sunDay(EAST_FACING.latitude, EAST_FACING.day);
    expect(sitePresetHour('dawn', 6, EAST_FACING)).toBeCloseTo(sunrise ?? 0, 1);
    expect(sitePresetHour('dusk', 18, EAST_FACING)).toBeCloseTo(sunset ?? 0, 1);
    expect(sitePresetHour('noon', 12, EAST_FACING)).toBe(12);
    expect(sitePresetHour('dawn', 6, null)).toBe(6);
    expect(sitePresetHour('dusk', 18, { latitude: 80, bearing: 0, day: 172 })).toBe(18);
  });

  it('shows night by the clock without a site and by the sun with one', () => {
    expect([5.5, 6, 18.5, 19, 23].map((hour) => isNightHour(hour, null))).toEqual([true, false, false, true, true]);
    // A London June evening is still light at 19:30; a December one is dark at 17:30.
    expect(isNightHour(19.5, EAST_FACING)).toBe(false);
    expect(isNightHour(17.5, { ...EAST_FACING, day: 355 })).toBe(true);
  });
});

describe('sun hours follow the stairs below (#1106)', () => {
  it('refreshes an upper storey when the stairs downstairs move', () => {
    const wall: InteriorWall = { id: 'split', x1: 0, z1: -4, x2: 0, z2: 4 };
    const stairs = (x: number) => makeItem({ id: 'st', type: 'stairs', name: 'Stairs', width: 1.2, depth: 2.4, height: 3, position: { x, z: 0 } });
    const upper = makeFloor({ id: 'up', name: 'First', interiorWalls: [wall] });
    const before = makeLayout({ floors: [makeFloor({ items: [stairs(-2)] }), upper] });
    const after = { ...before, floors: [makeFloor({ items: [stairs(2)] }), upper] };
    const first = cachedRoomSunHours(before, 1, EAST_FACING);
    const moved = cachedRoomSunHours(after, 1, EAST_FACING);
    expect(moved).not.toBe(first);
    // The stairwell's hole is in the other room now.
    const holeSide = (rooms: typeof first) => rooms.flatMap((entry) => (entry.room.holes ?? []).map((hole) => Math.sign(hole[0]!.x)));
    expect(holeSide(first)).toEqual([-1]);
    expect(holeSide(moved)).toEqual([1]);
  });
});
