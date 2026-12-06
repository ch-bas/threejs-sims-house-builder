import { useMemo, useState } from 'react';
import { type Season, type SeasonSource, houseSeason } from '../lib/seasons';
import type { SunSite } from '../lib/types';

/**
 * The house's season (#1121): from the true sun's date when the house has a
 * site, else from today's date on this device (read once per mount).
 */
export function useHouseSeason(sunSite: SunSite | undefined): { season: Season; source: SeasonSource } {
  const [today] = useState(() => new Date());
  const siteKey = sunSite ? `${sunSite.day}|${sunSite.latitude}` : '';
  return useMemo(
    () => houseSeason(sunSite ? { sunSite } : {}, today),
    // The day and the hemisphere are all a season reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [siteKey, today]
  );
}
