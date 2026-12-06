'use client';

import { useMemo, useRef, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useDialogFocus } from '../hooks/use-dialog-focus';
import { useReducedMotion } from '../hooks/use-reduced-motion';
import { useT } from '../hooks/use-t';
import { payFor } from '../lib/career/career-store';
import { levelProgress } from '../lib/career/levels';
import { rankedReasons } from '../lib/career/move-in';
import { findingText, levelChangeText, residentNamer, wishLabel } from '../lib/career/move-in-text';
import { formatMoney } from '../lib/format';
import type { MoveInSettlement } from '../hooks/move-in-reveal-store';
import type { Commission, HouseFinding, MoveInResult, Resident } from '../lib/career/types';

/** How many reasons each list shows: the weightiest, as the result orders them. */
export const MOVE_IN_REASONS = 3;

export interface MoveInCardProps {
  readonly result: MoveInResult;
  readonly commission: Commission;
  /** Continue: the caller settles the career and closes the card. */
  readonly onDone: () => void;
  /** A resident's shown name (the commission track's name pool); "Resident 2" without it. */
  readonly residentName?: (resident: Resident) => string;
  /**
   * How many of the earned stars have landed (the move-in reveal lands them
   * one by one, each with a cue); all of them when absent.
   */
  readonly starsLanded?: number;
  /** What the career recorded (#1136): the reputation change and the level; absent for a practice run. */
  readonly settled?: MoveInSettlement;
}

/** The best and the worst points the card lists: findings that move the rating, most important first. */
export function cardReasons(findings: readonly HouseFinding[]): { loved: HouseFinding[]; bothered: HouseFinding[] } {
  // One line per kind, ranked by what the kind moved the score.
  const ranked = rankedReasons(findings);
  const loved = ranked.filter((r) => r.total > 0).slice(0, MOVE_IN_REASONS).map((r) => r.finding);
  const bothered = ranked.filter((r) => r.total < 0).slice(0, MOVE_IN_REASONS).map((r) => r.finding);
  return { loved, bothered };
}

/**
 * The move-in day's rating card (#1023): the stars, the score, what the
 * household loved and what bothered it (the client feedback, #1024), each
 * wish met or not, the fee and what the build left over. A modal: focus
 * moves in and stays, Escape or Continue calls `onDone`. Nothing on it
 * moves but the stars, which the move-in reveal lands one by one
 * (`starsLanded`; at once under reduced motion). It is the reveal's one
 * rating screen (#1030).
 */
