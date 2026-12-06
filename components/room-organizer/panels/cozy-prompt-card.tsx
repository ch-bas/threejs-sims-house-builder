'use client';

import { useMemo, useRef, useState, useSyncExternalStore, type MouseEvent } from 'react';
import { useEditorViewActions, useLengthUnit, useRoomEditor, useViewSettings } from '../contexts';
import { notWhileExploring, useExploring } from '../hooks/use-exploring';
import { layoutStore } from '../hooks/use-layout-store';
import { useMediaQuery } from '../hooks/use-media-query';
import { useLanguage, useT } from '../hooks/use-t';
import { clearCozyPhotoMoment, getCozyFinished, markCozyFinished, setCozyPhotoMoment, subscribeCozyFinished } from '../lib/cozy-finished';
import { cozyName } from '../lib/cozy-prompts';
import { cozyProgress } from '../lib/cozy-wishes';
import { notifyWithUndo } from '../lib/editor-notices';
import { COMPACT_DOCK_QUERY } from '../lib/hud-layout';
import { enterPhotoMode, isPhotoMode } from '../lib/photo-mode';
import { smallText } from '../plotcraft/type-floor';
import { useCoveredByTopChip } from './challenge-chip';

const NONE: ReadonlySet<string> = new Set();

/**
 * The cosy prompt's checklist (#1124): its wishes, ticking softly as the
 * room fills, and "I'm done", which is always there: nothing has to be
 * met. Finishing notes the prompt as finished (not in a tour), goes to 3D
 * and opens photo mode, whose shutter offers the album first. Leave prompt
 * (Keep building freely, once finished) drops the prompt and keeps the
 * room: costs and room stars come back, one undoable step. Folded to its
 * title on phones, like the challenge checklist, and hidden under a tool's
 * top chip.
 */
