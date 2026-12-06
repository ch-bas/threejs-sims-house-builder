import { afterEach, describe, expect, it } from 'vitest';
import { measureCpu } from './__testfixtures__/cpu-time';
import { makeFloor, makeItem, makeLayout } from './__testfixtures__/fixtures';
import { setLanguage } from './i18n';
import {
  MOOD_HEARTS,
  WALKER_MOOD_SHIFT,
  houseRoomMoods,
  hueFamilies,
  moodFeel,
  moodReasonText,
  moodShiftAt,
  roomMood,
  roomMoodBadge,
  roomMoodLine,
  roomMoodSpoken,
  storeyMoodShifts,
  storeyRoomMoods,
  vividHue,
  walkerMoodShift,
} from './room-mood';
import type { FurnitureItem, RoomZone } from './types';

const at = (id: string, type: string, x: number, z: number, extra: Partial<FurnitureItem> = {}): FurnitureItem =>
  makeItem({ id, type, name: type, width: 0.5, depth: 0.5, height: 1, color: '#808080', position: { x, z }, ...extra });

// A 4 × 4 m room from (0, 0).
const zone = { x: 0, z: 0, w: 4, d: 4 };
const mood = (items: FurnitureItem[], area = 16) => roomMood({ zone, floorItems: items, area });
const keys = (items: FurnitureItem[]) => mood(items)?.reasons.map((reason) => [reason.key, reason.points]);

describe('roomMood (#1125)', () => {
  it('has no reading for a room with nothing in it, nor for one holding only openings, people or fittings', () => {
    expect(mood([])).toBeNull();
    expect(
      mood([
        at('d', 'door', 2, 0, { category: 'structure' }),
        at('p', 'person', 2, 2, { category: 'people' }),
        at('s', 'socket', 0, 2, { category: 'electronics' }),
        at('c', 'ceiling-light', 2, 2, { category: 'electronics' }),
      ])
    ).toBeNull();
    // Something outside the zone doesn't count either.
    expect(mood([at('sofa', 'sofa', 6, 6)])).toBeNull();
  });

  it('adds warm lamps and plants a point each, two at most, and names how many', () => {
    const lamps = [at('l1', 'lamp', 1, 1), at('l2', 'floor-lamp', 2, 1), at('l3', 'wall-light', 3, 1)];
    const reading = mood([...lamps, at('p', 'plant', 1, 3)])!;
    expect(reading.reasons).toEqual([
      { key: 'warmLamps', points: 2, count: 3 },
      { key: 'plants', points: 1, count: 1 },
    ]);
    expect(reading.hearts).toBe(3);
  });

  it('gives overhead light no point: only a lamp, a fire or candles are warm', () => {
    expect(mood([at('c', 'chandelier', 2, 2), at('p', 'pendant-light', 1, 1)])?.reasons).toEqual([]);
    expect(keys([at('f', 'fireplace', 2, 0.3), at('c', 'candles', 1, 1)])).toEqual([['fire', 1]]);
  });

  it('adds soft furnishings, a rug, curtains and a window on its edge', () => {
    const window = at('w', 'window', 2, -0.05, { category: 'structure' });
    expect(keys([at('s', 'armchair', 1, 1), at('r', 'rug', 2, 2), at('c', 'curtains', 2, 0.05), window])).toEqual([
      ['soft', 1],
      ['rug', 1],
      ['curtains', 1],
      ['window', 1],
    ]);
    // A window on another room's wall isn't this room's daylight.
    expect(keys([at('s', 'bed', 2, 2), at('w', 'window', 7, -0.05, { category: 'structure' })])).toEqual([['soft', 1]]);
  });

  it('takes a point for clutter: more pieces than the floor holds', () => {
    const many = Array.from({ length: 7 }, (_, i) => at(`c${i}`, 'chair', 0.3 + i * 0.5, 2));
    // 7 pieces on 4 m² is crowded; on 16 m² it isn't.
    expect(mood(many, 4)?.reasons).toEqual([{ key: 'clutter', points: -1, count: 7 }]);
    expect(mood(many, 16)?.reasons).toEqual([]);
    // A rug lies under everything: it is never clutter.
    const six = [...many.slice(0, 6), at('r', 'rug', 2, 2)];
    expect(mood(six, 4)?.reasons.map((reason) => reason.key)).toEqual(['rug']);
  });

  it('judges colours on three or more coloured pieces: one or two families go together, four clash', () => {
    const coloured = (colours: string[]) => colours.map((color, i) => at(`k${i}`, 'chair', 0.5 + i * 0.4, 2, { color }));
    expect(keys(coloured(['#1E88E5', '#1565C0', '#42A5F5']))).toEqual([['harmony', 1]]);
    expect(keys(coloured(['#1E88E5', '#E53935', '#43A047', '#FDD835']))).toEqual([['clash', -1]]);
    // Two coloured pieces aren't judged; greys and wood never are.
    expect(keys(coloured(['#1E88E5', '#E53935', '#808080', '#8B4513']))).toEqual([]);
    // A plant is green whatever the scheme.
    expect(keys([...coloured(['#1E88E5', '#1565C0', '#42A5F5']), at('p', 'plant', 3, 3, { color: '#228B22' })])).toEqual([
      ['plants', 1],
      ['harmony', 1],
    ]);
  });

  it('caps what adds at five hearts before what takes away, so a minus always counts', () => {
    const plenty = [
      at('l1', 'lamp', 1, 1), at('l2', 'lamp', 3, 1), at('f', 'candles', 2, 1), at('p1', 'plant', 1, 3), at('p2', 'cactus', 3, 3),
      at('s', 'sofa', 2, 3), at('r', 'rug', 2, 2), at('c', 'curtains', 2, 0.05),
    ];
    const clashing = ['#1E88E5', '#E53935', '#43A047', '#FDD835'].map((color, i) => at(`k${i}`, 'chair', 0.5 + i * 0.8, 1.5, { color }));
    const reading = mood([...plenty, ...clashing])!;
    expect(reading.reasons.at(-1)).toEqual({ key: 'clash', points: -1, count: 1 });
    expect(reading.hearts).toBe(MOOD_HEARTS - 1);
  });

  it('lists what adds before what takes away, and clamps to the hearts', () => {
    const items = Array.from({ length: 8 }, (_, i) => at(`c${i}`, 'chair', 0.3 + i * 0.45, 2));
    const reading = mood([...items, at('l', 'lamp', 1, 1)], 4)!;
    expect(reading.reasons.map((reason) => reason.points)).toEqual([1, -1]);
    expect(reading.hearts).toBe(0);
    const everything = [
      at('l1', 'lamp', 1, 1), at('l2', 'lamp', 3, 1), at('f', 'candles', 2, 1), at('p1', 'plant', 1, 3), at('p2', 'cactus', 3, 3),
      at('s', 'sofa', 2, 3), at('r', 'rug', 2, 2), at('c', 'curtains', 2, 0.05),
    ];
    expect(mood(everything)?.hearts).toBe(MOOD_HEARTS);
  });
});

