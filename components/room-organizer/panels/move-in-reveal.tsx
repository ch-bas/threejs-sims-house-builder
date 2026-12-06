'use client';

import { useEffect, useMemo, useRef } from 'react';
import { finishMoveIn, skipMoveIn, useMoveInRevealView, type RevealTexts } from '../hooks/move-in-reveal-store';
import { BACK_LAYER, useBackDismiss } from '../hooks/use-back-dismiss';
import { useT } from '../hooks/use-t';
import { announce } from '../lib/announce';
import {
  clockText,
  eventsInOrder,
  landedCount,
  recentEvents,
  revealDayProgress,
  revealHour,
  revealPhase,
} from '../lib/career/move-in-reveal';
import { MoveInCard } from './move-in-card';
import type { Commission, HouseFinding, MoveInEvent } from '../lib/career/types';
import type { MessageId } from '../lib/i18n';

/**
 * The move-in reveal's card (#1030), at the bottom over the scene while the
 * household moves in: who they are and the clock while the day plays, the
 * latest of what they did, Skip. The day ends on the one rating screen,
 * the move-in card (#1023, `MoveInCard`): its stars land one by one with
 * the reveal's cues, with the reasons, the wishes, the pay and Continue,
 * which ends the reveal (`finishMoveIn`). Text is read at render time, so a
 * language switch mid-reveal re-says it all.
 */
export function MoveInReveal(): JSX.Element | null {
  // A new `t` per language: names and reasons are re-read on a switch.
  const t = useT();
  const { request, plan, elapsed } = useMoveInRevealView();
  const ordered = useMemo(() => (request ? eventsInOrder(request.result.events) : []), [request]);
  const phase = plan ? revealPhase(plan, elapsed) : 'arriving';
  // Android back skips the day, as Escape does; the rating waits for Continue (review #9).
  useBackDismiss(request !== null && phase !== 'rating', BACK_LAYER.dialog, skipMoveIn);

  // The rating is said once.
  const ratingSaid = useRef<number | null>(null);
  useEffect(() => {
    if (!request || phase !== 'rating' || ratingSaid.current === request.id) return;
    ratingSaid.current = request.id;
    announce(t('careerReveal.announce', { stars: request.result.stars }), { always: true });
  }, [request, phase, t]);

  if (!request || !plan) return null;
  const { commission, result, texts } = request;
  if (phase === 'rating') {
    // The reveal's class keeps the card on screen, and its buttons' keys working, while the HUD hides.
    return (
      <div className="pc-move-in-reveal">
        <MoveInCard
          result={result}
          commission={commission}
          onDone={finishMoveIn}
          starsLanded={landedCount(plan.starMs, elapsed)}
          {...(request.settled ? { settled: request.settled } : {})}
          {...(texts.resident ? { residentName: texts.resident } : {})}
        />
      </div>
    );
  }
  const names = residentNames(commission, texts, t);
  const household = texts.household?.(commission.householdKey) ?? t('careerReveal.householdFallback');
  const hour = revealHour(plan, elapsed);

  return (
    <section
      className="pc-glass pc-glass--dark pc-move-in-reveal"
      style={CARD}
      aria-label={t('careerReveal.region')}
      data-scene-occluder=""
    >
      <h2 style={TITLE}>{t('careerReveal.titleFor', { household })}</h2>
      <div style={ROW}>
        <span style={CLOCK}>{t('careerReveal.clock', { time: clockText(hour) })}</span>
        <div
          role="progressbar"
          aria-label={t('careerReveal.dayProgress')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(revealDayProgress(plan, elapsed) * 100)}
          style={BAR}
        >
          <div style={{ ...BAR_FILL, width: `${Math.round(revealDayProgress(plan, elapsed) * 100)}%` }} />
        </div>
      </div>
      {phase === 'arriving' ? (
        <p style={LINE}>{t('careerReveal.arriving')}</p>
      ) : (
        <ul style={LINES}>
          {recentEvents(ordered, hour).map((event, index, shown) => (
            <li key={`${event.hour}-${event.residentId}-${event.what}-${index}`} style={{ ...LINE, opacity: index === shown.length - 1 ? 1 : 0.72 }}>
              {eventLine(event, names, texts, t)}
            </li>
          ))}
        </ul>
      )}
      <div style={ACTIONS}>
        <button type="button" style={BUTTON_QUIET} onClick={skipMoveIn}>
          {t('careerReveal.skip')}
        </button>
      </div>
    </section>
  );
}

