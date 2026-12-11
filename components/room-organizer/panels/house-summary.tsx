'use client';

import { Suspense, lazy, useEffect, useSyncExternalStore } from 'react';
import { useT } from '../hooks/use-t';
import { closeHouseSummary, isHouseSummaryOpen, openHouseSummary, subscribeHouseSummary } from '../lib/house-summary-open';

// The dialog loads on first use: most sessions never open it.
const HouseSummaryDialog = lazy(() => import('./house-summary-dialog').then((module) => ({ default: module.HouseSummaryDialog })));

/**
 * The house summary's host (#1182): mounted once by the orchestrator beside
 * the shortcut overlay's, so the house menu can close behind the dialog.
 * Closed when the editor goes away.
 */
export function HouseSummaryHost(): JSX.Element | null {
  const shown = useSyncExternalStore(subscribeHouseSummary, isHouseSummaryOpen, () => false);
  useEffect(() => closeHouseSummary, []);
  if (!shown) return null;
  return (
    <Suspense fallback={null}>
      <HouseSummaryDialog onClose={closeHouseSummary} />
    </Suspense>
  );
}

/** The house menu's entry: opens the summary and closes the menu (`onOpened`). */
export function HouseSummaryButton({ onOpened }: { onOpened?(): void }): JSX.Element {
  const t = useT();
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => {
        openHouseSummary();
        onOpened?.();
      }}
      className="pc-tile"
      style={{ display: 'block', width: '100%', padding: '6px 8px', borderRadius: 8, textAlign: 'left', cursor: 'pointer' }}
    >
      <span style={{ display: 'block', fontFamily: 'var(--pc-font-display)', fontWeight: 700, fontSize: 12 }}>
        {t('houseSummary.menuEntry')}
      </span>
      <span className="pc-blurb" style={{ display: 'block', fontSize: 10, lineHeight: 1.3 }}>
        {t('houseSummary.menuEntryHint')}
      </span>
    </button>
  );
}
