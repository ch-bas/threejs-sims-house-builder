'use client';

import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useLengthUnit } from '../contexts';
import { closeCommissionOffers, useCommissionOffers, type OffersRequest } from '../hooks/commission-offers-store';
import { useDialogFocus } from '../hooks/use-dialog-focus';
import { notWhileExploring, useExploring } from '../hooks/use-exploring';
import { useRefusal } from '../hooks/use-refusal';
import { useStartCommission } from '../hooks/use-start-commission';
import { useLanguage, useT } from '../hooks/use-t';
import { announce } from '../lib/announce';
import { EMPTY_CAREER, REROLL_FEE, careerSaveFailureMessage, hasFinishedId, loadCareer, offerSetSeed, offersRound, rerollOffers, rerollPrice, subscribeCareer } from '../lib/career/career-store';
import { offersFor } from '../lib/career/commissions';
import { levelFor } from '../lib/career/levels';
import { householdLabel, lotLabel, residentLine, residentNames, traitLabel } from '../lib/career/names';
import { wishForLine, wishLabel } from '../lib/career/wishes';
import { formatMoney, formatSize, type LengthUnit } from '../lib/format';
import { EDIT_KEYS } from '../lib/keymap';
import { Icon } from '../plotcraft/icon';
import type { Commission } from '../lib/career/types';

/**
 * The commission offers (#1022): three clients for the player's level, pick
 * one. A modal over the editor, opened through `openCommissionOffers()`;
 * taking a commission replaces the house through the whole-house load path
 * (`useStartCommission`), and the offers close once it has. Not while
 * exploring: the buttons say why.
 */
export function CommissionOffersHost(): JSX.Element | null {
  const request = useCommissionOffers();
  return request ? <CommissionOffers request={request} /> : null;
}

/** A seed for the offers when nobody gave one: the same all day for the same career, new after each finished job. */
function defaultSeed(): number {
  const day = Math.floor(Date.now() / 86_400_000);
  return day * 131 + loadCareer().history.length * 7;
}

function CommissionOffers({ request }: { request: OffersRequest }): JSX.Element {
  const t = useT();
  const language = useLanguage();
  const unit = useLengthUnit();
  const exploring = useExploring();
  const startCommission = useStartCommission();
  const dialogRef = useRef<HTMLDivElement>(null);
  const backdropPressRef = useRef(false);
  const [base] = useState(() => ({ level: request.level ?? levelFor(loadCareer().reputation).level, seed: request.seed ?? defaultSeed() }));
  const career = useSyncExternalStore(subscribeCareer, loadCareer, () => EMPTY_CAREER);
  const refuse = useRefusal();
  // The round is stored with the career (#1137): closing and opening the offers shows the same clients.
  const round = offersRound(career, base.seed);
  const price = rerollPrice(career, base.seed);
  const [busy, setBusy] = useState(false);
  // Never a client already handed over (#1022): the career history, read as the offers are made.
  const offers = useMemo(() => {
    const held = loadCareer();
    return offersFor(base.level, offerSetSeed(base.seed, round), (id) => hasFinishedId(held, id));
  }, [base, round]);

  // The first new set is free, the rest are paid from the career's earnings (#1133).
  const reroll = () => {
    const outcome = rerollOffers(base.seed);
    if (outcome.ok) return;
    if (outcome.reason === 'money') refuse(t('fixCareerA.rerollTooPoor', { amount: formatMoney(outcome.price), money: formatMoney(loadCareer().money) }));
    else refuse(careerSaveFailureMessage(outcome.failure));
  };

  useDialogFocus(true, dialogRef, { onEscape: closeCommissionOffers, trap: true, takeFocus: true, returnHome: 'keyboard' });

  const take = (commission: Commission) => {
    if (busy || exploring) return;
    setBusy(true);
    void startCommission(commission).then((started) => {
      setBusy(false);
      if (!started) return;
      closeCommissionOffers();
      announce(t('careerOffers.started', { names: residentNames(commission.residents) }));
    });
  };

  return (
    <div
      onPointerDown={(event) => {
        backdropPressRef.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        const fromBackdrop = backdropPressRef.current && event.target === event.currentTarget;
        backdropPressRef.current = false;
        if (fromBackdrop) closeCommissionOffers();
      }}
      style={BACKDROP}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pc-offers-title"
        aria-describedby="pc-offers-intro"
        tabIndex={-1}
        className="pc-glass pc-glass--dark"
        lang={language}
        onKeyDown={(event) => {
          // Escape and Tab belong to useDialogFocus; nothing else reaches the editor.
          if (event.key !== EDIT_KEYS.escape && event.key !== EDIT_KEYS.tab) event.stopPropagation();
        }}
        style={DIALOG}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <h2 id="pc-offers-title" style={TITLE}>
            {t('careerOffers.offersTitle')}
          </h2>
          <span className="pc-body" style={{ fontSize: 12, color: 'var(--pc-paper-soft)', marginLeft: 'auto', whiteSpace: 'nowrap' }}>
            {t('careerOffers.level', { level: base.level })}
          </span>
          <button type="button" className="pc-tile" aria-label={t('careerOffers.close')} title={t('careerOffers.close')} onClick={closeCommissionOffers} style={CLOSE}>
            <Icon name="close" size={16} />
          </button>
        </div>
        <p id="pc-offers-intro" className="pc-body" style={INTRO}>
          {t('careerOffers.offersIntro')}
        </p>
        <ul style={GRID} aria-label={t('careerOffers.offersTitle')}>
          {offers.map((commission) => (
            <li key={commission.id} style={{ display: 'flex' }}>
              <OfferCard commission={commission} unit={unit} disabled={busy || exploring} onTake={() => take(commission)} />
            </li>
          ))}
        </ul>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="pc-tile" style={SECONDARY} title={t('fixCareerA.otherClientsHelp', { amount: formatMoney(REROLL_FEE) })} onClick={reroll}>
            {price === 0 ? t('careerOffers.otherClients') : t('fixCareerA.otherClientsPrice', { amount: formatMoney(price) })}
          </button>
        </div>
      </div>
    </div>
  );
}

