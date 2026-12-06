'use client';

import { useSyncExternalStore } from 'react';
import { useT } from '../hooks/use-t';
import { scoreToBeat, subscribeScoreToBeat } from '../lib/career/daily-result';
import { formatDayKey } from '../lib/career/daily-share';
import { formatMoney } from '../lib/format';
import { smallText } from '../plotcraft/type-floor';
import { DailyStars } from './daily-stars';

const none = (): null => null;

export interface DailyScoreToBeatProps {
  /** Today's date key (local). */
  today: string;
  /**
   * `box` under the name at the top left (desktop, tablet); `bar` one line
   * in the tour bar, which shows it only where the bar carries the name.
   */
  variant?: 'box' | 'bar';
}

/**
 * The tour's score to beat (#1027): shown under the toured house's name when
 * its link carried a daily-brief result, nothing otherwise.
 */
export function DailyScoreToBeat({ today, variant = 'box' }: DailyScoreToBeatProps): JSX.Element | null {
  const t = useT();
  const result = useSyncExternalStore(subscribeScoreToBeat, scoreToBeat, none);
  if (!result) return null;
  const line = t('careerDaily.toBeatLine', { score: result.score, leftover: formatMoney(result.leftover) });
  if (variant === 'bar') {
    // The bar's name line: hidden on desktop by its class, as the name is.
    return (
      <span className="pc-tour-bar__name pc-daily-to-beat" style={{ fontSize: 12, fontWeight: 700 }}>
        <DailyStars stars={result.stars} size={12} /> {t('careerDaily.toBeatBar', { score: result.score, leftover: formatMoney(result.leftover) })}
      </span>
    );
  }
  return (
    <span className="pc-daily-to-beat" style={{ display: 'block', marginTop: 6, fontSize: 12, lineHeight: 1.35, color: 'var(--pc-paper)' }}>
      <span className="pc-hud-header" style={{ display: 'block', fontSize: smallText(9), opacity: 0.85 }}>
        {t('careerDaily.toBeat')}
      </span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <DailyStars stars={result.stars} size={14} />
        <span style={{ fontWeight: 700 }}>{line}</span>
      </span>
      <span className="pc-blurb" style={{ display: 'block', fontSize: 11 }}>
        {result.date === today ? t('careerDaily.toBeatToday') : t('careerDaily.toBeatOther', { date: formatDayKey(result.date) })}
      </span>
    </span>
  );
}
