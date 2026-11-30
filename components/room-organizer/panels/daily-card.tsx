'use client';

import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { useLengthUnit } from '../contexts/editor-view-context';
import { useEvent } from '../hooks/use-event';
import { useMediaQuery } from '../hooks/use-media-query';
import { useT } from '../hooks/use-t';
import { loadCareer, subscribeCareer } from '../lib/career/career-store';
import { dailyPlayed, dailyStreak, localDateKey, tryDailyCommission, type GenerateCommission } from '../lib/career/daily';
import { formatDayKey } from '../lib/career/daily-share';
import { formatMoney, formatSize } from '../lib/format';
import { COMPACT_DOCK_QUERY } from '../lib/hud-layout';
import { DailyStars } from './daily-stars';
import { HudCardClose } from './hud-card';
import type { CareerState, Commission, FinishedCommission } from '../lib/career/types';

/** A held Enter or Space presses once, not once per repeat. */
function swallowRepeat(event: KeyboardEvent<HTMLButtonElement>): void {
  if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
}

export interface DailyCardViewProps {
  /** Today's date key, YYYY-MM-DD. */
  today: string;
  /** Today's brief; null while it can't be made. */
  brief: Commission | null;
  streak: number;
  /** Today's finished brief, if any. */
  played: FinishedCommission | null;
  onStart(brief: Commission): void;
  onClose?(): void;
  /** Phones (the compact dock): the card starts folded to its title. */
  compact?: boolean;
}

const chip = {
  padding: '3px 8px',
  borderRadius: 999,
  background: 'rgba(255,255,255,0.1)',
  border: '1px solid rgba(255,255,255,0.18)',
  fontSize: 12,
  whiteSpace: 'nowrap',
} as const;

const DAILY_BODY_ID = 'pc-daily-body';

/** The folded card's title as its toggle: the heading's look, a phone-sized target. */
const FOLD_TOGGLE: React.CSSProperties = {
  display: 'block',
  width: '100%',
  minHeight: 28,
  background: 'none',
  border: 'none',
  padding: 0,
  color: 'inherit',
  font: 'inherit',
  letterSpacing: 'inherit',
  textTransform: 'inherit',
  textAlign: 'left',
  cursor: 'pointer',
};

