'use client';

import { useMemo, useRef, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useDialogFocus } from '../hooks/use-dialog-focus';
import { useT } from '../hooks/use-t';
import { moveInPay, rankedReasons } from '../lib/career/move-in';
import { findingText, residentNamer, wishLabel } from '../lib/career/move-in-text';
import { formatMoney } from '../lib/format';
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
 * moves, so reduced motion needs nothing of its own; the reveal
 * (move-in-reveal) lands the stars one by one before it.
 */
export function MoveInCard({ result, commission, onDone, residentName }: MoveInCardProps): JSX.Element {
  const t = useT();
  const dialogRef = useRef<HTMLDivElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const nameOf = useMemo(() => residentNamer(commission.residents, residentName), [commission.residents, residentName]);
  const { loved, bothered } = cardReasons(result.findings);
  const pay = moveInPay(commission, result);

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
          {[1, 2, 3].map((n) => (
            <span key={n} aria-hidden="true" style={{ color: n <= result.stars ? 'var(--pc-warn-amber)' : 'var(--pc-paper-faint)' }}>
              {n <= result.stars ? '★' : '☆'}
            </span>
          ))}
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

        <button ref={continueRef} type="button" className="pc-tile pc-tile--active" onClick={onDone} style={BUTTON}>
          {t('careerMoveIn.continue')}
        </button>
      </div>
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
