'use client';

import { useMemo, useRef, useState } from 'react';
import { useLengthUnit, useRoomEditor, useViewSettings } from '../contexts';
import { notWhileExploring, useExploring } from '../hooks/use-exploring';
import { useMediaQuery } from '../hooks/use-media-query';
import { useLanguage, useT } from '../hooks/use-t';
import { budgetOf, budgetRemaining } from '../lib/budget';
import { commissionFromRef, commissionTermsBroken } from '../lib/career/commissions';
import { householdLabel, residentLine, residentNames } from '../lib/career/names';
import { checkWishes, wishLabel, wishReason } from '../lib/career/wishes';
import { formatMoney } from '../lib/format';
import { COMPACT_DOCK_QUERY } from '../lib/hud-layout';
import { Icon } from '../plotcraft/icon';
import { smallText } from '../plotcraft/type-floor';
import { useCoveredByTopChip } from './challenge-chip';

export interface CommissionCardProps {
  /** Hand the house over: the move-in day takes it from here (#1023, #1030). Absent, the button says it is coming. */
  onHandOver?: () => void;
}

/**
 * The commission card (#1022), pinned where the challenge checklist sits
 * (a house has one or the other) while the house is built for a client:
 * who they are, the funds left, each wish ticking off live with what it
 * still lacks, and Hand over. Folded to its title on phones. Not in a
 * shared-link tour (the orchestrator leaves it out) nor on a walk, and it
 * steps aside while a tool's top chip would cover it.
 */
export function CommissionCard({ onHandOver }: CommissionCardProps): JSX.Element | null {
  const t = useT();
  const language = useLanguage();
  const unit = useLengthUnit();
  const { layout } = useRoomEditor();
  const view = useViewSettings('walkthroughMode', 'view2D');
  const compact = useMediaQuery(COMPACT_DOCK_QUERY);
  const exploring = useExploring();
  // null: the default for the viewport (open on desktop, folded on phones).
  const [open, setOpen] = useState<boolean | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const ref = layout.commission;
  const commission = useMemo(() => (ref ? commissionFromRef(ref) : null), [ref]);
  // The wishes read the whole house; their text is in the language and unit shown.
  const wishes = useMemo(
    () =>
      commission && language
        ? checkWishes(layout, commission).map((check) => ({ check, label: wishLabel(check.id, commission, layout, unit), reason: wishReason(check, unit) }))
        : [],
    [layout, commission, language, unit]
  );
  const walking = view.walkthroughMode && !view.view2D;
  const shown = commission !== null && !walking;
  const covered = useCoveredByTopChip(boxRef, shown);
  if (!commission || !shown) return null;
  const expanded = open ?? !compact;
  const household = householdLabel(commission.householdKey, commission.residents.length);
  const met = wishes.filter((wish) => wish.check.met).length;
  const terms = commissionTermsBroken(layout, commission);
  const remaining = budgetRemaining(layout) ?? 0;
  return (
    <div
      ref={boxRef}
      className="pc-glass pc-glass--dark"
      role="region"
      aria-label={t('careerOffers.cardLabel', { names: residentNames(commission.residents) })}
      style={{ ...CARD, ...(compact ? CARD_COMPACT : {}), ...(covered ? { visibility: 'hidden' } : {}) }}
      {...(covered ? { 'aria-hidden': true } : { 'data-scene-occluder': '' })}
    >
      <button
        type="button"
        className="pc-challenge-toggle"
        style={HEADER}
        aria-expanded={expanded}
        {...(expanded ? { 'aria-controls': BODY_ID } : {})}
        onClick={() => setOpen(!expanded)}
        title={expanded ? t('careerOffers.fold') : t('careerOffers.show')}
      >
        <Icon name="target" size={14} />
        <span style={{ flex: 1, textAlign: 'left' }}>{household}</span>
        <span style={{ color: met === wishes.length ? MET_GREEN : 'var(--pc-sky)' }} aria-label={t('careerOffers.wishesMet', { met, total: wishes.length })}>
          {`${met}/${wishes.length}`}
        </span>
      </button>
      {expanded && (
        <div id={BODY_ID}>
          <p style={RESIDENTS}>{commission.residents.map(residentLine).join(' · ')}</p>
          {/* A daily brief played again (#1027): practice, never paid */}
          {commission.practice && (
            <p style={PRACTICE} data-practice="">
              {t('careerDaily.practiceCard')}
            </p>
          )}
          <p style={FUNDS}>{t('careerOffers.fundsLeft', { amount: formatMoney(remaining), funds: formatMoney(budgetOf(layout)) })}</p>
          <ul style={LIST} aria-label={t('careerOffers.wishes')}>
            {wishes.map(({ check, label, reason }) => (
              <li key={check.id} style={WISH}>
                <span aria-hidden="true" style={check.met ? MARK_MET : MARK}>
                  {check.met ? '✓' : ''}
                </span>
                <span>
                  <span style={{ color: check.met ? MET_GREEN : 'var(--pc-paper)' }}>
                    {label}
                    <span className="sr-only">{check.met ? t('careerOffers.wishMet') : t('careerOffers.wishNotYet')}</span>
                  </span>
                  {reason && <span style={REASON}>{reason}</span>}
                </span>
              </li>
            ))}
          </ul>
          {terms !== null && <p style={HINT}>{t('careerOffers.outsideTerms', { terms })}</p>}
          <button
            type="button"
            className="pc-tile"
            style={HAND_OVER}
            // Outside the client's terms nothing is handed over (#1129): the button says why.
            disabled={!onHandOver || exploring || terms !== null}
            title={
              exploring
                ? notWhileExploring()
                : terms !== null
                  ? t('careerOffers.outsideTerms', { terms })
                  : onHandOver
                    ? t('careerOffers.handOver')
                    : t('careerOffers.handOverLater')
            }
            onClick={onHandOver}
          >
            {t('careerOffers.handOver')}
          </button>
        </div>
      )}
    </div>
  );
}