describe('colour families', () => {
  it('reads vivid hues and leaves neutrals and wood out', () => {
    expect(vividHue('#FF0000')).toBeCloseTo(0);
    expect(vividHue('#0000ff')).toBeCloseTo(240);
    expect(vividHue('#808080')).toBeNull();
    expect(vividHue('#000000')).toBeNull();
    expect(vividHue('#FAFAFA')).toBeNull();
    // The catalogue's default woods, leathers, wooden tables and wheat curtains are neutral…
    for (const wood of ['#5D4037', '#3E2723', '#8B4513', '#795548', '#6D4C41', '#4E342E', '#CD853F', '#A0522D', '#F5DEB3']) expect(vividHue(wood), wood).toBeNull();
    // …a saturated mustard and a bright orange are colours.
    expect(vividHue('#e0c020')).not.toBeNull();
    expect(vividHue('#F4511E')).not.toBeNull();
    expect(vividHue('red')).toBeNull();
  });

  it('counts families round the wheel', () => {
    expect(hueFamilies(['#FF0000', '#FF1010'])).toBeNull();
    // 350° and 10° are one family across 0°.
    expect(hueFamilies(['#FF0040', '#FF2A00', '#FF0010'])).toBe(1);
    expect(hueFamilies(['#FF0000', '#0000FF', '#0010FF'])).toBe(2);
    // A rainbow with no gap anywhere is many families, not one.
    const rainbow = Array.from({ length: 12 }, (_, i) => hsl(i * 30));
    expect(hueFamilies(rainbow)).toBeGreaterThanOrEqual(4);
  });
});

