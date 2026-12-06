import { useEffect, useMemo } from 'react';
import { growsType } from '../lib/garden-care';
import { advanceGardenClock, flushGarden, syncGarden } from './garden-store';
import type { EditorViewStore } from './editor-view-store';
import type { RoomLayout } from '../lib/types';

/** Hours of a forward clock step that count as time passing: the cycle's and the clock steps', not a slider jump. */
const MAX_STEP_HOURS = 1;

/**
 * The growing garden's life (#1122): keeps the house's plants in step with
 * its items, and runs the garden's clock as the scene's hour moves forward
 * in EXPLORE (24 hours a day; rain waters the beds). Nothing here edits
 * the house: the garden's state is kept beside it (hooks/garden-store).
 */
export function useGardenLife(viewStore: EditorViewStore, layout: Pick<RoomLayout, 'id' | 'floors'>): void {
  // Only the planting: a moved chair changes nothing here.
  const plantsKey = useMemo(
    () => JSON.stringify(layout.floors.flatMap((floor) => floor.items.filter((item) => growsType(item.type)).map((item) => [item.id, item.type]))),
    [layout.floors]
  );
  useEffect(() => {
    syncGarden(layout.id, (JSON.parse(plantsKey) as Array<[string, string]>).map(([id, type]) => ({ id, type })));
  }, [layout.id, plantsKey]);

  useEffect(
    () =>
      viewStore.subscribe((state, previous) => {
        if (state.gameMode !== 'live' || state.view.timeOfDay === previous.view.timeOfDay) return;
        const hours = (((state.view.timeOfDay - previous.view.timeOfDay) % 24) + 24) % 24;
        if (hours > 0 && hours <= MAX_STEP_HOURS) advanceGardenClock(hours / 24, state.view.weather === 'rain');
      }),
    [viewStore]
  );

  useEffect(() => {
    window.addEventListener('pagehide', flushGarden);
    return () => {
      window.removeEventListener('pagehide', flushGarden);
      flushGarden();
    };
  }, []);
}