const BODY_ID = 'pc-commission-body';

/** Met wishes: the challenge checklist's green, 5.9:1 over the dark glass on white. */
const MET_GREEN = '#9BE87F';

const CARD: React.CSSProperties = {
  position: 'absolute',
  top: 84,
  left: 16,
  zIndex: 30,
  width: 260,
  padding: '6px 10px 8px',
  borderRadius: 14,
  fontFamily: 'var(--pc-font-display)',
  fontSize: 12,
  color: 'var(--pc-paper)',
};

/** Phones: under the walls pill, clear of the camera pad on the left, as narrow as the title. */
const CARD_COMPACT: React.CSSProperties = {
  top: 'calc(var(--pc-top-pills-bottom, 60px) + 8px)',
  left: 'auto',
  right: 8,
  width: 'auto',
  maxWidth: 'min(280px, calc(100vw - 96px))',
  maxHeight: 'calc(100dvh - var(--pc-top-pills-bottom, 60px) - 180px)',
  overflowY: 'auto',
};

const HEADER: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  width: '100%',
  minHeight: 28,
  background: 'none',
  border: 'none',
  padding: 0,
  color: 'inherit',
  font: 'inherit',
  fontWeight: 700,
  cursor: 'pointer',
};

const RESIDENTS: React.CSSProperties = { margin: '2px 0 2px', fontSize: 11, fontWeight: 500, lineHeight: 1.35, color: 'var(--pc-paper-soft)' };

const FUNDS: React.CSSProperties = { margin: '0 0 4px', fontSize: 11, fontWeight: 600, color: 'var(--pc-paper)' };

/** The practice run's note: the sky accent, as the wishes still to meet. */
const PRACTICE: React.CSSProperties = { margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: 'var(--pc-sky)' };

const LIST: React.CSSProperties = { listStyle: 'none', margin: '4px 0 2px', padding: 0, display: 'grid', gap: 4 };

const WISH: React.CSSProperties = { display: 'flex', alignItems: 'baseline', gap: 6, fontWeight: 500, lineHeight: 1.3 };

const REASON: React.CSSProperties = { display: 'block', fontSize: 11, color: 'var(--pc-paper-soft)' };

const MARK: React.CSSProperties = {
  flex: 'none',
  width: 12,
  height: 12,
  borderRadius: 999,
  border: '1.5px solid var(--pc-paper)',
  transform: 'translateY(1px)',
};

const MARK_MET: React.CSSProperties = {
  ...MARK,
  border: 'none',
  background: '#2E7D32',
  color: '#fff',
  fontSize: smallText(9),
  lineHeight: '12px',
  textAlign: 'center',
  fontWeight: 700,
};

const HINT: React.CSSProperties = { margin: '4px 0 2px', fontSize: 11, fontWeight: 500, color: 'var(--pc-paper-soft)' };

const HAND_OVER: React.CSSProperties = {
  marginTop: 6,
  width: '100%',
  minHeight: 34,
  borderRadius: 10,
  fontWeight: 700,
  fontSize: 12,
  cursor: 'pointer',
};
