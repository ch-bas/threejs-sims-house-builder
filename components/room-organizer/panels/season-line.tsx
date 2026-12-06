'use client';

import { useHouseSeason, useSeasonsFollowToday } from '../hooks/use-house-season';
import { useLayoutStore } from '../hooks/use-layout-store';
import { useT } from '../hooks/use-t';
import { setSeasonsFollowToday } from '../lib/season-today';

/**
 * The season the house is in (#1121) and what drives it: the site's date
 * when the house has a site; else today's date when this device follows it
 * (its own switch, never stored in the house); else none, the house as it
 * always looked.
 */
export function SeasonLine(): JSX.Element {
  const t = useT();
  const sunSite = useLayoutStore((state) => state.layout.sunSite);
  const { season, source } = useHouseSeason(sunSite);
  const followToday = useSeasonsFollowToday();
  const name = season ? t(`seasons.${season}`) : '';
  return (
    <div className="space-y-1 text-xs text-muted-foreground" data-season={season ?? 'none'}>
      <p>{source === 'site' ? t('seasons.fromSite', { season: name }) : source === 'today' ? t('seasons.fromToday', { season: name }) : t('seasons.none')}</p>
      {source !== 'site' && (
        <label className="flex items-center gap-1">
          <input type="checkbox" checked={followToday} onChange={(event) => setSeasonsFollowToday(event.target.checked)} />
          {t('seasons.followToday')}
        </label>
      )}
    </div>
  );
}
