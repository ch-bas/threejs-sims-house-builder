'use client';

import { useEffect, useRef } from 'react';
import { useLengthUnit, useRoomEditor, useViewSettings } from '../contexts';
import { resizeRefusal } from '../hooks/layout-reducer';
import {
  endPlanCalibration,
  getPlanCalibration,
  marksCorners,
  restartCorners,
  setCalibrationPhase,
  usePlanCalibration,
} from '../hooks/plan-calibration';
import { BACK_LAYER, useBackDismiss } from '../hooks/use-back-dismiss';
import { useExploring } from '../hooks/use-exploring';
import { layoutStore } from '../hooks/use-layout-store';
import { useMediaQuery } from '../hooks/use-media-query';
import { useRefusal } from '../hooks/use-refusal';
import { useT } from '../hooks/use-t';
import { askConfirm } from '../lib/confirm-dialog';
import { ROOM_INPUT_MAX, ROOM_INPUT_MIN } from '../lib/constants';
import {
  PLAN_SHIFT_UNNOTICED,
  calibrateFloorPlan,
  calibrationProblem,
  hasTracedContent,
  houseFromPlanCorners,
  planCornerSides,
  planCornersProblem,
  storeyPlanFit,
  type CalibrationProblem,
  type PlanCornersProblem,
} from '../lib/floor-plan-fit';
import { formatMetres, formatSize, lengthUnitName, parseLength, type LengthUnit } from '../lib/format';
import { COARSE_POINTER_QUERY } from '../lib/hud-layout';
import { EDIT_KEYS } from '../lib/keymap';
import { storeyPlan } from '../lib/storey-plans';
import { ignoresKey, isTypingTarget } from '../lib/walk-input';
import { Icon } from '../plotcraft/icon';
import { ChipButton, ChipNameField } from './chip-controls';
import type { MessageId, t as translate } from '../lib/i18n';

/** Back closes the calibration like Escape, under any dialog and over the item sheet. */
const CALIBRATION_BACK_LAYER = BACK_LAYER.itemSheet + 4;

/** Why two corners can't size the house, in the unit shown. */
function cornersProblemText(problem: PlanCornersProblem, unit: LengthUnit, t: typeof translate): string {
  return problem === 'small'
    ? t('panelsBEdit.calCornersSmall', { length: formatMetres(ROOM_INPUT_MIN, undefined, unit) })
    : t('panelsBEdit.calCornersLarge', { length: formatMetres(ROOM_INPUT_MAX, undefined, unit) });
}

/** A modal surface is open over the plan: it owns Escape. */
function modalOpen(): boolean {
  for (const element of document.querySelectorAll<HTMLElement>('[aria-modal="true"], [role="alertdialog"]')) {
    if (element.getClientRects().length > 0) return true;
  }
  return false;
}

const PROBLEMS: Record<CalibrationProblem, MessageId> = {
  length: 'panelsBEdit.calProblemLength',
  points: 'panelsBEdit.calProblemPoints',
  scale: 'panelsBEdit.calProblemScale',
};

/**
 * The traced plan's calibration steps (#726), in the top-centre chip slot
 * while the 2D plan shows: pick two points, type the length between them,
 * then drag the image into place. Room settings starts it; leaving the plan,
 * EXPLORE or removing the image ends it.
 */
