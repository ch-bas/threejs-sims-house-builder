/**
 * What the garden wants now (#1121): the walk asks before it offers a
 * garden chore. A module store: the season is set by the scene's season
 * effect (hooks/use-seasons), and the walk reads it live, never per item.
 */

import type { NeedSpot } from '../lib/npc-needs';
import type { Season } from '../lib/seasons';

let season: Season = 'summer';

/** The house's season, as the scene shows it. */
export function setGardenSeason(next: Season): void {
  season = next;
}

/** Whether a chore spot is wanted now: the snowman in winter. */
export function gardenChoreWanted(spot: Pick<NeedSpot, 'care' | 'itemId'>): boolean {
  if (spot.care === 'snowman') return season === 'winter';
  return false;
}

/** A walker did the chore at `spot`. */
export function gardenChoreDone(_spot: Pick<NeedSpot, 'care' | 'itemId'>): void {
  // Building the snowman changes nothing in the garden.
}
