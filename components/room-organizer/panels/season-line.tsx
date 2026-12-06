'use client';

import { useHouseSeason } from '../hooks/use-house-season';
import { useLayoutStore } from '../hooks/use-layout-store';
import { useT } from '../hooks/use-t';

/**
 * The season the house is in (#1121) and where it comes from: the true
 * sun's date when the house has a site, else today's date on this device.
 */
export function SeasonLine(): JSX.Element {
  const t = useT();
  const sunSite = useLayoutStore((state) => state.layout.sunSite);
  const { season, source } = useHouseSeason(sunSite);
  const name = t(`seasons.${season}`);
  return (
    <p className="text-xs text-muted-foreground" data-season={season}>
      {source === 'site' ? t('seasons.fromSite', { season: name }) : t('seasons.fromToday', { season: name })}
    </p>
  );
}
