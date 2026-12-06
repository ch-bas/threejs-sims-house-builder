import { useMemo, useSyncExternalStore } from 'react';
import { deviceHemisphere, seasonToday, seasonsFollowToday, subscribeSeasonsFollowToday } from '../lib/season-today';
import { type Season, type SeasonSource, houseSeason } from '../lib/seasons';
import type { SunSite } from '../lib/types';

/** Whether this device's seasons follow today's date (#1121); off unless switched on. */
export function useSeasonsFollowToday(): boolean {
  return useSyncExternalStore(subscribeSeasonsFollowToday, seasonsFollowToday, () => false);
}

/**
 * The house's season (#1121): from the true sun's date when the house has a
 * site; else from today's date when this device follows it; else none (the
 * house as it always looked). Today is read once per page (lib/season-today).
 */
export function useHouseSeason(sunSite: SunSite | undefined): { season: Season | null; source: SeasonSource } {
  const followToday = useSeasonsFollowToday();
  const siteKey = sunSite ? `${sunSite.day}|${sunSite.latitude}` : '';
  return useMemo(
    () => houseSeason(sunSite ? { sunSite } : {}, seasonToday(), followToday, followToday ? deviceHemisphere() : 1),
    // The day and the hemisphere are all a season reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [siteKey, followToday]
  );
}
