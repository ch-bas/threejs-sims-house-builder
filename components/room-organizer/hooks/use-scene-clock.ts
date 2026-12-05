'use client';

import { useEffect } from 'react';
import { useStore } from 'zustand';
import { useEvent } from './use-event';
import type { EditorViewStore } from './editor-view-store';

/**
 * The scene's clock: the auto cycle advances the time of day at roughly one
 * in-game hour per second while on; the returned step moves it for `[` / `]`
 * and the touch walk HUD's clock (#688), wrapping round midnight.
 */
export function useSceneClock(viewStore: EditorViewStore): (deltaHours: number) => void {
  const autoCycleLighting = useStore(viewStore, (state) => state.autoCycleLighting);
  const { setView } = viewStore.getState().actions;
  // Advance the time-of-day at roughly 1 in-game hour per second when on.
  useEffect(() => {
    if (!autoCycleLighting) return undefined;
    const intervalId = window.setInterval(() => {
      setView((v) => ({ ...v, timeOfDay: (v.timeOfDay + 0.25) % 24 }));
    }, 250);
    return () => window.clearInterval(intervalId);
  }, [autoCycleLighting, setView]);

  return useEvent((deltaHours: number) => {
    setView((v) => ({ ...v, timeOfDay: (((v.timeOfDay + deltaHours) % 24) + 24) % 24 }));
  });
}