export function CozyPromptCard({ onFit }: { onFit?: () => void }): JSX.Element | null {
  const t = useT();
  const language = useLanguage();
  const unit = useLengthUnit();
  const { layout, playCue, actions, history } = useRoomEditor();
  const exploring = useExploring();
  const { view2D } = useViewSettings('view2D');
  const { toggle } = useEditorViewActions();
  const compact = useMediaQuery(COMPACT_DOCK_QUERY);
  const finished = useSyncExternalStore(subscribeCozyFinished, getCozyFinished, () => NONE);
  // null: the default for the viewport (open on desktop, folded on phones).
  const [open, setOpen] = useState<boolean | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // The labels are text in the language and unit shown: a switch re-reads them.
  const progress = useMemo(() => (language ? cozyProgress(layout, unit) : null), [layout, unit, language]);
  const covered = useCoveredByTopChip(boxRef, progress !== null);
  if (!progress) return null;
  const { prompt, ticks, met, allMet } = progress;
  const name = cozyName(prompt);
  const done = finished.has(prompt.id);
  const expanded = open ?? !compact;
  const finish = (event: MouseEvent<HTMLButtonElement>) => {
    const opener = event.currentTarget;
    markCozyFinished(prompt.id);
    playCue('success');
    // The shutter opens on the album, the moment's own question.
    setCozyPhotoMoment();
    // Photo mode is 3D only: from the plan, the scene comes back first.
    // The room is framed, then the HUD goes.
    const moment = () => {
      onFit?.();
      enterPhotoMode(opener);
      // Refused (the scene isn't there to shoot): no moment left waiting.
      if (!isPhotoMode()) clearCozyPhotoMoment();
    };
    if (view2D) {
      toggle('view2D');
      // Framing needs the scene's real size: wait for the canvas to come back.
      whenSceneShows(moment, clearCozyPhotoMoment);
    } else {
      moment();
    }
  };
  const leave = () => {
    actions.clearCozy();
    notifyWithUndo(t('cozy.left'), { current: () => layoutStore.getState().layout, undo: history.undo });
  };
  return (
    <div
      ref={boxRef}
      className="pc-glass pc-glass--dark"
      style={{ ...CHIP, ...(compact ? CHIP_COMPACT : {}), ...(covered ? { visibility: 'hidden' } : {}) }}
      {...(covered ? { 'aria-hidden': true } : { 'data-scene-occluder': '' })}
    >
      <button
        type="button"
        className="pc-challenge-toggle"
        style={HEADER}
        aria-expanded={expanded}
        {...(expanded ? { 'aria-controls': WISHES_ID } : {})}
        onClick={() => setOpen(!expanded)}
        title={expanded ? t('aGame.foldChecklist') : t('aGame.showChecklist')}
      >
        <span aria-hidden="true">{prompt.icon}</span>
        <span style={{ flex: 1, textAlign: 'left' }}>{name}</span>
        <span style={{ color: allMet || done ? MET_GREEN : 'var(--pc-sky)' }} aria-label={t('cozy.wishesMet', { met, total: ticks.length })}>
          {done ? '✓' : `${met}/${ticks.length}`}
        </span>
      </button>
      {expanded && (
        <div id={WISHES_ID}>
          <p style={KIND}>
            {t('cozy.chipKind')} · {t('cozy.chipNote')}
          </p>
          <ul style={LIST} aria-label={t('cozy.wishesOf', { name })}>
            {ticks.map((tick) => (
              <li key={tick.label} style={WISH}>
                <span aria-hidden="true" style={tick.met ? MARK_MET : MARK}>
                  {tick.met ? '✓' : ''}
                </span>
                <span style={{ color: tick.met ? MET_GREEN : 'var(--pc-paper)' }}>
                  {tick.label}
                  <span className="sr-only">{tick.met ? t('cozy.wishMet') : t('cozy.wishOpen')}</span>
                </span>
              </li>
            ))}
          </ul>
          {(done || allMet) && <p style={HINT}>{done ? t('cozy.finishedNote') : t('cozy.allMet')}</p>}
          {done && (
            <button
              type="button"
              className="pc-tile pc-tile--active"
              style={FINISH}
              disabled={exploring}
              title={exploring ? notWhileExploring() : t('cozy.leaveHelp')}
              onClick={leave}
            >
              {t('cozy.keepBuilding')}
            </button>
          )}
          <button
            type="button"
            className={done ? 'pc-tile' : 'pc-tile pc-tile--active'}
            style={FINISH}
            title={t('cozy.finishHelp')}
            onClick={finish}
          >
            {t('cozy.finish')}
          </button>
          {!done && (
            <button
              type="button"
              className="pc-tile"
              style={LEAVE}
              disabled={exploring}
              title={exploring ? notWhileExploring() : t('cozy.leaveHelp')}
              onClick={leave}
            >
              {t('cozy.leave')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Calls `ready` once the 3D canvas has its size back after the plan (a 0×0
 * canvas is skipped by the scene's own resize observer, #363), a frame
 * later, so the camera's aspect is the real one before framing. Gives up
 * after 2 s (`giveUp`): the scene never came back.
 */
function whenSceneShows(ready: () => void, giveUp: () => void): void {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.pc-scene-canvas');
  const shown = () => canvas !== null && canvas.clientWidth > 0 && canvas.clientHeight > 0;
  let settled = false;
  const go = () => {
    if (settled) return;
    settled = true;
    observer?.disconnect();
    window.clearTimeout(timer);
    // The scene's observer ran first (it observed first); one frame for React.
    requestAnimationFrame(() => requestAnimationFrame(ready));
  };
  const observer = canvas && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => shown() && go()) : null;
  const timer = window.setTimeout(() => {
    if (settled) return;
    settled = true;
    observer?.disconnect();
    if (shown()) ready();
    else giveUp();
  }, 2000);
  if (observer && canvas) observer.observe(canvas);
  else go();
}

const WISHES_ID = 'pc-cozy-wishes';

/** Ticked wishes: the challenge checklist's green (5.9:1 over the dark glass on white). */
const MET_GREEN = '#9BE87F';

const CHIP: React.CSSProperties = {
  position: 'absolute',
  top: 84,
  left: 16,
  zIndex: 30,
  width: 250,
  padding: '6px 10px',
  borderRadius: 14,
  fontFamily: 'var(--pc-font-display)',
  fontSize: 12,
  color: 'var(--pc-paper)',
};

/** Phones: under the walls pill, clear of the camera pad on the left, as narrow as the title. */
const CHIP_COMPACT: React.CSSProperties = {
  top: 'calc(var(--pc-top-pills-bottom, 60px) + 8px)',
  left: 'auto',
  right: 8,
  width: 'auto',
  maxWidth: 'min(260px, calc(100vw - 96px))',
};

const HEADER: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  width: '100%',
  minHeight: 28,
  background: 'none',
  border: 'none',
  padding: 0,
  color: 'inherit',
  font: 'inherit',
  fontWeight: 700,
  cursor: 'pointer',
};

const KIND: React.CSSProperties = {
  margin: '0 0 4px',
  fontSize: 11,
  fontWeight: 500,
  color: 'var(--pc-paper-soft)',
};

const LIST: React.CSSProperties = {
  listStyle: 'none',
  margin: '4px 0 2px',
  padding: 0,
  display: 'grid',
  gap: 3,
};

const WISH: React.CSSProperties = {
  display: 'flex',
  alignItems: 'baseline',
  gap: 6,
  fontWeight: 500,
  lineHeight: 1.3,
};

/** A wish's mark: an empty ring, or a white tick on green that reads on any backdrop. */
const MARK: React.CSSProperties = {
  flex: 'none',
  width: 12,
  height: 12,
  borderRadius: 999,
  border: '1.5px solid var(--pc-paper)',
  transform: 'translateY(1px)',
};

const MARK_MET: React.CSSProperties = {
  ...MARK,
  border: 'none',
  background: '#2E7D32',
  color: '#fff',
  fontSize: smallText(9),
  lineHeight: '12px',
  textAlign: 'center',
  fontWeight: 700,
};

const HINT: React.CSSProperties = {
  margin: '4px 0 2px',
  fontSize: 11,
  fontWeight: 500,
  color: 'var(--pc-paper-soft)',
};

const LEAVE: React.CSSProperties = {
  width: '100%',
  marginTop: 4,
  minHeight: 28,
  padding: '2px 10px',
  borderRadius: 999,
  fontSize: 11,
  fontWeight: 600,
};

const FINISH: React.CSSProperties = {
  width: '100%',
  marginTop: 6,
  minHeight: 30,
  padding: '4px 10px',
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 700,
};
