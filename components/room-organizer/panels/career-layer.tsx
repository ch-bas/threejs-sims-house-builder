'use client';

import { useMoveInReveal, type UseMoveInRevealOptions } from '../hooks/use-move-in-reveal';
import { GameCommissionCard, CareerHud } from './career-hud';
import { CommissionOffersHost } from './commission-offers';
import { MoveInReveal } from './move-in-reveal';
import { QuickJobHints } from './quick-job-hints';

/*
 * The career on the scene, as one chunk the editor loads on demand (#1036):
 * game mode only, once the first frame is on screen (`room-organizer.tsx`
 * mounts these through React.lazy). Free build never loads it: the
 * commissions' cards, the daily brief, the offers, the quick job's hints,
 * the move-in day with its critic and the reveal's driver all live behind
 * it.
 */

/** The commission card, else the daily brief and the offers' button; the quick job's hints. Never in a tour. */
export function CareerSceneCards(): JSX.Element {
  return (
    <>
      <GameCommissionCard />
      <CareerHud />
      <QuickJobHints />
    </>
  );
}

/** The reveal's card, and its driver: the editor's scene for the move-in day. */
export function CareerReveal(props: UseMoveInRevealOptions): JSX.Element {
  useMoveInReveal(props);
  return <MoveInReveal />;
}

/** The clients' three offers, opened through `openCommissionOffers()`. Never in a tour. */
export function CareerOffers(): JSX.Element {
  return <CommissionOffersHost />;
}
