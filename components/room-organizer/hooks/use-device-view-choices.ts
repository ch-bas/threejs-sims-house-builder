'use client';

import { useEffect } from 'react';
import { loadHapticsChoice } from '../lib/haptics';
import { loadQualityChoice } from '../lib/render-quality';
import type { EditorViewActions } from './editor-view-store';

/**
 * The view choices kept per device, read into the view once mounted: the
 * render quality (#760) and the haptics switch (#687). In an effect: the
 * prerender has no storage.
 */
export function useDeviceViewChoices(setView: EditorViewActions['setView']): void {
  useEffect(() => {
    const renderQuality = loadQualityChoice();
    if (renderQuality !== 'auto') setView((v) => ({ ...v, renderQuality }));
    // The haptics switch, likewise per device (#687).
    if (!loadHapticsChoice()) setView((v) => ({ ...v, hapticsEnabled: false }));
  }, [setView]);
}
