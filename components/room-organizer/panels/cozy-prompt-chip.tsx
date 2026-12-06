'use client';

import { Suspense, lazy } from 'react';
import { useViewSettings } from '../contexts';
import { useLayoutStore } from '../hooks/use-layout-store';

// The checklist and its checks (the career's wishes) load with the first prompt.
const CozyPromptCard = lazy(() => import('./cozy-prompt-card').then((module) => ({ default: module.CozyPromptCard })));

export interface CozyPromptChipProps {
  /** Frame the room (the editor's fit to room): the finished room fills the photo. */
  onFit?: () => void;
}

/**
 * A cosy prompt's checklist (#1124), where a challenge's would be: shown
 * while the house is decorated under a prompt, never on a walk. A tour
 * shows it too; finishing there is noted for the page only.
 */
export function CozyPromptChip({ onFit }: CozyPromptChipProps): JSX.Element | null {
  const cozy = useLayoutStore((state) => state.layout.cozy);
  const view = useViewSettings('walkthroughMode', 'view2D');
  if (!cozy || (view.walkthroughMode && !view.view2D)) return null;
  return (
    <Suspense fallback={null}>
      <CozyPromptCard {...(onFit ? { onFit } : {})} />
    </Suspense>
  );
}
