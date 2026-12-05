'use client';

import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { COMPACT_DOCK_QUERY } from '../lib/hud-layout';
import { subscribeBriefStarted } from './commission-offers-store';

export interface SidebarState {
  sidebarCollapsed: boolean;
  setSidebarCollapsed: Dispatch<SetStateAction<boolean>>;
  /** Stable, for the memoised drawer (#3). */
  collapseSidebar: () => void;
}

/**
 * The side drawer, closed at first. A commission or a challenge that just
 * started folds the phone drawer away to show its card (#1022).
 */
export function useSidebarState(): SidebarState {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const collapseSidebar = useCallback(() => setSidebarCollapsed(true), []);
  // #1022: a commission or a challenge just started: the phone drawer steps aside to show its card.
  useEffect(() => subscribeBriefStarted(() => {
    if (window.matchMedia(COMPACT_DOCK_QUERY).matches) setSidebarCollapsed(true);
  }), []);
  return { sidebarCollapsed, setSidebarCollapsed, collapseSidebar };
}
