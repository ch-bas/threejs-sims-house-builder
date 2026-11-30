'use client';

import { useEffect, useRef } from 'react';
import { useLengthUnit, useRoomEditor, useViewSettings } from '../contexts';
import { endPlanCalibration, setCalibrationPhase, usePlanCalibration } from '../hooks/plan-calibration';
import { useExploring } from '../hooks/use-exploring';
import { layoutStore } from '../hooks/use-layout-store';
import { useMediaQuery } from '../hooks/use-media-query';
import { useRefusal } from '../hooks/use-refusal';
import { useT } from '../hooks/use-t';
import { calibrateFloorPlan, calibrationProblem, storeyPlanFit, type CalibrationProblem } from '../lib/floor-plan-fit';
import { lengthUnitName, parseLength } from '../lib/format';
import { COARSE_POINTER_QUERY } from '../lib/hud-layout';
import { storeyPlan } from '../lib/storey-plans';
import { Icon } from '../plotcraft/icon';
import { ChipButton, ChipNameField } from './chip-controls';
import type { MessageId } from '../lib/i18n';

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
  // Placing needs a calibration: undone, or fitted from Room settings, back to the points.
  useEffect(() => {
    if (phase === 'move' && !calibrated) setCalibrationPhase('points');
  }, [phase, calibrated]);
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

  const done = (
    <ChipButton title={t('panelsBEdit.calFinish')} onClick={endPlanCalibration}>
      {calibration.phase === 'move' ? t('panelsBEdit.calDone') : t('panelsBEdit.cancel')}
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
            {done}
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
