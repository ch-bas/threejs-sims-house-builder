import { describe, expect, it } from 'vitest';
import {
  CLOSE_RANGE,
  CLOSE_RANGE_OUT,
  DISPLACE_MARGIN,
  PHOTO_RANGE,
  MAX_SHARP_BODIES,
  PHOTO_RANGE_OUT,
  SHARP_LINGER_SECONDS,
  sharpBodiesFor,
  sharpBodiesToFree,
  sharpMode,
  wantsSharp,
} from './sharp-people';

const base = { photo: false, exploring: false, phone: false, tier: 'medium' as const, view2D: false };

describe('sharpMode (#1208)', () => {
  it('is photo in photo mode, close in EXPLORE, off otherwise', () => {
    expect(sharpMode(base)).toBeNull();
    expect(sharpMode({ ...base, exploring: true })).toBe('close');
    expect(sharpMode({ ...base, photo: true })).toBe('photo');
    expect(sharpMode({ ...base, photo: true, exploring: true })).toBe('photo');
  });

  it('never on a phone, the Low tier or the 2D plan', () => {
    expect(sharpMode({ ...base, photo: true, phone: true })).toBeNull();
    expect(sharpMode({ ...base, photo: true, tier: 'low' })).toBeNull();
    expect(sharpMode({ ...base, exploring: true, view2D: true })).toBeNull();
    expect(sharpMode({ ...base, photo: true, tier: 'high' })).toBe('photo');
  });
});

describe('wantsSharp (#1208)', () => {
  it('in photo mode takes the people in view within range, and lets go past the wider one', () => {
    expect(wantsSharp('photo', PHOTO_RANGE, true, false)).toBe(true);
    expect(wantsSharp('photo', PHOTO_RANGE + 0.5, true, false)).toBe(false);
    expect(wantsSharp('photo', PHOTO_RANGE + 0.5, true, true)).toBe(true);
    expect(wantsSharp('photo', PHOTO_RANGE_OUT + 0.1, true, true)).toBe(false);
    expect(wantsSharp('photo', 2, false, true)).toBe(false);
  });

  it('in EXPLORE takes the people close in view, and keeps one turned away from until it is further', () => {
    expect(wantsSharp('close', CLOSE_RANGE, true, false)).toBe(true);
    expect(wantsSharp('close', CLOSE_RANGE, false, false)).toBe(false);
    expect(wantsSharp('close', CLOSE_RANGE + 1, true, false)).toBe(false);
    expect(wantsSharp('close', CLOSE_RANGE + 1, false, true)).toBe(true);
    expect(wantsSharp('close', CLOSE_RANGE_OUT + 0.1, true, true)).toBe(false);
  });

  it('never with the mode off or no distance', () => {
    expect(wantsSharp(null, 1, true, true)).toBe(false);
    expect(wantsSharp('close', Number.NaN, true, true)).toBe(false);
  });
});

describe('sharpBodiesToFree (#1208)', () => {
  const unworn = new Map([
    ['female', 0],
    ['male', 5],
  ]);

  it('frees a body nobody has worn for the linger, never one worn', () => {
    const worn = new Set(['male2']);
    expect(sharpBodiesToFree(['female', 'male', 'male2'], worn, unworn, SHARP_LINGER_SECONDS, 'close')).toEqual(['female']);
    expect(sharpBodiesToFree(['female', 'male', 'male2'], worn, unworn, SHARP_LINGER_SECONDS + 5, 'photo')).toEqual(['female', 'male']);
  });

  it('frees every unworn body at once when the mode ends', () => {
    expect(sharpBodiesToFree(['female', 'male', 'female2'], new Set(), unworn, 1, null)).toEqual(['female', 'male', 'female2']);
  });

  it('starts the linger now for a body with no time yet', () => {
    expect(sharpBodiesToFree(['female3'], new Set(), new Map(), 100, 'close')).toEqual([]);
  });

  it('caps the bodies held, not only those worn: past the cap the unworn furthest away go at once', () => {
    const loaded = ['female', 'male', 'female2', 'male2', 'female3', 'male3'];
    const worn = new Set(['female', 'male', 'female2']);
    const distances = new Map([
      ['male2', 9],
      ['female3', 12],
    ]);
    // Six held, four allowed: male3 (no wearer in range) and female3 (furthest) go, male2 lingers.
    expect(sharpBodiesToFree(loaded, worn, new Map(), 1, 'photo', distances).sort()).toEqual(['female3', 'male3']);
    // Never a worn one, even over the cap.
    expect(sharpBodiesToFree(loaded, new Set(loaded), new Map(), 1, 'photo', distances)).toEqual([]);
    // Within the cap an unworn body lingers.
    expect(sharpBodiesToFree(['female', 'male'], new Set(['female']), new Map(), 1, 'photo')).toEqual([]);
  });
});

describe('sharpBodiesFor (#1208)', () => {
  it('gives the nearest people\'s bodies first, up to the cap', () => {
    const wanted = ['female', 'male', 'female2', 'male2', 'female3', 'male3'].map((body, i) => ({ body, distance: 10 - i }));
    expect([...sharpBodiesFor(wanted)].sort()).toEqual(['female2', 'female3', 'male2', 'male3']);
    expect(sharpBodiesFor(wanted).size).toBe(MAX_SHARP_BODIES);
  });

  it('lets people who share a body share it past the cap', () => {
    const wanted = [
      { body: 'female', distance: 1 },
      { body: 'male', distance: 2 },
      { body: 'female', distance: 9 },
    ];
    expect([...sharpBodiesFor(wanted, new Set(), 2)]).toEqual(['female', 'male']);
    expect(sharpBodiesFor([{ body: 'male4', distance: 3 }], new Set(), 0).size).toBe(0);
  });

  it('keeps a worn body at the cap unless a newcomer is nearer by the margin', () => {
    const worn = new Set(['female', 'male', 'female2', 'male2']);
    const at = (fifth: number) => [
      { body: 'female', distance: 2 },
      { body: 'male', distance: 3 },
      { body: 'female2', distance: 4 },
      { body: 'male2', distance: 6 },
      { body: 'female3', distance: fifth },
    ];
    // Just nearer than the farthest worn one: no swap (ranks 4 and 5 used to flip).
    expect(sharpBodiesFor(at(5.9), worn)).toEqual(worn);
    expect(sharpBodiesFor(at(6 - DISPLACE_MARGIN), worn)).toEqual(worn);
    // Clearly nearer: it takes the farthest one's place.
    expect([...sharpBodiesFor(at(6 - DISPLACE_MARGIN - 0.1), worn)].sort()).toEqual(['female', 'female2', 'female3', 'male']);
    // Nothing worn: plain nearest first.
    expect([...sharpBodiesFor(at(5.9))].sort()).toEqual(['female', 'female2', 'female3', 'male']);
  });
});
