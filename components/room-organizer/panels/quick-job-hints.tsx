'use client';

import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useRoomEditor, useViewSettings } from '../contexts';
import { useMoveInPlaying } from '../hooks/move-in-reveal-store';
import { markCareerStep, useCareerStepsDone } from '../hooks/use-first-steps';
import { useMediaQuery } from '../hooks/use-media-query';
import { useT } from '../hooks/use-t';
import { houseCommission } from '../lib/career/commissions';
import { isQuickJobHouse } from '../lib/career/quick-job';
import { checkWishes } from '../lib/career/wishes';
import { createChannel } from '../lib/editor-notices';
import { COMPACT_DOCK_QUERY } from '../lib/hud-layout';
import { Icon } from '../plotcraft/icon';
import { ChipButton } from './chip-controls';
import type { CareerStepId } from '../lib/first-steps';
import type { MessageId } from '../lib/i18n';

/**
 * The quick job's hint chain (#1029): two short steps under the top pills
 * while the half-built studio is played, add what the wishes ask for, then
 * hand it over once every wish has its tick. A step is done for good (first steps' career steps), so a
 * reload or a second quick job doesn't teach it again. Out of the way on a
 * walk, in EXPLORE and while the move-in reveal plays; Hide hints puts the
 * chain away for this tab. Game mode only, loaded with the career
 * (`career-layer.tsx`); `startQuickJob()` reaches the editor through the
 * orchestrator's `useQuickJobStarter`.
 */
export function QuickJobHints(): JSX.Element | null {
  const t = useT();
  const { layout } = useRoomEditor();
  const view = useViewSettings('walkthroughMode', 'view2D');
  const done = useCareerStepsDone();
  const playing = useMoveInPlaying();
  const compact = useMediaQuery(COMPACT_DOCK_QUERY);
  const hidden = useSyncExternalStore(hints.subscribe, readHidden, () => false);
  const quick = isQuickJobHouse(layout);
  // Every wish met: the first step is learnt. Not on any piece added, a copy
  // of the studio's own bed included, with the wishes still open (#1137).
  const wishesMet = useMemo(() => {
    const commission = quick ? houseCommission(layout) : null;
    return commission !== null && commission.wishes.length > 0 && checkWishes(layout, commission).every((wish) => wish.met);
  }, [quick, layout]);
  useEffect(() => {
    if (wishesMet) markCareerStep('furnishJob');
  }, [wishesMet]);

  // The chain goes on from the last step done: a hand-over ends it, whatever was skipped.
  let step = 0;
  HINTS.forEach((hint, index) => {
    if (done.has(hint.done)) step = index + 1;
  });
  const walking = view.walkthroughMode && !view.view2D;
  if (!quick || hidden || playing || walking || step >= HINTS.length) return null;
  const hint = HINTS[step]!;
  return (
    <div style={compact ? SLOT_COMPACT : SLOT} role="status">
      <div className="pc-glass pc-glass--dark" style={BODY} data-scene-occluder="">
        <Icon name="target" size={14} />
        <span style={{ flex: 1 }}>
          <span style={STEP}>{t('careerQuick.step', { n: step + 1, total: HINTS.length })}</span> {t(hint.text)}
        </span>
        <ChipButton title={t('careerQuick.hideHints')} ariaLabel={t('careerQuick.hideHints')} onClick={hideHints}>
          ×
        </ChipButton>
      </div>
    </div>
  );
}

const HINTS: readonly { readonly done: CareerStepId; readonly text: MessageId }[] = [
  { done: 'furnishJob', text: 'careerQuick.hintFurnish' },
  { done: 'handOver', text: 'careerQuick.hintHandOver' },
];

let hidden = false;
const hints = createChannel<void>();

function readHidden(): boolean {
  return hidden;
}

function hideHints(): void {
  hidden = true;
  hints.emit();
}

const SLOT: React.CSSProperties = {
  position: 'absolute',
  top: 'calc(var(--pc-top-pills-bottom, 60px) + 8px)',
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 31,
  width: 'max-content',
  maxWidth: 'min(380px, calc(100vw - 32px))',
};

/**
 * Phones: clear of the camera pad down the left edge, and under the folded
 * commission card (which sits right under the pills there): the hint must
 * never hide the card whose Hand over it points at.
 */
const SLOT_COMPACT: React.CSSProperties = {
  position: 'absolute',
  top: 'calc(var(--pc-top-pills-bottom, 60px) + 56px)',
  left: 76,
  right: 12,
  zIndex: 31,
};

const BODY: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: 8,
  padding: '8px 10px',
  color: 'var(--pc-paper)',
  fontSize: 12,
  lineHeight: 1.4,
};

const STEP: React.CSSProperties = { color: 'var(--pc-sky)', fontWeight: 700 };