/** The daily brief's card (#1027): who, where, how much, the streak and a start button. */
export function DailyCardView({ today, brief, streak, played, onStart, onClose, compact = false }: DailyCardViewProps): JSX.Element {
  const t = useT();
  const unit = useLengthUnit();
  const start = useEvent(() => {
    if (brief) onStart(brief);
  });
  // null: the default for the viewport (open on desktop, folded on phones), as the commission card.
  const [open, setOpen] = useState<boolean | null>(null);
  const expanded = open ?? !compact;
  const title = t('careerDaily.title');
  return (
    <section aria-labelledby="pc-daily-title" className="pc-glass pc-glass--dark pc-daily-card" data-scene-occluder="" style={{ padding: '12px 14px', maxWidth: 340, color: 'var(--pc-paper)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: expanded ? 6 : 0 }}>
        <h2 id="pc-daily-title" className="pc-hud-header" style={{ fontSize: 11, margin: 0, flex: 1 }}>
          {compact ? (
            <button
              type="button"
              className="pc-challenge-toggle"
              style={FOLD_TOGGLE}
              aria-expanded={expanded}
              {...(expanded ? { 'aria-controls': DAILY_BODY_ID } : {})}
              title={expanded ? t('careerDaily.fold') : t('careerDaily.show')}
              onClick={() => setOpen(!expanded)}
            >
              {title}
            </button>
          ) : (
            title
          )}
        </h2>
        <span className="pc-blurb" style={{ fontSize: 11 }}>
          {formatDayKey(today)}
        </span>
        {onClose && <HudCardClose label={t('careerDaily.close')} onClick={onClose} />}
      </div>
      {expanded && (
        <div id={DAILY_BODY_ID}>
          <p className="pc-blurb" style={{ margin: '0 0 8px', fontSize: 12, lineHeight: 1.4 }}>
            {t('careerDaily.intro')}
          </p>
          {brief ? (
            <ul aria-label={t('careerDaily.title')} style={{ listStyle: 'none', margin: '0 0 10px', padding: 0, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <li style={chip}>{t('careerDaily.residents', { count: brief.residents.length })}</li>
              <li style={chip}>{t('careerDaily.lot', { size: formatSize(brief.lot.width, brief.lot.depth, undefined, unit) })}</li>
              <li style={chip}>{t('careerDaily.floors', { count: brief.lot.floors })}</li>
              <li style={chip}>{t('careerDaily.budget', { amount: formatMoney(brief.budget) })}</li>
              <li style={chip}>{t('careerDaily.fee', { amount: formatMoney(brief.fee) })}</li>
              <li style={chip}>{t('careerDaily.wishes', { count: brief.wishes.length })}</li>
            </ul>
          ) : (
            <p role="status" style={{ margin: '0 0 10px', fontSize: 13 }}>
              {t('careerDaily.notReady')}
            </p>
          )}
          <p style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 700 }}>
            {streak > 0 ? t('careerDaily.streak', { count: streak }) : t('careerDaily.noStreak')}
          </p>
          {played && (
            <p role="status" style={{ margin: '0 0 10px', fontSize: 13, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <DailyStars stars={played.stars} size={16} />
              <span>{t('careerDaily.doneToday', { score: played.score })}</span>
            </p>
          )}
          <button
            type="button"
            className={`pc-tile${played ? '' : ' pc-tile--active'}`}
            style={{ width: '100%', padding: '8px 12px', borderRadius: 10, fontWeight: 800 }}
            disabled={!brief}
            onKeyDown={swallowRepeat}
            onClick={start}
          >
            {played ? t('careerDaily.playAgain') : t('careerDaily.start')}
          </button>
          {played && (
            <p className="pc-blurb" style={{ margin: '6px 0 0', fontSize: 12, lineHeight: 1.4 }} data-practice="">
              {t('careerDaily.practiceHint')}
            </p>
          )}
        </div>
        )}
    </section>
  );
}

export interface DailyCardProps {
  /** Start the brief: the commissions track's start path (a whole-house load). */
  onStart(brief: Commission): void;
  onClose?(): void;
  /** Tests: the clock and the generator. */
  now?: () => Date;
  generate?: GenerateCommission;
}

/** The career store's state, fresh on every change (other tabs too). */
function useCareer(): CareerState {
  const [career, setCareer] = useState<CareerState>(loadCareer);
  useEffect(() => subscribeCareer(() => setCareer(loadCareer())), []);
  return career;
}

/** Milliseconds from `at` to the next local midnight (a little after, so the date has turned). */
export function msToNextLocalMidnight(at: Date): number {
  const midnight = new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1);
  return Math.max(1_000, midnight.getTime() - at.getTime() + 500);
}

/**
 * Today's local date key, turning at local midnight: one timer at a time,
 * cleared on unmount, so an open card never offers yesterday's brief.
 */
function useToday(now: (() => Date) | undefined): string {
  const read = useEvent(() => (now ? now() : new Date()));
  const [today, setToday] = useState(() => localDateKey(read()));
  useEffect(() => {
    let timer = 0;
    const schedule = () => {
      const at = read();
      setToday(localDateKey(at));
      timer = window.setTimeout(schedule, msToNextLocalMidnight(at));
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [read]);
  return today;
}

/** The daily card with today's brief and the stored streak. */
export function DailyCard({ onStart, onClose, now, generate }: DailyCardProps): JSX.Element {
  const today = useToday(now);
  const compact = useMediaQuery(COMPACT_DOCK_QUERY);
  const career = useCareer();
  const brief = useMemo(() => tryDailyCommission(today, generate), [today, generate]);
  return (
    <DailyCardView
      today={today}
      brief={brief}
      streak={dailyStreak(career, today)}
      played={dailyPlayed(career, today)}
      onStart={onStart}
      compact={compact}
      {...(onClose ? { onClose } : {})}
    />
  );
}