export function MoveInCard({ result, commission, onDone, residentName, starsLanded = 3, settled }: MoveInCardProps): JSX.Element {
  const t = useT();
  const reduced = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const nameOf = useMemo(() => residentNamer(commission.residents, residentName), [commission.residents, residentName]);
  const { loved, bothered } = cardReasons(result.findings);
  // One pay rule: the career store's, which the hand-over settles with.
  const pay = payFor(commission, result);

  useDialogFocus(true, dialogRef, { initialFocusRef: continueRef, onEscape: onDone, trap: true, takeFocus: true });

  // Nothing behind the card hears a key while it is open; a held key presses nothing.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' || event.key === 'Tab') return;
    event.stopPropagation();
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  };

  const stars = t('careerMoveIn.starsLabel', { stars: result.stars });
  return (
    <div data-move-in-card="" style={BACKDROP}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pc-move-in-title"
        tabIndex={-1}
        className="pc-glass pc-glass--dark"
        onKeyDown={onKeyDown}
        style={CARD}
      >
        <h2 id="pc-move-in-title" style={TITLE}>
          {t('careerMoveIn.title')}
        </h2>
        <p role="img" aria-label={stars} title={stars} style={STARS}>
          {[1, 2, 3].map((n) => {
            const earned = n <= result.stars;
            // An earned star not landed yet waits above, invisible, then drops in.
            const waiting = earned && n > starsLanded;
            return (
              <span
                key={n}
                aria-hidden="true"
                style={{ ...STAR, ...(reduced ? NO_MOTION : {}), ...(waiting ? STAR_WAITING : {}), color: earned ? 'var(--pc-warn-amber)' : 'var(--pc-paper-faint)' }}
              >
                {earned ? '★' : '☆'}
              </span>
            );
          })}
        </p>
        <p className="pc-body" style={SCORE}>
          {t('careerMoveIn.score', { score: result.score })}
        </p>

        <section aria-labelledby="pc-move-in-feedback">
          <h3 id="pc-move-in-feedback" style={HEADING}>
            {t('careerMoveIn.feedback')}
          </h3>
          {loved.length > 0 && <Reasons label={t('careerMoveIn.loved')} findings={loved} good nameOf={nameOf} />}
          {bothered.length > 0 && <Reasons label={t('careerMoveIn.bothered')} findings={bothered} good={false} nameOf={nameOf} />}
        </section>

        {result.wishes.length > 0 && (
          <section aria-labelledby="pc-move-in-wishes">
            <h3 id="pc-move-in-wishes" style={HEADING}>
              {t('careerMoveIn.wishes')}
            </h3>
            <ul style={LIST}>
              {result.wishes.map((wish) => (
                <li key={wish.id} style={ROW}>
                  <span aria-hidden="true" style={{ ...MARK, color: wish.met ? GOOD : BAD }}>
                    {wish.met ? '✓' : '✗'}
                  </span>
                  <span>
                    {wishLabel(wish.id)}
                    <span className="sr-only"> ({t(wish.met ? 'careerMoveIn.wishMet' : 'careerMoveIn.wishMissed')})</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {result.dealbreaker && (
          <p className="pc-body" style={REFUSED}>
            {t('careerMoveIn.refused')}
          </p>
        )}
        {/* A daily brief's practice run (#1027): rated, never paid */}
        {commission.practice ? (
          <p className="pc-body" style={PRACTICE} data-practice="">
            {t('careerDaily.practiceNotPaid')}
          </p>
        ) : (
          <dl style={MONEY}>
            <div style={MONEY_ROW}>
              <dt>{t('careerMoveIn.fee', { stars: result.stars })}</dt>
              <dd style={MONEY_VALUE}>{formatMoney(pay.fee)}</dd>
            </div>
            <div style={MONEY_ROW}>
              <dt>{t('careerMoveIn.bonus')}</dt>
              <dd style={MONEY_VALUE}>{formatMoney(pay.bonus)}</dd>
            </div>
            <div style={{ ...MONEY_ROW, borderTop: '1px solid var(--pc-glass-stroke)', paddingTop: 4 }}>
              <dt style={{ fontWeight: 700 }}>{t('careerMoveIn.paid')}</dt>
              <dd style={MONEY_VALUE}>{formatMoney(pay.paid)}</dd>
            </div>
          </dl>
        )}
        {settled && !commission.practice && <Reputation settled={settled} />}

        <button ref={continueRef} type="button" className="pc-tile pc-tile--active" onClick={onDone} style={BUTTON}>
          {t('careerMoveIn.continue')}
        </button>
      </div>
    </div>
  );
}

/** The reputation the hand-over earned or cost, the level bar after it, and a level won or lost (#1136). */
function Reputation({ settled }: { settled: MoveInSettlement }): JSX.Element {
  const t = useT();
  const progress = levelProgress(settled.reputation);
  const towards = progress.next
    ? t('careerProgress.progressText', { into: progress.into, span: progress.span, level: progress.next.level })
    : t('careerProgress.topLevel');
  const change = levelChangeText(settled.levelBefore, settled.levelAfter);
  return (
    <div data-move-in-reputation="" style={REPUTATION}>
      <div style={MONEY_ROW}>
        <span style={{ fontWeight: 700 }}>{t('careerProgress.level', { level: settled.levelAfter })}</span>
        <span style={{ ...MONEY_VALUE, color: settled.reputationDelta < 0 ? BAD : settled.reputationDelta > 0 ? GOOD : 'var(--pc-paper)' }}>
          {t('careerProgress.reputationChange', { delta: settled.reputationDelta })}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={t('careerProgress.towardsNext')}
        aria-valuemin={0}
        aria-valuemax={progress.span || 1}
        aria-valuenow={progress.next ? progress.into : 1}
        aria-valuetext={towards}
        style={BAR}
      >
        <div style={{ ...BAR_FILL, width: `${progress.fraction * 100}%` }} />
      </div>
      <span style={{ fontSize: 12, color: 'var(--pc-paper-soft)' }}>{towards}</span>
      {change !== null && (
        <span style={{ fontSize: 12, fontWeight: 700, color: settled.levelAfter < settled.levelBefore ? BAD : GOOD }}>{change}</span>
      )}
    </div>
  );
}

function Reasons({ label, findings, good, nameOf }: { label: string; findings: readonly HouseFinding[]; good: boolean; nameOf: (id: string) => string }): JSX.Element {
  return (
    <>
      <p style={SUBHEADING}>{label}</p>
      <ul style={LIST}>
        {findings.map((finding, i) => (
          <li key={`${finding.kind}-${i}`} style={ROW}>
            <span aria-hidden="true" style={{ ...MARK, color: good ? GOOD : BAD }}>
              {good ? '+' : '−'}
            </span>
            <span>{findingText(finding, nameOf)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

// Text over the dark glass: paper (and these marks) reach 4.5:1 on it.
const GOOD = '#7ee2a8';
const BAD = '#ff9b8f';

const BACKDROP: CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(20, 30, 40, 0.45)',
  display: 'grid',
  placeItems: 'center',
  // Above the drawer (40) and the welcome modal (60); under a confirm (70).
  zIndex: 65,
  padding: 16,
};

const CARD: CSSProperties = {
  width: 'min(440px, 100%)',
  maxHeight: 'calc(100dvh - 32px)',
  overflowY: 'auto',
  padding: '18px 20px',
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  color: 'var(--pc-paper)',
};

const TITLE: CSSProperties = { margin: 0, fontFamily: 'var(--pc-font-display)', fontWeight: 700, fontSize: 17, textAlign: 'center' };
const STARS: CSSProperties = { margin: 0, fontSize: 34, lineHeight: 1, letterSpacing: 6, textAlign: 'center' };
const STAR: CSSProperties = { display: 'inline-block', transition: 'transform 380ms cubic-bezier(0.2, 1.6, 0.4, 1), opacity 200ms ease-out' };
const STAR_WAITING: CSSProperties = { transform: 'scale(1.9) translateY(-10px)', opacity: 0 };
const NO_MOTION: CSSProperties = { transition: 'none' };
const SCORE: CSSProperties = { margin: 0, fontSize: 13, textAlign: 'center', color: 'var(--pc-paper-soft)' };
const HEADING: CSSProperties = { margin: '4px 0 2px', fontFamily: 'var(--pc-font-display)', fontWeight: 700, fontSize: 14 };
const SUBHEADING: CSSProperties = { margin: '6px 0 2px', fontSize: 12, fontWeight: 700, color: 'var(--pc-paper-soft)' };
const LIST: CSSProperties = { margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 4 };
const ROW: CSSProperties = { display: 'flex', gap: 8, fontSize: 13, lineHeight: 1.4, overflowWrap: 'anywhere' };
const MARK: CSSProperties = { flexShrink: 0, width: 14, fontWeight: 700, textAlign: 'center' };
const REFUSED: CSSProperties = { margin: '4px 0 0', fontSize: 13, lineHeight: 1.45, fontWeight: 700, color: BAD };
const MONEY: CSSProperties = { margin: '4px 0 0', display: 'flex', flexDirection: 'column', gap: 2, fontSize: 13 };
const MONEY_ROW: CSSProperties = { display: 'flex', justifyContent: 'space-between', gap: 12 };
const MONEY_VALUE: CSSProperties = { margin: 0, fontVariantNumeric: 'tabular-nums', fontWeight: 700 };
const REPUTATION: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 };
const BAR: CSSProperties = { height: 6, borderRadius: 3, overflow: 'hidden', background: 'rgba(255, 255, 255, 0.18)' };
const BAR_FILL: CSSProperties = { height: '100%', background: GOOD };
const PRACTICE: CSSProperties = { margin: '4px 0 0', fontSize: 13, fontWeight: 700, color: 'var(--pc-sky)' };
const BUTTON: CSSProperties = {
  marginTop: 6,
  alignSelf: 'stretch',
  minHeight: 40,
  padding: '8px 14px',
  borderRadius: 12,
  fontFamily: 'var(--pc-font-display)',
  fontWeight: 700,
  fontSize: 14,
  cursor: 'pointer',
};
