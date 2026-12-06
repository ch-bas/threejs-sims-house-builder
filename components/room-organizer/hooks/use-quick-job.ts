import { useEffect } from 'react';
import { useRoomEditor, useSelection } from '../contexts';
import { isUntouchedCozyShell } from '../lib/cozy-prompts';
import { t } from '../lib/i18n';
import { confirmReplace, snapshotBeforeReplace } from '../lib/restore-point';
import { countEvent } from '../lib/visit-count';
import { markLayoutLoaded } from './use-achievements';
import { useEvent } from './use-event';
import { markCareerStep } from './use-first-steps';
import { layoutStore } from './use-layout-store';
import type { Commission } from '../lib/career/types';

/*
 * Starting the quick first job (#1029): the start chooser's "Play a quick
 * job" calls `startQuickJob()`. The half-built studio replaces the house
 * through the whole-house load path, like a template or a challenge: asked
 * first unless the house is untouched, a restore point of the outgoing
 * house, a history commit, the load, `markLayoutLoaded`.
 */

type Starter = (commission?: Commission) => Promise<boolean>;

let starter: Starter | null = null;

/**
 * Start the quick job over the house on screen. Resolves true once the
 * studio replaced it, false when the question was declined or no editor is
 * mounted. `commission` is for the tests; the game always plays its own.
 */
export function startQuickJob(commission?: Commission): Promise<boolean> {
  return starter ? starter(commission) : Promise.resolve(false);
}

/** Lets `startQuickJob` reach this editor: once, in the orchestrator, in either mode (the chooser starts game mode and the job together). */
export function useQuickJobStarter(): void {
  const { actions, history } = useRoomEditor();
  const { selectOnly } = useSelection();
  const start = useEvent(async (given?: Commission) => {
    // The studio and its brief load with the career, on the first quick job.
    // A failed load (offline before it was cached) starts nothing.
    const quickJob = await import('../lib/career/quick-job').catch(() => null);
    if (!quickJob) return false;
    const { quickJobCommission, quickJobLayout } = quickJob;
    const commission = given ?? quickJobCommission();
    const house = layoutStore.getState().layout;
    // A cosy prompt's shell nothing was done in (#1124) asks nothing, like the starting house.
    if (!isUntouchedCozyShell(house) && !(await confirmReplace(house, { title: t('careerQuick.replaceTitle') }))) return false;
    // The house on screen now: asking takes time, and another tab's
    // version may have been adopted meanwhile.
    snapshotBeforeReplace(layoutStore.getState().layout);
    history.commitNow();
    actions.applyLayout(quickJobLayout(commission, Date.now()));
    markLayoutLoaded();
    selectOnly(null);
    markCareerStep('quickJob');
    countEvent('career');
    return true;
  });
  useEffect(() => {
    starter = start;
    return () => {
      if (starter === start) starter = null;
    };
  }, [start]);
}

/**
 * `useQuickJobStarter` as a render-nothing component, for the orchestrator
 * to mount inside the editor's providers, in either mode and outside a tour.
 */
export function QuickJobStarter(): null {
  useQuickJobStarter();
  return null;
}
