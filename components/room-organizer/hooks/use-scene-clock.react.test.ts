// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { createEditorViewStore } from './editor-view-store';
import { useSceneClock } from './use-scene-clock';

describe('useSceneClock', () => {
  afterEach(() => vi.useRealTimers());

  it('steps the hour, wrapping round midnight both ways, with a stable callback', () => {
    const store = createEditorViewStore(makeViewSettings({ timeOfDay: 23 }));
    const { result, rerender } = renderHook(() => useSceneClock(store));
    const first = result.current;
    act(() => result.current(2));
    expect(store.getState().view.timeOfDay).toBe(1);
    act(() => result.current(-3));
    expect(store.getState().view.timeOfDay).toBe(22);
    rerender();
    expect(result.current).toBe(first);
  });

  it('the auto cycle runs a quarter hour every 250 ms while on, and stops when off', () => {
    vi.useFakeTimers();
    const store = createEditorViewStore(makeViewSettings({ timeOfDay: 12 }));
    renderHook(() => useSceneClock(store));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(store.getState().view.timeOfDay).toBe(12);
    act(() => store.getState().actions.setAutoCycleLighting(true));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(store.getState().view.timeOfDay).toBe(13);
    act(() => store.getState().actions.setAutoCycleLighting(false));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(store.getState().view.timeOfDay).toBe(13);
  });
});
