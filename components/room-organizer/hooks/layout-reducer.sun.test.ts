import { describe, expect, it } from 'vitest';
import { makeLayout } from '../lib/__testfixtures__/fixtures';
import { SHOT_PRESETS, presetConditions, shotHour } from '../lib/photo-presets';
import { parseStoredLayout } from '../lib/schema';
import { sunDay } from '../lib/solar';
import { layoutReducer, type LayoutState } from './layout-reducer';
import type { SunSite } from '../lib/types';

// The true sun's site (#1106): an optional field on the house, set through
// the reducer and read back through the schema; absent, nothing changes.

const LONDON: SunSite = { latitude: 51.51, bearing: 0, day: 172, city: 'london' };
const start = (): LayoutState => ({ layout: makeLayout(), activeFloorIndex: 0 });

describe('setSunSite (#1106)', () => {
  it('sets, cleans and clears the site', () => {
    let state = layoutReducer(start(), { type: 'setSunSite', site: LONDON });
    expect(state.layout.sunSite).toEqual(LONDON);
    state = layoutReducer(state, { type: 'setSunSite', site: { latitude: 95, bearing: 370, day: 400 } });
    expect(state.layout.sunSite).toEqual({ latitude: 89, bearing: 10, day: 365 });
    state = layoutReducer(state, { type: 'setSunSite', site: null });
    expect('sunSite' in state.layout).toBe(false);
  });

  it('keeps identity for no change, so no undo entry or autosave', () => {
    const plain = start();
    expect(layoutReducer(plain, { type: 'setSunSite', site: null })).toBe(plain);
    const set = layoutReducer(plain, { type: 'setSunSite', site: LONDON });
    expect(layoutReducer(set, { type: 'setSunSite', site: { ...LONDON } })).toBe(set);
  });
});

describe('the site in saved data (#1106)', () => {
  it('round-trips through parseStoredLayout', () => {
    const parsed = parseStoredLayout(JSON.parse(JSON.stringify(makeLayout({ sunSite: LONDON }))));
    expect(parsed?.sunSite).toEqual(LONDON);
  });

  it('loads an old save without one unchanged', () => {
    const parsed = parseStoredLayout(JSON.parse(JSON.stringify(makeLayout())));
    expect(parsed).not.toBeNull();
    expect(parsed && 'sunSite' in parsed).toBe(false);
  });

  it('repairs a bad site instead of refusing the house', () => {
    const odd = parseStoredLayout({ ...makeLayout(), sunSite: { latitude: 'north' } });
    expect(odd).not.toBeNull();
    expect(odd && 'sunSite' in odd).toBe(false);
    const clamped = parseStoredLayout({ ...makeLayout(), sunSite: { latitude: -120, bearing: -45, day: 0, city: 'atlantis' } });
    expect(clamped?.sunSite).toEqual({ latitude: -89, bearing: 315, day: 1 });
  });
});

describe('photo presets on a true-sun site (#1106)', () => {
  const golden = SHOT_PRESETS.find((preset) => preset.id === 'golden')!;
  const midday = SHOT_PRESETS.find((preset) => preset.id === 'midday')!;

  it('keep their own hours without a site', () => {
    for (const preset of SHOT_PRESETS) expect(shotHour(preset, null)).toBe(preset.hour);
    expect(presetConditions(golden)).toEqual({ hour: golden.hour, weather: 'clear', autoCycle: false });
  });

  it('put the golden hour an hour before the true sunset', () => {
    const { sunset } = sunDay(LONDON.latitude, LONDON.day);
    expect(shotHour(golden, LONDON)).toBeCloseTo((sunset ?? 0) - 1, 0);
    expect(shotHour(golden, LONDON)).toBeGreaterThan(18.5);
    const winter = { ...LONDON, day: 355 };
    expect(shotHour(golden, winter)).toBeLessThan(15.5);
    expect(presetConditions(golden, winter).hour).toBe(shotHour(golden, winter));
    expect(shotHour(midday, winter)).toBe(midday.hour);
  });

  it('keep their hour on a day without a sunset', () => {
    expect(shotHour(golden, { latitude: 80, bearing: 0, day: 172 })).toBe(golden.hour);
  });
});