type Translate = ReturnType<typeof useT>;

/** Each resident's name, by id: the commission's names, else "Resident 1", "Resident 2", … */
function residentNames(commission: Commission, texts: RevealTexts, t: Translate): ReadonlyMap<string, string> {
  return new Map(commission.residents.map((resident, index) => [resident.id, texts.resident?.(resident) ?? t('careerReveal.residentFallback', { n: index + 1 })]));
}

const EVENT_MESSAGES: Readonly<Record<Exclude<MoveInEvent['what'], 'said'>, MessageId>> = {
  woke: 'careerReveal.woke',
  ate: 'careerReveal.ate',
  ateStanding: 'careerReveal.ateStanding',
  washed: 'careerReveal.washed',
  queued: 'careerReveal.queued',
  worked: 'careerReveal.worked',
  played: 'careerReveal.played',
  rested: 'careerReveal.rested',
  slept: 'careerReveal.slept',
  wentOutside: 'careerReveal.wentOutside',
};

function nameOf(names: ReadonlyMap<string, string>, id: string | undefined, t: Translate): string {
  return (id !== undefined ? names.get(id) : undefined) ?? t('careerReveal.residentFallback', { n: 1 });
}

function eventLine(event: MoveInEvent, names: ReadonlyMap<string, string>, texts: RevealTexts, t: Translate): string {
  const resident = nameOf(names, event.residentId, t);
  if (event.what === 'said') {
    const text = event.finding ? findingText(event.finding, texts, t) : '…';
    return t('careerReveal.said', { resident, text });
  }
  return t(EVENT_MESSAGES[event.what], { resident });
}

function findingText(finding: HouseFinding, texts: RevealTexts, t: Translate): string {
  return texts.finding?.(finding) ?? (finding.tone === 'good' ? t('careerReveal.findingGood') : t('careerReveal.findingBad'));
}



const CARD: React.CSSProperties = {
  position: 'fixed',
  left: '50%',
  bottom: 'max(16px, env(safe-area-inset-bottom))',
  transform: 'translateX(-50%)',
  zIndex: 45,
  width: 'min(420px, calc(100vw - 32px))',
  maxHeight: 'min(60vh, 520px)',
  overflowY: 'auto',
  padding: '12px 16px',
  color: 'var(--pc-paper)',
  fontSize: 13,
  lineHeight: 1.4,
};

const TITLE: React.CSSProperties = { margin: 0, fontFamily: 'var(--pc-font-display)', fontSize: 15, fontWeight: 700 };
const ROW: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 10, marginTop: 6 };
const CLOCK: React.CSSProperties = { fontVariantNumeric: 'tabular-nums', fontWeight: 700, whiteSpace: 'nowrap' };
const BAR: React.CSSProperties = { flex: 1, height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.18)', overflow: 'hidden' };
const BAR_FILL: React.CSSProperties = { height: '100%', background: 'var(--pc-sky)', transition: 'width 250ms linear' };
const LINES: React.CSSProperties = { listStyle: 'none', margin: '6px 0 0', padding: 0, display: 'grid', gap: 3 };
const LINE: React.CSSProperties = { margin: '6px 0 0' };
const ACTIONS: React.CSSProperties = { display: 'flex', justifyContent: 'flex-end', marginTop: 10 };
const BUTTON_BASE: React.CSSProperties = {
  borderRadius: 999,
  fontFamily: 'var(--pc-font-display)',
  fontWeight: 700,
  fontSize: 13,
  padding: '6px 14px',
  minHeight: 32,
  cursor: 'pointer',
};
const BUTTON_QUIET: React.CSSProperties = { ...BUTTON_BASE, border: '1px solid currentColor', background: 'transparent', color: 'inherit' };