function OfferCard({ commission, unit, disabled, onTake }: { commission: Commission; unit: LengthUnit; disabled: boolean; onTake(): void }): JSX.Element {
  const t = useT();
  const exploring = useExploring();
  const household = householdLabel(commission.householdKey, commission.residents.length);
  const { lot } = commission;
  const footprint = { width: lot.width, height: lot.depth };
  const titleId = `pc-offer-${commission.id}`;
  return (
    <article aria-labelledby={titleId} style={CARD}>
      <h3 id={titleId} style={CARD_TITLE}>
        {household}
      </h3>
      <ul style={RESIDENTS} aria-label={t('careerOffers.residents')}>
        {commission.residents.map((resident) => (
          <li key={resident.id} style={{ lineHeight: 1.35 }}>
            <span style={{ fontWeight: 700, color: 'var(--pc-paper)' }}>{residentLine(resident)}</span>
            <span style={{ color: 'var(--pc-paper-soft)' }}> · {resident.traits.map(traitLabel).join(t('editor.listSeparator'))}</span>
          </li>
        ))}
      </ul>
      <p style={LINE}>{t('careerClients.lotLine', { lot: lotLabel(lot.kind), size: formatSize(lot.width, lot.depth, 0, unit), floors: lot.floors })}</p>
      <p style={{ ...LINE, display: 'flex', flexWrap: 'wrap', gap: '2px 12px' }}>
        <span style={{ color: 'var(--pc-paper)', fontWeight: 700 }}>{t('careerOffers.funds', { amount: formatMoney(commission.budget) })}</span>
        <span>{t('careerOffers.fee', { amount: formatMoney(commission.fee) })}</span>
      </p>
      <h4 style={WISHES_HEADING}>{t('careerOffers.wishes')}</h4>
      <ul style={WISHES}>
        {commission.wishes.map((wish) => {
          const who = wishForLine(commission, wish);
          return (
            <li key={wish} style={{ lineHeight: 1.35 }}>
              <span style={{ color: 'var(--pc-paper)' }}>{wishLabel(wish, commission, footprint, unit)}</span>
              {who && <span style={{ display: 'block', fontSize: 11, color: 'var(--pc-paper-soft)' }}>{who}</span>}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="pc-tile"
        style={TAKE}
        disabled={disabled}
        aria-label={t('careerOffers.takeFor', { names: residentNames(commission.residents) })}
        {...(exploring ? { title: notWhileExploring() } : {})}
        onClick={onTake}
      >
        {t('careerOffers.take')}
      </button>
    </article>
  );
}

const BACKDROP: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(20, 30, 40, 0.45)',
  display: 'grid',
  placeItems: 'center',
  // Above the drawer (40) and the welcome modal (60), under a confirm (70).
  zIndex: 65,
  padding: 16,
};

const DIALOG: React.CSSProperties = {
  width: 'min(920px, 100%)',
  maxHeight: 'calc(100dvh - 32px)',
  overflowY: 'auto',
  padding: '16px 18px 16px',
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  outline: 'none',
};

const TITLE: React.CSSProperties = { margin: 0, fontFamily: 'var(--pc-font-display)', fontWeight: 700, fontSize: 16, color: 'var(--pc-paper)' };

const INTRO: React.CSSProperties = { margin: 0, fontSize: 12, lineHeight: 1.45, color: 'var(--pc-paper-soft)' };

const GRID: React.CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
  gap: 10,
};

const CARD: React.CSSProperties = {
  flex: 1,
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  padding: '10px 12px 12px',
  borderRadius: 14,
  border: '1px solid rgba(255, 255, 255, 0.18)',
  background: 'rgba(255, 255, 255, 0.06)',
  fontSize: 12,
  color: 'var(--pc-paper-soft)',
};

const CARD_TITLE: React.CSSProperties = { margin: 0, fontFamily: 'var(--pc-font-display)', fontSize: 14, fontWeight: 700, color: 'var(--pc-paper)' };

const RESIDENTS: React.CSSProperties = { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 2 };

const LINE: React.CSSProperties = { margin: 0, lineHeight: 1.4 };

const WISHES_HEADING: React.CSSProperties = { margin: '4px 0 0', fontSize: 11, fontWeight: 700, color: 'var(--pc-cyan-glow)' };

const WISHES: React.CSSProperties = { margin: 0, paddingLeft: 16, display: 'grid', gap: 4, flex: 1 };

const TAKE: React.CSSProperties = {
  marginTop: 6,
  minHeight: 40,
  borderRadius: 12,
  fontWeight: 700,
  fontSize: 13,
  cursor: 'pointer',
};

const SECONDARY: React.CSSProperties = { minHeight: 36, padding: '0 14px', borderRadius: 12, fontSize: 12, cursor: 'pointer' };

const CLOSE: React.CSSProperties = {
  width: 36,
  height: 36,
  display: 'grid',
  placeItems: 'center',
  borderRadius: 12,
  cursor: 'pointer',
  flexShrink: 0,
};
