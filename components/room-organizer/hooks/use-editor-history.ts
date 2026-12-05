'use client';

import { useCallback } from 'react';
import { announce, describeHistoryStep } from '../lib/announce';
import { describeLayoutChange } from '../lib/history-label';
import { markLayoutLoaded } from './use-achievements';
import { useHistory, type UseHistoryResult } from './use-history';
import type { LayoutActions } from './use-layout-state';
import type { RoomLayout } from '../lib/types';

/**
 * The editor's undo and redo: a step restores the house on the storey the
 * change was on (#578), earns nothing (#450), and is read out with what it
 * took back or brought back (#929).
 */
export function useEditorHistory(layout: RoomLayout, actions: Pick<LayoutActions, 'restoreLayout'>): UseHistoryResult<RoomLayout> {
  return useHistory(layout, useCallback(
    (snapshot: RoomLayout) => {
      // On the storey the undone change was on (#578).
      actions.restoreLayout(snapshot);
      // An undo or redo restores a house; it earns nothing (#450).
      markLayoutLoaded();
    },
    [actions]
  ), {
    describe: describeLayoutChange,
    // Screen readers hear what the step took back or brought back (#929).
    // Always: two undos in a row took back two steps, even with one label.
    onStep: (kind, label) => announce(describeHistoryStep(kind, label), { tag: 'history', always: true }),
  });
}
