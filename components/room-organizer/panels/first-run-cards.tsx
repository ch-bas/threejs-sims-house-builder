'use client';

import { useFirstStepsAsked } from '../hooks/use-first-steps';
import { useWhatsNewState, whatsNewMounts } from '../hooks/use-whats-new';
import { FirstStepsCard, type FirstStepsCardProps } from './first-steps-card';
import { WelcomeBanner } from './welcome-banner';
import { WhatsNewCard } from './whats-new-card';
import type { TourPhase } from '../lib/tour-session';

export interface FirstRunCardsProps extends FirstStepsCardProps {
  tourPhase: TourPhase;
  /** The scene is up and has no error. */
  ready: boolean;
  exploring: boolean;
  photo: boolean;
}

/** The cards a player meets on arrival: the welcome, Getting started and What's new. */
export function FirstRunCards({ tourPhase, ready, exploring, photo, ...firstSteps }: FirstRunCardsProps): JSX.Element {
  const whatsNew = useWhatsNewState();
  const firstStepsAsked = useFirstStepsAsked();
  return (
    <>
      {/* Welcome modal — auto-shows once, dismissible. Not over a shared
          house, nor over one just kept from it (#722). */}
      {tourPhase === 'none' && <WelcomeBanner />}
      {/* Getting started (#721): offered once the start chooser is answered;
          never over a shared house or one just kept from it (#722), unless
          Help asked for it (#931). */}
      {(tourPhase === 'none' || (tourPhase === 'kept' && firstStepsAsked)) && <FirstStepsCard {...firstSteps} />}

      {/* What's new (#931): after an update or from Help; never in a tour,
          EXPLORE or photo mode (it waits them out). Its lines load on demand. */}
      {whatsNewMounts({ state: whatsNew, tourPhase, ready, exploring, photo }) && <WhatsNewCard />}
    </>
  );
}
