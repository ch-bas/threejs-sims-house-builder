import { useEffect, useMemo } from 'react';
import { isInsideBuilding } from '../lib/footprint';
import { GARDEN_DAY_HOURS, growsType } from '../lib/garden-care';
import { advanceGardenClock, flushGarden, syncGarden } from './garden-store';
import type { EditorViewStore } from './editor-view-store';
import type { RoomLayout } from '../lib/types';

/** Hours of a forward step of the running cycle that count as time passing (it steps a quarter hour). */
const MAX_STEP_HOURS = 1;

/**
 * The growing garden's life (#1122): keeps the house's plants in step with
 * its items, and runs the garden's clock while the time cycle runs in
 * EXPLORE (`GARDEN_DAY_HOURS` of it a garden day; rain waters the beds).
 * A slider drag, a preset or a clock step is the player's choice of hour,
 * not time passing. Nothing here edits the house: the garden's state is
 * kept beside it (hooks/garden-store).
 */
export function useGardenLife(viewStore: EditorViewStore, layout: Pick<RoomLayout, 'id' | 'floors' | 'width' | 'height' | 'cutout'>): void {
  // Only the planting and whether each is out on the ground storey's lot: a moved chair changes nothing here.
  const plantsKey = useMemo(
    () =>
      JSON.stringify(
        layout.floors.flatMap((floor, index) =>
          floor.items
            .filter((item) => growsType(item.type))
            .map((item) => [item.id, item.type, index === 0 && item.position !== undefined && !isInsideBuilding(layout, item.position.x, item.position.z)])
        )
      ),
    // The footprint's own fields: a new layout object alone moves no plant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout.floors, layout.width, layout.height, layout.cutout]
  );
  useEffect(() => {
    syncGarden(layout.id, (JSON.parse(plantsKey) as Array<[string, string, boolean]>).map(([id, type, exposed]) => ({ id, type, exposed })));
  }, [layout.id, plantsKey]);

  useEffect(
    () =>
      viewStore.subscribe((state, previous) => {
        if (state.gameMode !== 'live' || !state.autoCycleLighting || state.view.timeOfDay === previous.view.timeOfDay) return;
        const hours = (((state.view.timeOfDay - previous.view.timeOfDay) % 24) + 24) % 24;
        if (hours > 0 && hours <= MAX_STEP_HOURS) advanceGardenClock(hours / GARDEN_DAY_HOURS, state.view.weather === 'rain');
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