describe('the reading in words', () => {
  afterEach(async () => {
    await setLanguage('en');
  });

  it('writes the badge with its feel and hearts', () => {
    expect(roomMoodBadge({ hearts: 5 })).toBe('Cosy ♥♥♥♥♥');
    expect(roomMoodBadge({ hearts: 2 })).toBe('Homely ♥♥♡♡♡');
    expect(roomMoodBadge({ hearts: 0 })).toBe('Bare ♡♡♡♡♡');
    expect(moodFeel(1)).toBe('bare');
    expect(moodFeel(4)).toBe('cosy');
  });

  it('explains each point', () => {
    expect(moodReasonText({ key: 'warmLamps', points: 2, count: 3 })).toBe('3 lamps with warm light (+2)');
    expect(moodReasonText({ key: 'warmLamps', points: 1, count: 1 })).toBe('1 lamp with warm light (+1)');
    expect(moodReasonText({ key: 'clutter', points: -1, count: 9 })).toBe('crowded: 9 pieces (−1)');
    // In words: the zone chip is a live region.
    expect(roomMoodLine({ hearts: 2, reasons: [{ key: 'rug', points: 1, count: 1 }, { key: 'window', points: 1, count: 1 }] })).toBe(
      'Homely (2 of 5 hearts): a rug (+1), daylight from a window (+1)'
    );
    expect(roomMoodLine({ hearts: 0, reasons: [] })).toBe('Bare (0 of 5 hearts): nothing adds to it yet');
    expect(roomMoodSpoken({ hearts: 4 })).toBe('Cosy (4 of 5 hearts)');
  });

  it('is written in the language shown', async () => {
    await setLanguage('de');
    expect(roomMoodBadge({ hearts: 4 })).toBe('Gemütlich ♥♥♥♥♡');
    expect(moodReasonText({ key: 'plants', points: 2, count: 2 })).toBe('2 Pflanzen (+2)');
  });
});

describe('storeys and walkers', () => {
  const living: RoomZone = { id: 'z1', name: 'Living', color: '#fff', x: 0, z: 0, w: 4, d: 4 };
  const empty: RoomZone = { id: 'z2', name: 'Hall', color: '#fff', x: 4, z: 0, w: 4, d: 4 };
  const cosy = [at('l1', 'lamp', 1, 1), at('l2', 'lamp', 3, 1), at('p1', 'plant', 1, 3), at('p2', 'plant', 3, 3), at('s', 'sofa', 2, 2)];

  it('reads every zone that holds something, storey by storey, kept while the storey is unchanged', () => {
    const layout = makeLayout({ floors: [makeFloor({ items: cosy, zones: [living, empty] })] });
    const moods = storeyRoomMoods(layout, 0);
    expect([...moods.keys()]).toEqual(['z1']);
    expect(moods.get('z1')?.hearts).toBe(5);
    expect(storeyRoomMoods(layout, 0)).toBe(moods);
    expect(houseRoomMoods(layout).map((entry) => [entry.floorIndex, entry.zone.id])).toEqual([[0, 'z1']]);
    expect(storeyRoomMoods(makeLayout(), 0).size).toBe(0);
  });

  it('moves a walker’s mood a little, by the room it stands in', () => {
    expect(walkerMoodShift(null)).toBe(0);
    expect(walkerMoodShift({ hearts: MOOD_HEARTS })).toBeCloseTo(WALKER_MOOD_SHIFT);
    // Only upward: a bare room gives no lift, and takes none away.
    expect(walkerMoodShift({ hearts: 0 })).toBe(0);
    expect(walkerMoodShift({ hearts: 1 })).toBe(0);
    expect(walkerMoodShift({ hearts: 3 })).toBeCloseTo(WALKER_MOOD_SHIFT / 2);
    const layout = makeLayout({ floors: [makeFloor({ items: cosy, zones: [living, empty] })] });
    const shifts = storeyMoodShifts(layout, 0);
    expect(moodShiftAt(shifts, 2, 2)).toBeCloseTo(WALKER_MOOD_SHIFT);
    // The empty hall has no reading, so it moves nobody; nor does the garden.
    expect(moodShiftAt(shifts, 6, 2)).toBe(0);
    expect(moodShiftAt(shifts, 20, 20)).toBe(0);
  });

  it('is cheap: a storey of 40 zones and 400 pieces in well under the frame', () => {
    const zones: RoomZone[] = Array.from({ length: 40 }, (_, i) => ({ id: `z${i}`, name: `Z${i}`, color: '#fff', x: (i % 8) * 2, z: Math.floor(i / 8) * 2, w: 2, d: 2 }));
    const items = Array.from({ length: 400 }, (_, i) => at(`i${i}`, i % 3 === 0 ? 'lamp' : 'chair', (i % 40) * 0.4, Math.floor(i / 40) * 1, { color: hsl(i * 37) }));
    const { cpuMs } = measureCpu(() => {
      for (let run = 0; run < 10; run++) storeyRoomMoods(makeLayout({ width: 16, height: 10, floors: [makeFloor({ items, zones })] }), 0);
    });
    expect(cpuMs / 10).toBeLessThan(20);
  });
});

function hsl(hue: number): string {
  const h = ((hue % 360) + 360) % 360;
  const f = (n: number): string => {
    const k = (n + h / 30) % 12;
    const value = 0.5 - 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
