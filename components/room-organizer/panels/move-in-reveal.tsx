'use client';

import { useEffect, useMemo, useRef } from 'react';
import { BACK_LAYER, useBackDismiss } from '../hooks/use-back-dismiss';
import { finishMoveIn, skipMoveIn, useMoveInRevealView, type RevealTexts } from '../hooks/use-move-in-reveal';
import { useReducedMotion } from '../hooks/use-reduced-motion';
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
  revealReasons,
} from '../lib/career/move-in-reveal';
import type { Commission, HouseFinding, MoveInEvent, WishId } from '../lib/career/types';
import type { MessageId } from '../lib/i18n';

/**
 * The move-in reveal's card (#1030), at the bottom over the scene while the
 * household moves in: who they are and the clock while the day plays, the
 * latest of what they did, Skip; then the stars landing one by one, the
 * reasons sliding in, the wishes, and Continue. Text is read at render
 * time, so a language switch mid-reveal re-says it all.
 */
export function MoveInReveal(): JSX.Element | null {
  // A new `t` per language: names and reasons are re-read on a switch.
  const t = useT();
  const reduced = useReducedMotion();
  const { request, plan, elapsed } = useMoveInRevealView();
  const ordered = useMemo(() => (request ? eventsInOrder(request.result.events) : []), [request]);
  const reasons = useMemo(() => (request ? revealReasons(request.result.findings) : []), [request]);
  const phase = plan ? revealPhase(plan, elapsed) : 'arriving';
  const settled = plan !== null && elapsed >= plan.settledMs;
  const continueRef = useRef<HTMLButtonElement>(null);
  // Android back skips the day, as Escape does; the rating waits for Continue (review #9).
  useBackDismiss(request !== null && phase !== 'rating', BACK_LAYER.dialog, skipMoveIn);

  // The rating is said once, and Continue takes focus once everything landed.
  const ratingSaid = useRef<number | null>(null);
  useEffect(() => {
    if (!request || phase !== 'rating' || ratingSaid.current === request.id) return;
    ratingSaid.current = request.id;
    announce(t('careerReveal.announce', { stars: request.result.stars }), { always: true });
  }, [request, phase, t]);
  const focused = useRef<number | null>(null);
  useEffect(() => {
    if (!request || !settled || focused.current === request.id) return;
    focused.current = request.id;
    continueRef.current?.focus({ preventScroll: true });
  }, [request, settled]);

  if (!request || !plan) return null;
  const { commission, result, texts } = request;
  const names = residentNames(commission, texts, t);
  const household = texts.household?.(commission.householdKey) ?? t('careerReveal.householdFallback');
  const hour = revealHour(plan, elapsed);
  const starsLanded = landedCount(plan.starMs, elapsed);
  const reasonsLanded = landedCount(plan.reasonMs, elapsed);
  const motion = reduced ? NO_MOTION : undefined;

  return (
    <section
      className="pc-glass pc-glass--dark pc-move-in-reveal"
      style={CARD}
      aria-label={t('careerReveal.region')}
      data-scene-occluder=""
    >
      <h2 style={TITLE}>{t('careerReveal.titleFor', { household })}</h2>
      {phase !== 'rating' ? (
        <>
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
        </>
      ) : (
        <>
          <p style={SUBTITLE}>{t('careerReveal.ratingTitle')}</p>
          <div style={STARS} role="img" aria-label={t('careerReveal.stars', { stars: result.stars })}>
            {[0, 1, 2].map((index) => {
              const earned = index < result.stars;
              const landed = earned && index < starsLanded;
              return (
                <span key={index} aria-hidden="true" style={{ ...STAR, ...(landed ? STAR_LANDED : earned ? STAR_WAITING : STAR_EMPTY), ...motion }}>
                  ★
                </span>
              );
            })}
          </div>
          <p style={SCORE}>{t('careerReveal.score', { score: Math.round(result.score) })}</p>
          {reasons.length > 0 && (
            <>
              <p style={SUBTITLE}>{t('careerReveal.reasonsTitle')}</p>
              <ul style={LINES}>
                {reasons.map((finding, index) => (
                  <li
                    key={`${finding.kind}-${index}`}
                    style={{ ...REASON, ...(index < reasonsLanded ? REASON_IN : REASON_OUT), ...motion }}
                    {...(index < reasonsLanded ? {} : { 'aria-hidden': true })}
                  >
                    <span aria-hidden="true" style={{ color: finding.tone === 'good' ? GOOD : BAD }}>
                      {finding.tone === 'good' ? '＋' : '－'}
                    </span>
                    <span>{findingLine(finding, names, texts, t)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {result.wishes.length > 0 && settled && (
            <>
              <p style={SUBTITLE}>{t('careerReveal.wishesTitle')}</p>
              <ul style={LINES}>
                {result.wishes.map((wish, index) => (
                  <li key={wish.id} style={REASON}>
                    <span aria-hidden="true" style={{ color: wish.met ? GOOD : BAD }}>
                      {wish.met ? '✓' : '✗'}
                    </span>
                    <span>
                      {wishLine(wish.id, index, texts, t)}
                      <span className="sr-only"> ({wish.met ? t('careerReveal.wishMet') : t('careerReveal.wishMissed')})</span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div style={ACTIONS}>
            <button
              ref={continueRef}
              type="button"
              style={{ ...BUTTON, ...(settled ? {} : { visibility: 'hidden' }) }}
              onClick={finishMoveIn}
              {...(settled ? {} : { 'aria-hidden': true, tabIndex: -1 })}
            >
              {t('careerReveal.continue')}
            </button>
          </div>
        </>
      )}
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

function findingLine(finding: HouseFinding, names: ReadonlyMap<string, string>, texts: RevealTexts, t: Translate): string {
  const text = findingText(finding, texts, t);
  return finding.residentId !== undefined && names.has(finding.residentId) ? t('careerReveal.said', { resident: nameOf(names, finding.residentId, t), text }) : text;
}

function wishLine(id: WishId, index: number, texts: RevealTexts, t: Translate): string {
  return texts.wish?.(id) ?? t('careerReveal.wishFallback', { n: index + 1 });
}

/** Good points: 9.8:1 on the dark glass. */
const GOOD = '#9BE87F';
/** Bad points: 6.1:1 on the dark glass. */
const BAD = '#FF9E8A';
const GOLD = '#FFC94A';

const NO_MOTION: React.CSSProperties = { transition: 'none' };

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
const SUBTITLE: React.CSSProperties = { margin: '10px 0 4px', fontWeight: 700, color: 'var(--pc-sky)' };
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
const BUTTON: React.CSSProperties = { ...BUTTON_BASE, border: '1px solid var(--pc-sky)', background: 'var(--pc-sky)', color: '#0b1220' };
const BUTTON_QUIET: React.CSSProperties = { ...BUTTON_BASE, border: '1px solid currentColor', background: 'transparent', color: 'inherit' };
const STARS: React.CSSProperties = { display: 'flex', gap: 8, fontSize: 34, lineHeight: 1, margin: '4px 0' };
const STAR: React.CSSProperties = { display: 'inline-block', transition: 'transform 380ms cubic-bezier(0.2, 1.6, 0.4, 1), opacity 200ms ease-out' };
const STAR_LANDED: React.CSSProperties = { color: GOLD, transform: 'scale(1)', opacity: 1 };
const STAR_WAITING: React.CSSProperties = { color: GOLD, transform: 'scale(1.9) translateY(-10px)', opacity: 0 };
const STAR_EMPTY: React.CSSProperties = { color: 'rgba(255,255,255,0.28)', transform: 'scale(1)', opacity: 1 };
const SCORE: React.CSSProperties = { margin: 0, opacity: 0.85, fontVariantNumeric: 'tabular-nums' };
const REASON: React.CSSProperties = { display: 'flex', gap: 6, alignItems: 'baseline', transition: 'transform 320ms ease-out, opacity 320ms ease-out' };
const REASON_IN: React.CSSProperties = { transform: 'translateX(0)', opacity: 1 };
const REASON_OUT: React.CSSProperties = { transform: 'translateX(-16px)', opacity: 0 };
