'use client';

import { useEffect, useRef, useState } from 'react';
import {
  clearChunkReloadGuard,
  isChunkLoadError,
  reloadOnceForChunkError,
} from '../components/room-organizer/lib/chunk-reload';
import {
  crashRecurredAfterReload,
  DOWNLOAD_WITHOUT_PLAN_IMAGE,
  downloadStoredHouse,
  leaveCrashedTour,
  noteEditorCrashed,
  noteReloadAttempt,
  readStoredLayoutRaw,
} from '../components/room-organizer/lib/saved-house';

// Only the light helpers load with this screen, which every page fetches
// before hydration (#584). Starting fresh needs the schema and the History
// list, so it loads them when clicked; after a crash of the editor they are
// already in memory.
function loadResetModules() {
  return Promise.all([
    import('../components/room-organizer/lib/persistence'),
    import('../components/room-organizer/lib/restore-point'),
  ]);
}

// Route-level error boundary. Most render errors are not the saved house's
// fault — a GPU hiccup, a bad library entry — so a plain reload comes first
// and leaves storage alone. Only when the crash comes straight back after a
// reload is the saved house suspected, and even then "start fresh" moves it
// aside to the recovery key, where the History list can restore it (#336).

const buttonStyle: React.CSSProperties = {
  appearance: 'none',
  cursor: 'pointer',
  border: '1px solid rgba(255, 255, 255, 0.18)',
  borderRadius: 8,
  padding: '10px 18px',
  fontFamily: 'var(--pc-font-display)',
  fontWeight: 700,
  letterSpacing: 'var(--pc-tr-caps)',
  textTransform: 'uppercase',
  fontSize: 12,
};
const primaryButton: React.CSSProperties = {
  ...buttonStyle,
  background: 'var(--pc-cyan-glow, #22d3ee)',
  color: '#0f172a',
};
const secondaryButton: React.CSSProperties = {
  ...buttonStyle,
  background: 'transparent',
  color: 'var(--pc-paper, #f8fafc)',
};
const bodyStyle: React.CSSProperties = {
  margin: '0 0 16px',
  fontFamily: 'var(--pc-font-body)',
  color: 'var(--pc-paper-soft)',
  fontSize: 13,
  lineHeight: 1.5,
};

