'use client';

import { useEffect, useRef } from 'react';
import { APP_VERSION, offersWhatsNew, settleSeenVersion, versionSeenBefore } from '../lib/app-version';
import { useEvent } from './use-event';
import { useTourPhase } from './use-tour-phase';
import { offerWhatsNew } from './use-whats-new';
import type { EditorViewStore } from './editor-view-store';
import type { RefusedCue } from '../lib/editor-notices';
import type { SoundCue } from '../lib/sounds';
import type { TourPhase } from '../lib/tour-session';
import type { SelectedWall } from '../lib/wall-sides';

export interface UseTourSessionOptions {
  viewStore: EditorViewStore;
  /** use-house-loading's Keep a copy; a refusal plays `playCue('refused')`. */
  keepTourCopy: (playCue: RefusedCue) => void;
  playCue: (cue: SoundCue) => void;
  selectOnly: (id: string | null) => void;
  setSelectedWall: (wall: SelectedWall | null) => void;
  /** A player back with a house of their own (the welcome banner's test); a stable function. */
  isReturningVisit: () => boolean;
}

export interface TourSession {
  tourPhase: TourPhase;
  touring: boolean;
  /** The tour banner's buttons: stable, for the memoised banner. */
  togglePlan: () => void;
  keepCopy: () => void;
  walk: () => void;
}

/**
 * The shared-link tour (#722) in the editor: EXPLORE for as long as it
 * lasts, then DESIGN, whichever way it ends; the banner's Plan, Walk through
 * and Keep a copy; and What's new (#931), offered only outside a tour.
 */
export function useTourSession({ viewStore, keepTourCopy, playCue, selectOnly, setSelectedWall, isReturningVisit }: UseTourSessionOptions): TourSession {
  const tourPhase = useTourPhase();
  // #931: What's new for a returning player after an update. Not during a
  // tour, which writes nothing to the visitor's storage (#722). The seen
  // version is stamped now only when there is nothing to tell; otherwise
  // once the card has shown or closed (use-whats-new).
  useEffect(() => {
    if (tourPhase === 'touring') return;
    const seen = versionSeenBefore();
    if (tourPhase === 'none' && offersWhatsNew(seen, APP_VERSION, isReturningVisit())) offerWhatsNew(seen);
    else settleSeenVersion();
  }, [tourPhase, isReturningVisit]);
  const touring = tourPhase === 'touring';
  const wasTouringRef = useRef(touring);
  useEffect(() => {
    const { setGameMode, setView } = viewStore.getState().actions;
    if (touring) {
      wasTouringRef.current = true;
      return viewStore.subscribe((state) => {
        if (state.gameMode !== 'live') setGameMode('live');
      });
    }
    if (!wasTouringRef.current) return undefined;
    wasTouringRef.current = false;
    setView((v) => (v.walkthroughMode ? { ...v, walkthroughMode: false } : v));
    setGameMode('build');
    return undefined;
  }, [touring, viewStore]);

  const togglePlan = useEvent(() => viewStore.getState().actions.toggle('view2D'));
  // A refused Keep a copy plays the refused cue (#722).
  const keepCopy = useEvent(() => keepTourCopy(playCue));
  // The tour's Walk through (#722), as EXPLORE starts it from the mode panel.
  // The walk's HUD exits it.
  const walk = useEvent(() => {
    selectOnly(null);
    setSelectedWall(null);
    viewStore.getState().actions.setView((v) => ({ ...v, view2D: false, walkthroughMode: true }));
  });

  return { tourPhase, touring, togglePlan, keepCopy, walk };
}
