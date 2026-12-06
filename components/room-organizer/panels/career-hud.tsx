'use client';

import { useState } from 'react';
import { useRoomEditor, useViewSettings } from '../contexts';
import { openCommissionOffers } from '../hooks/commission-offers-store';
import { useMoveInPlaying } from '../hooks/move-in-reveal-store';
import { useAppMode } from '../hooks/use-app-mode';
import { useCareer } from '../hooks/use-career';
import { notWhileExploring, useExploring } from '../hooks/use-exploring';
import { closeDailyOutcome, commissionOpen, useDailyOutcome, useHandOver, usePracticeHandedOver } from '../hooks/use-hand-over';
import { useMediaQuery } from '../hooks/use-media-query';
import { useStartCommission } from '../hooks/use-start-commission';
import { useT } from '../hooks/use-t';
import { COMPACT_DOCK_QUERY } from '../lib/hud-layout';
import { CommissionCard } from './commission-card';
import { DailyCard } from './daily-card';
import { DailyResultCard } from './daily-result-card';

/**
 * The career's way in on the scene (#1027, #1036): in game mode, while no
 * commission is being built (none on the house, or the one on it was
 * handed over), the daily brief's card and the clients' offers, where the
 * commission card sits while a house is built. After a daily brief's
 * hand-over, its result card. Never in a tour (the orchestrator leaves it
 * out), on a walk, while the move-in reveal plays or while a cosy prompt
 * is open (#1124, its checklist has this slot); free build never
 * mounts any of it.
 */
export function CareerHud(): JSX.Element | null {
  const t = useT();
  const mode = useAppMode();
  const { layout } = useRoomEditor();
  const career = useCareer();
  const view = useViewSettings('walkthroughMode', 'view2D');
  const playing = useMoveInPlaying();
  const exploring = useExploring();
  const compact = useMediaQuery(COMPACT_DOCK_QUERY);
  const daily = useDailyOutcome();
  const startCommission = useStartCommission();
  const practiceShown = usePracticeHandedOver(layout);
  // The daily card closed for this visit; the offers button stays.
  const [dailyClosed, setDailyClosed] = useState(false);
  const walking = view.walkthroughMode && !view.view2D;
  if (mode !== 'game' || walking || playing) return null;
  // A cosy prompt's checklist (#1124) sits in this slot: the career waits
  // until the prompt is left (its offers stay in the drawer).
  if (layout.cozy) return null;
  // A commission still to hand over has its own card there.
  if (commissionOpen(layout, career, practiceShown)) return null;
  return (
    <div style={compact ? SLOT_COMPACT : SLOT} data-career-hud="">
      {daily ? (
        <DailyResultCard result={daily.result} layout={daily.layout} topReason={daily.topReason} streak={daily.streak} onDone={closeDailyOutcome} />
      ) : (
        !dailyClosed && <DailyCard onStart={(brief) => void startCommission(brief)} onClose={() => setDailyClosed(true)} />
      )}
      <div className="pc-glass pc-glass--dark" data-scene-occluder="" style={ENTRY}>
        <button
          type="button"
          className="pc-tile pc-tile--active"
          style={ENTRY_BUTTON}
          disabled={exploring}
          title={exploring ? notWhileExploring() : t('careerOffers.entryHelp')}
          onClick={() => openCommissionOffers()}
        >
          {t('careerOffers.entry')}
        </button>
      </div>
    </div>
  );
}

/**
 * The commission card (#1022) with its Hand over wired (#1023, #1030), in
 * game mode only and while the house's commission is still to hand over:
 * once it is in the career history (a practice run: once handed over in
 * this tab), the career's way in takes its place.
 */
export function GameCommissionCard(): JSX.Element | null {
  const mode = useAppMode();
  const { layout } = useRoomEditor();
  const career = useCareer();
  const handOver = useHandOver();
  const practiceShown = usePracticeHandedOver(layout);
  if (mode !== 'game' || !commissionOpen(layout, career, practiceShown)) return null;
  return <CommissionCard onHandOver={handOver} />;
}

/** Where the commission card sits: under the house badge on the left. */
const SLOT: React.CSSProperties = {
  position: 'absolute',
  top: 84,
  left: 16,
  zIndex: 30,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  width: 340,
  maxWidth: 'calc(100vw - 32px)',
};

/** Phones: under the walls pill on the right, as the commission card. */
const SLOT_COMPACT: React.CSSProperties = {
  ...SLOT,
  top: 'calc(var(--pc-top-pills-bottom, 60px) + 8px)',
  left: 'auto',
  right: 8,
  width: 'auto',
  maxWidth: 'min(300px, calc(100vw - 96px))',
  maxHeight: 'calc(100dvh - var(--pc-top-pills-bottom, 60px) - 180px)',
  overflowY: 'auto',
};

const ENTRY: React.CSSProperties = { padding: 6, borderRadius: 14, alignSelf: 'flex-start', display: 'flex', gap: 6 };
const ENTRY_BUTTON: React.CSSProperties = { padding: '8px 12px', borderRadius: 10, fontWeight: 800, fontSize: 13, cursor: 'pointer' };