export function PlanCalibrationChip(): JSX.Element | null {
  const { layout, activeFloorIndex, actions, history } = useRoomEditor();
  const view = useViewSettings('view2D');
  const exploring = useExploring();
  const calibration = usePlanCalibration();
  const refuse = useRefusal();
  const touch = useMediaQuery(COARSE_POINTER_QUERY);
  const unit = useLengthUnit();
  const t = useT();
  // The active storey's own image (#936).
  const plan = storeyPlan(layout, activeFloorIndex);
  const hasImage = !!plan.floorPlanImage;
  const calibrated = !!plan.floorPlanTransform;
  const live = calibration !== null;
  const phase = calibration?.phase;
  const bodyRef = useRef<HTMLDivElement>(null);

  // The image is the storey's it started on, and only the plan picks points on it.
  const calibratedFloor = calibration?.floorIndex;
  useEffect(() => {
    if (live && (!view.view2D || exploring || !hasImage || activeFloorIndex !== calibratedFloor)) endPlanCalibration();
  }, [live, view.view2D, exploring, hasImage, activeFloorIndex, calibratedFloor]);
  useEffect(() => endPlanCalibration, []);
  // Placing and sizing the house need a calibration: undone, or fitted from Room settings, back to the points.
  useEffect(() => {
    if ((phase === 'move' || marksCorners(phase)) && !calibrated) setCalibrationPhase('points');
  }, [phase, calibrated]);
  // A calibration changed under marked corners (undo, redo, a load) moved
  // the image they were marked on: they are cleared (#726). The chip's own
  // Resize changes it after leaving the corners, so it clears nothing.
  const transform = plan.floorPlanTransform;
  const seenTransform = useRef(transform);
  useEffect(() => {
    if (seenTransform.current === transform) return;
    seenTransform.current = transform;
    restartCorners();
  }, [transform]);
  // A second corner that can't size the house is refused as it lands and
  // taken back, so the first one stays and another can be marked.
  const sizePoints = phase === 'size' ? calibration?.points : undefined;
  useEffect(() => {
    const [a, b] = sizePoints ?? [];
    if (!a || !b) return;
    const problem = planCornersProblem(a, b);
    if (!problem) return;
    refuse(cornersProblemText(problem, unit, t));
    restartCorners([a]);
  }, [sizePoints, refuse, unit, t]);
  // Escape ends the session, and so does the back gesture.
  useBackDismiss(live, CALIBRATION_BACK_LAYER, endPlanCalibration);
  useEffect(() => {
    if (!live) return undefined;
    const onKey = (event: KeyboardEvent) => {
      // The length field takes its own Escape (back to the points); a dialog over the plan owns it too.
      if (event.key !== EDIT_KEYS.escape || ignoresKey(event) || isTypingTarget(event.target) || modalOpen()) return;
      event.stopPropagation();
      if (event.repeat) return;
      endPlanCalibration();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [live]);
  // The second point asks for the length: the field takes the keys (and a phone's keyboard).
  useEffect(() => {
    if (phase !== 'distance') return undefined;
    const frame = requestAnimationFrame(() => bodyRef.current?.querySelector('input')?.focus());
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  if (!calibration || !view.view2D) return null;

  const apply = (text: string) => {
    // In the unit shown (#725): a bare 12 is 12 ft in feet and inches, not 12 m.
    const metres = parseLength(text, unit) ?? Number.NaN;
    // Read the house again: the plan may have changed since the points were picked.
    const current = layoutStore.getState().layout;
    const [a, b] = calibration.points;
    if (!a || !b) return;
    const { width, height } = calibration.image;
    const fit = storeyPlanFit(current, calibration.floorIndex);
    const problem = calibrationProblem(a, b, metres, width, height, fit);
    const transform = problem ? null : calibrateFloorPlan(a, b, metres, width, height, fit);
    if (!transform) {
      refuse(t(problem === 'length' && unit === 'imperial' ? 'panelsBEdit.calProblemLengthImperial' : PROBLEMS[problem ?? 'points']));
      return;
    }
    history.commitNow();
    actions.setFloorPlanTransform(transform);
    setCalibrationPhase('move');
  };

  // The house's size from two opposite outside corners (#726), offered once
  // the plan has a scale: the normal resize, refused as Room settings would.
  const [cornerA, cornerB] = calibration.phase === 'size' ? calibration.points : [];
  const sides = cornerA && cornerB ? planCornerSides(cornerA, cornerB) : null;
  const fitHouse = async () => {
    if (!cornerA || !cornerB) return;
    const session = calibration;
    const before = layoutStore.getState().layout;
    const transform = storeyPlan(before, session.floorIndex).floorPlanTransform;
    if (!transform) return;
    const problem = planCornersProblem(cornerA, cornerB);
    if (problem) {
      refuse(cornersProblemText(problem, unit, t));
      return;
    }
    const house = houseFromPlanCorners(cornerA, cornerB);
    if (!house) return;
    const refusal = resizeRefusal(before, house.width, house.depth);
    if (refusal) {
      refuse(refusal);
      return;
    }
    // The images move under what is drawn over them, which stays put: say so first.
    if (Math.hypot(house.shift.x, house.shift.z) > PLAN_SHIFT_UNNOTICED && hasTracedContent(before)) {
      const yes = await askConfirm({
        title: t('panelsBEdit.calShiftTitle'),
        body: t('panelsBEdit.calShiftBody'),
        confirmLabel: t('panelsBEdit.calShiftConfirm'),
      });
      if (!yes) return;
      // Read the house again after the wait: the marks may no longer match it.
      const now = layoutStore.getState().layout;
      if (getPlanCalibration() !== session || storeyPlan(now, session.floorIndex).floorPlanTransform !== transform) return;
      const late = resizeRefusal(now, house.width, house.depth);
      if (late) {
        refuse(late);
        return;
      }
    }
    history.commitNow();
    actions.fitHouseToPlan(house.width, house.depth, house.shift);
    setCalibrationPhase('move');
  };
  const back = (
    <ChipButton title={t('panelsBEdit.calBackHint')} onClick={() => setCalibrationPhase('move')}>
      {t('panelsBEdit.calBack')}
    </ChipButton>
  );

  const done = (
    <ChipButton title={t('panelsBEdit.calFinish')} onClick={endPlanCalibration}>
      {calibration.phase === 'move' || marksCorners(calibration.phase) ? t('panelsBEdit.calDone') : t('panelsBEdit.cancel')}
    </ChipButton>
  );

  return (
    <div className="pc-top-chip" style={CHIP_SLOT} role={calibration.phase === 'distance' ? undefined : 'status'}>
      <div ref={bodyRef} className="pc-glass pc-glass--dark" style={{ ...CHIP_BODY, color: 'var(--pc-cyan-glow)' }}>
        <Icon name="ruler" size={14} />
        {calibration.phase === 'points' && (
          <>
            {t(touch ? 'panelsBEdit.calTapPoints' : 'panelsBEdit.calClickPoints', { n: calibration.points.length + 1 })}
            {done}
          </>
        )}
        {calibration.phase === 'distance' && (
          <>
            {t('panelsBEdit.calLengthBetweenThem', { unit: lengthUnitName(unit) })}
            <ChipNameField
              label={t('panelsBEdit.calLengthField', { unit: lengthUnitName(unit) })}
              initialValue=""
              submitLabel={t('panelsBEdit.calApply')}
              maxLength={12}
              onSubmit={apply}
              onCancel={() => setCalibrationPhase('points')}
            />
          </>
        )}
        {calibration.phase === 'move' && (
          <>
            {t('panelsBEdit.calDragPlan')}
            <ChipButton title={t('panelsBEdit.calMeasureAgainHint')} onClick={() => setCalibrationPhase('points')}>
              {t('panelsBEdit.calMeasureAgain')}
            </ChipButton>
            <ChipButton title={t('panelsBEdit.calHouseSizeHint')} onClick={() => setCalibrationPhase('corners')}>
              {t('panelsBEdit.calHouseSize')}
            </ChipButton>
            {done}
          </>
        )}
        {calibration.phase === 'corners' && (
          <>
            {t(touch ? 'panelsBEdit.calTapCorners' : 'panelsBEdit.calClickCorners', { n: calibration.points.length + 1 })}
            {back}
            {done}
          </>
        )}
        {calibration.phase === 'size' && sides && (
          <>
            {t('panelsBEdit.calResizeTo', { size: formatSize(sides.width, sides.depth, undefined, unit) })}
            <ChipButton title={t('panelsBEdit.calResizeHint')} onClick={() => void fitHouse()}>
              {t('panelsBEdit.calResize')}
            </ChipButton>
            {back}
          </>
        )}
      </div>
    </div>
  );
}

const CHIP_SLOT: React.CSSProperties = {
  position: 'absolute',
  top: 104,
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 31,
  maxWidth: 'calc(100vw - 32px)',
};

const CHIP_BODY: React.CSSProperties = {
  padding: '6px 8px 6px 12px',
  display: 'inline-flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 8,
  borderRadius: 999,
  fontFamily: 'var(--pc-font-display)',
  fontWeight: 600,
  fontSize: 11,
};
