// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { resetSeasonTodayForTests, setSeasonsFollowToday } from '../lib/season-today';
import { createEditorViewStore } from './editor-view-store';
import { gardenSeason, resetGardenStoreForTests } from './garden-store';
import { useSeasonScene } from './use-seasons';
import type { SunSite } from '../lib/types';

const WINTER_SITE: SunSite = { latitude: 51.5, bearing: 0, day: 15 };

function mount(sunSite: SunSite | undefined) {
  const store = createEditorViewStore(makeViewSettings({ timeOfDay: 23.75, weather: 'clear' }));
  const hook = renderHook(() =>
    useSeasonScene({ viewStore: store, sunSite, enabled: false, sceneRef: { current: null }, invalidate: () => {}, requestShadowUpdate: () => {} })
  );
  const pastMidnight = () => act(() => store.getState().actions.setView((view) => ({ ...view, timeOfDay: (view.timeOfDay + 0.25) % 24 })));
  return { store, hook, pastMidnight };
}

describe('the season in the scene (#1121)', () => {
  beforeEach(() => {
    localStorage.clear();
    resetSeasonTodayForTests(new Date(2026, 0, 15));
    resetGardenStoreForTests();
    vi.spyOn(Math, 'random').mockReturnValue(0.99);
  });
  afterEach(() => vi.restoreAllMocks());

  it('has no season without a site or the switch: the house looks as before and no weather is drawn', () => {
    const { store, hook, pastMidnight } = mount(undefined);
    expect(hook.result.current).toBeNull();
    expect(gardenSeason()).toBeNull();
    act(() => {
      store.getState().actions.setGameMode('live');
      store.getState().actions.setAutoCycleLighting(true);
    });
    pastMidnight();
    expect(store.getState().view.weather).toBe('clear');
  });

  it('follows today when the device switch is on, in the device hemisphere', () => {
    const { hook } = mount(undefined);
    act(() => setSeasonsFollowToday(true));
    expect(hook.result.current).toBe('winter');
    expect(localStorage.getItem('standalone-room-organizer-seasons-today')).toBe('on');
  });

  it("draws a new day's weather only in EXPLORE with the cycle running", () => {
    const { store, pastMidnight } = mount(WINTER_SITE);
    act(() => store.getState().actions.setAutoCycleLighting(true));
    pastMidnight();
    expect(store.getState().view.weather).toBe('clear');
    act(() => {
      store.getState().actions.setGameMode('live');
      store.getState().actions.setView((view) => ({ ...view, timeOfDay: 23.75 }));
    });
    pastMidnight();
    expect(store.getState().view.weather).toBe('snow');
  });

  it('never draws over a weather the player picked this session', () => {
    const { store, pastMidnight } = mount(WINTER_SITE);
    act(() => {
      store.getState().actions.setGameMode('live');
      store.getState().actions.setAutoCycleLighting(true);
      store.getState().actions.setView((view) => ({ ...view, weather: 'rain' }));
      store.getState().actions.setView((view) => ({ ...view, weather: 'clear' }));
    });
    pastMidnight();
    expect(store.getState().view.weather).toBe('clear');
  });
});
