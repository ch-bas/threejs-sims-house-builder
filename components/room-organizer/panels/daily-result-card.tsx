'use client';

import { useRef, useSyncExternalStore, type KeyboardEvent } from 'react';
import { useEvent } from '../hooks/use-event';
import { useT } from '../hooks/use-t';
import { beatsResult, scoreToBeat, subscribeScoreToBeat, type DailyResult } from '../lib/career/daily-result';
import { formatDayKey, shareDailyResult } from '../lib/career/daily-share';
import { formatMoney } from '../lib/format';
import { DailyStars } from './daily-stars';
import type { RoomLayout } from '../lib/types';

/** A held Enter or Space presses once, not once per repeat. */
function swallowRepeat(event: KeyboardEvent<HTMLButtonElement>): void {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
}

const noToBeat = (): null => null;

export interface DailyResultCardProps {
  result: DailyResult;
  /** The house handed over: the link opens it as a tour. */
  layout: RoomLayout;
  /** The day's most important finding, already in the shown language. */
  topReason?: string | null;
  /** A picture of the house (an image URL), when the reveal took one. */
  thumbnail?: string | null;
  streak: number;
  /** The result to compare with; by default the score to beat of the link this page opened. */
  toBeat?: DailyResult | null;
  /** Tests: send the result some other way. */
  share?: (layout: RoomLayout, result: DailyResult) => Promise<unknown>;
  onDone(): void;
}

/** After the daily brief's move-in day (#1027): the result, how it compares, and Share. */
export function DailyResultCard({ result, layout, topReason, thumbnail, streak, toBeat, share = shareDailyResult, onDone }: DailyResultCardProps): JSX.Element {
  const t = useT();
  const linked = useSyncExternalStore(subscribeScoreToBeat, toBeat === undefined ? scoreToBeat : noToBeat, noToBeat);
  const rival = toBeat === undefined ? linked : toBeat;
  const sameDay = rival !== null && rival.date === result.date ? rival : null;
  // A second tap while the sheet opens would fail, and read as a refusal.
  const sharing = useRef(false);
  const send = useEvent(() => {
    if (sharing.current) return;
    sharing.current = true;
    // Called in the click: the delivery starts inside the tap.
    void share(layout, result).finally(() => {
      sharing.current = false;
    });
  });
  return (
    <section
      aria-labelledby="pc-daily-result-title"
      className="pc-glass pc-glass--dark pc-daily-result"
      data-scene-occluder=""
      style={{ padding: '12px 14px', maxWidth: 360, color: 'var(--pc-paper)' }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 8 }}>
        <h2 id="pc-daily-result-title" className="pc-hud-header" style={{ fontSize: 11, margin: 0, flex: 1 }}>
          {t('careerDaily.resultTitle')}
        </h2>
        <span className="pc-blurb" style={{ fontSize: 11 }}>
          {formatDayKey(result.date)}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 10 }}>
        {thumbnail && (
          // eslint-disable-next-line @next/next/no-img-element -- a data URL of the scene, nothing for next/image to optimise
          <img src={thumbnail} alt={t('careerDaily.thumbnailAlt')} width={96} height={72} style={{ borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} />
        )}
        <div style={{ minWidth: 0 }}>
          <DailyStars stars={result.stars} size={24} />
          <dl style={{ margin: '6px 0 0', display: 'grid', gridTemplateColumns: 'auto auto', columnGap: 10, rowGap: 2, fontSize: 13 }}>
            <dt className="pc-blurb">{t('careerDaily.score')}</dt>
            <dd style={{ margin: 0, fontWeight: 800 }}>{result.score}</dd>
            <dt className="pc-blurb">{t('careerDaily.leftover')}</dt>
            <dd style={{ margin: 0, fontWeight: 800 }}>{formatMoney(result.leftover)}</dd>
          </dl>
        </div>
      </div>
      {topReason && (
        <p style={{ margin: '0 0 8px', fontSize: 13, lineHeight: 1.4 }}>
          <span className="pc-blurb" style={{ display: 'block', fontSize: 11 }}>
            {t('careerDaily.topReason')}
          </span>
          {topReason}
        </p>
      )}
      {sameDay && (
        <p role="status" style={{ margin: '0 0 8px', fontSize: 13, fontWeight: 700 }}>
          {beatsResult(result, sameDay) ? t('careerDaily.beatIt', { score: sameDay.score }) : t('careerDaily.missedIt', { score: sameDay.score })}
        </p>
      )}
      {streak > 0 && <p style={{ margin: '0 0 10px', fontSize: 13 }}>{t('careerDaily.streak', { count: streak })}</p>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="pc-tile pc-tile--active" style={{ flex: 1, padding: '8px 12px', borderRadius: 10, fontWeight: 800 }} onKeyDown={swallowRepeat} onClick={send}>
          {t('careerDaily.share')}
        </button>
        <button type="button" className="pc-tile" style={{ flex: 1, padding: '8px 12px', borderRadius: 10, fontWeight: 800 }} onKeyDown={swallowRepeat} onClick={onDone}>
          {t('careerDaily.continue')}
        </button>
      </div>
    </section>
  );
}
