// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeFloor, makeItem, makeLayout, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { GARDEN_DAY_HOURS, parseGardens } from '../lib/garden-care';
import { gardenChoreSpots } from '../lib/garden-chores';
import { resetTourPhaseForTests } from '../lib/tour-session';
import { createEditorViewStore } from './editor-view-store';
import { GARDEN_STORAGE_KEY, gardenChoreWanted, resetGardenStoreForTests } from './garden-store';
import { useGardenLife } from './use-garden';

const outside = makeItem({ id: 'out', type: 'flowerbed', width: 1.2, depth: 0.6, height: 0.3, position: { x: 0, z: 6 } });
const inside = makeItem({ id: 'in', type: 'flowerbed', width: 1.2, depth: 0.6, height: 0.3, position: { x: 0, z: 0 } });
const upstairs = makeItem({ id: 'up', type: 'flowerbed', width: 1.2, depth: 0.6, height: 0.3, position: { x: 0, z: 6 } });
const layout = makeLayout({ id: 'house', width: 8, height: 8, floors: [makeFloor({ items: [outside, inside] }), makeFloor({ id: 'first', items: [upstairs] })] });
const water = (item: typeof outside) => gardenChoreSpots([item]).find((spot) => spot.care === 'water')!;
const day = () => parseGardens(localStorage.getItem(GARDEN_STORAGE_KEY)).get('house')?.day ?? 0;

function mount() {
  const store = createEditorViewStore(makeViewSettings({ timeOfDay: 12, weather: 'clear' }));
  const hook = renderHook(() => useGardenLife(store, layout));
  const hour = (timeOfDay: number) => act(() => store.getState().actions.setView((view) => ({ ...view, timeOfDay })));
  return { store, hook, hour };
}

describe('the garden over time (#1122)', () => {
  beforeEach(() => {
    localStorage.clear();
    resetTourPhaseForTests();
    resetGardenStoreForTests();
  });
  afterEach(() => resetGardenStoreForTests());

  it('runs only with the time cycle in EXPLORE: not in Build, not for a slider drag', () => {
    const { store, hour } = mount();
    hour(12.25);
    act(() => store.getState().actions.setGameMode('live'));
    hour(12.5);
    act(() => store.getState().actions.setAutoCycleLighting(true));
    hour(12.75);
    hour(13);
    window.dispatchEvent(new Event('pagehide'));
    expect(day()).toBeCloseTo(0.5 / GARDEN_DAY_HOURS);
    act(() => store.getState().actions.setAutoCycleLighting(false));
    hour(13.25);
    window.dispatchEvent(new Event('pagehide'));
    expect(day()).toBeCloseTo(0.5 / GARDEN_DAY_HOURS);
  });

  it('writes on pagehide and on unmount', () => {
    const { store, hook, hour } = mount();
    act(() => {
      store.getState().actions.setGameMode('live');
      store.getState().actions.setAutoCycleLighting(true);
    });
    hour(12.25);
    // Waiting its short delay…
    expect(localStorage.getItem(GARDEN_STORAGE_KEY)).toBeNull();
    // …but written at once when the page goes.
    window.dispatchEvent(new Event('pagehide'));
    expect(day()).toBeCloseTo(0.25 / GARDEN_DAY_HOURS);
    hour(12.5);
    expect(day()).toBeCloseTo(0.25 / GARDEN_DAY_HOURS);
    hook.unmount();
    expect(day()).toBeCloseTo(0.5 / GARDEN_DAY_HOURS);
  });

  it('lets only the bed out on the ground storey’s lot go thirsty', () => {
    const { store } = mount();
    act(() => {
      store.getState().actions.setGameMode('live');
      store.getState().actions.setAutoCycleLighting(true);
    });
    // A garden day and more, a quarter hour at a time.
    for (let step = 1; step <= GARDEN_DAY_HOURS * 4; step += 1) {
      act(() => store.getState().actions.setView((view) => ({ ...view, timeOfDay: (view.timeOfDay + 0.25) % 24 })));
    }
    expect(gardenChoreWanted(water(outside))).toBe(true);
    expect(gardenChoreWanted(water(inside))).toBe(false);
    expect(gardenChoreWanted(water(upstairs))).toBe(false);
  });
});