export default function Error({ error }: { error: Error & { digest?: string }; reset: () => void }): JSX.Element {
  // Before the crashed editor's cleanup runs: its unmount flush must not save
  // the layout that crashed it (#568).
  useState(noteEditorCrashed);
  useEffect(() => {
    // Stale-chunk failures hard-reload ONCE via the shared pc-chunk-reload
    // guard (`reset()` would just re-request the same dead chunk). An
    // unguarded reload here looped forever on a persistently missing chunk —
    // a broken deploy — and made this screen unreachable (#143). When the
    // guard is already spent, fall through to the UI below instead.
    reloadOnceForChunkError(error);
  }, [error]);

  // A persistent chunk failure is a deploy problem, not a corrupt save —
  // offering a reset for it would move the user's house aside for nothing (#143).
  const chunkFailure = isChunkLoadError(error);
  // A crash in a shared-link tour is the toured house's (#722): its link is
  // dropped so a reload opens the visitor's own, which is never suspected.
  const [tourCrash] = useState(() => !chunkFailure && leaveCrashedTour());
  const [storedRaw, setStoredRaw] = useState(() => (chunkFailure ? null : readStoredLayoutRaw()));
  const [suspectSave] = useState(() => !chunkFailure && !tourCrash && crashRecurredAfterReload());
  const [resetFailure, setResetFailure] = useState<'refused' | 'lost' | 'unavailable' | null>(null);
  const resetting = useRef(false);
  // The download went out naming a floor-plan image it couldn't hold (#936).
  const [downloadNote, setDownloadNote] = useState(false);

  const retryChunkLoad = () => {
    clearChunkReloadGuard();
    window.location.reload();
  };

  const reload = () => {
    // After a tour the reload opens a different house: nothing to suspect.
    if (!tourCrash) noteReloadAttempt();
    // Hard reload rather than the soft `reset()`: the layout lives in a
    // module-level store, so a soft remount would keep the crash-causing
    // state in memory.
    window.location.reload();
  };

  const startFresh = async () => {
    if (resetting.current) return;
    resetting.current = true;
    let modules: Awaited<ReturnType<typeof loadResetModules>>;
    try {
      modules = await loadResetModules();
    } catch {
      // Nothing was touched: the house is still where it was.
      resetting.current = false;
      setResetFailure('unavailable');
      return;
    }
    // A retry after a failed load: the old reason no longer applies.
    setResetFailure(null);
    const [{ parseLayoutJson, resetStoredLayout }, { snapshotBeforeReplace }] = modules;
    // This screen first rendered before the crashed editor's unmount flush
    // wrote its last edits; read the house as it is stored now, and keep
    // that for the download if the reset can't finish.
    const latest = readStoredLayoutRaw();
    if (latest !== null) setStoredRaw(latest);
    const outcome = resetStoredLayout();
    if (outcome !== 'moved') {
      resetting.current = false;
      setResetFailure(outcome);
      return;
    }
    // A second way back, in the History list itself.
    snapshotBeforeReplace(latest === null ? null : parseLayoutJson(latest));
    window.location.reload();
  };

  // Once a reset lost the house from storage, the kept value is the only copy.
  const downloadHouse = () => {
    const raw = readStoredLayoutRaw() ?? storedRaw;
    if (raw !== null) void downloadStoredHouse(raw, 'saved-house.json').then((whole) => setDownloadNote(!whole));
  };

  const offerReset = suspectSave && storedRaw !== null;

  let message: string;
  if (tourCrash) {
    message =
      'The shared house hit an error and couldn’t be shown. Your own house is untouched: reloading opens it.';
  } else if (chunkFailure) {
    message =
      'Some of the app’s files couldn’t be fetched — a fresh deploy may be rolling out. Reloading usually fixes it, and your saved house is untouched.';
  } else if (offerReset) {
    message =
      'It broke again right after reloading, so your saved house may be what fails to open. Starting fresh moves it aside — restore it any time from Manage → Saved Layouts → History — and opens an empty lot.';
  } else {
    message = 'The editor hit an error. Reloading usually fixes it, and your saved house is untouched.';
  }

  return (
    <div
      className="pc-world"
      style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', padding: 24 }}
    >
      <div
        className="pc-glass pc-glass--dark"
        // English text: uppercased by English rules under any page language (#1147).
        lang="en"
        style={{ padding: '28px 32px', textAlign: 'center', maxWidth: 440 }}
      >
        <p
          style={{
            margin: '0 0 8px',
            fontFamily: 'var(--pc-font-display)',
            fontWeight: 700,
            color: 'var(--pc-paper)',
            letterSpacing: 'var(--pc-tr-caps)',
            textTransform: 'uppercase',
            fontSize: 16,
          }}
        >
          {chunkFailure ? 'Couldn’t load the app' : 'Something went sideways'}
        </p>
        <p style={bodyStyle}>{message}</p>
        {resetFailure && (
          <p role="alert" style={{ ...bodyStyle, color: 'var(--pc-danger, #f87171)' }}>
            {resetFailure === 'refused'
              ? 'Couldn’t keep a copy of your house (storage is full or blocked), so nothing was deleted. Download it to keep it safe.'
              : resetFailure === 'unavailable'
                ? 'Couldn’t load what starting fresh needs, so nothing was changed. Download your house to keep it safe, then reload.'
                : 'The browser’s storage failed while moving your house, so this page now holds the only copy. Download it before you leave.'}
          </p>
        )}
        {downloadNote && (
          <p role="status" style={bodyStyle}>
            {DOWNLOAD_WITHOUT_PLAN_IMAGE}
          </p>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
          <button type="button" onClick={chunkFailure ? retryChunkLoad : reload} style={primaryButton}>
            Reload
          </button>
          {/* After a failed load nothing was touched: starting fresh may be retried. */}
          {offerReset && (resetFailure === null || resetFailure === 'unavailable') && (
            <button type="button" onClick={() => void startFresh()} style={secondaryButton}>
              Start fresh, keep a copy
            </button>
          )}
          {storedRaw !== null && (
            <button
              type="button"
              onClick={downloadHouse}
              style={secondaryButton}
            >
              Download my house
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
