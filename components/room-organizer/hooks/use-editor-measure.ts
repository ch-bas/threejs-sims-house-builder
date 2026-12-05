'use client';

import { useCallback, type MutableRefObject } from 'react';
import { dimensionLength } from '../lib/plan-dimensions';
import { formatDimension } from '../lib/plan-export/plan-geometry';
import { useMeasureTool, type MeasureTool, type UseMeasureToolParams } from './use-measure-tool';
import type { LengthUnit } from '../lib/format';

export interface UseEditorMeasureOptions extends Pick<UseMeasureToolParams, 'layout' | 'activeFloor' | 'activeFloorIndex' | 'measurementMode' | 'actions' | 'playCue'> {
  view2D: boolean;
  exploring: boolean;
  lengthUnit: LengthUnit;
  /** History's undo, for an unpin's notice; set once the history exists. */
  undoRef: MutableRefObject<() => void>;
  /** The wall tool takes an empty-floor click first; true when it did. */
  handleWallClick: (x: number, z: number) => boolean;
}

export interface MeasurePick {
  label: string;
  onUnpin?: () => void;
}

export interface EditorMeasure {
  measure: MeasureTool;
  /** The pin picked on the plan, as the chip shows it (#921); Unpin only outside EXPLORE. */
  measurePick: MeasurePick | null;
  /** An empty-floor click in 3D or on the plan: the wall tool's, else a distance point. */
  handleEmptyClick: (x: number, z: number) => void;
}

/** The distance tool as the editor wires it, on the 3D floor and on the plan (#341, #921). */
export function useEditorMeasure({
  layout,
  activeFloor,
  activeFloorIndex,
  measurementMode,
  actions,
  playCue,
  view2D,
  exploring,
  lengthUnit,
  undoRef,
  handleWallClick,
}: UseEditorMeasureOptions): EditorMeasure {
  const undoLatest = useCallback(() => undoRef.current(), [undoRef]);
  const measure = useMeasureTool({ layout, activeFloor, activeFloorIndex, measurementMode, actions, undo: undoLatest, planShown: view2D, playCue });
  const { placeFloorPoint } = measure;
  // The pin picked on the plan, as the chip shows it (#921).
  const pickedPin = measure.selectedPinId === null ? null : activeFloor.dimensions?.find((entry) => entry.id === measure.selectedPinId);
  const measurePick = pickedPin
    ? { label: formatDimension(dimensionLength(pickedPin), lengthUnit), ...(exploring ? {} : { onUnpin: measure.unpin }) }
    : null;
  const handleEmptyClick = useCallback(
    (x: number, z: number) => {
      if (handleWallClick(x, z)) return;
      if (measurementMode) placeFloorPoint(x, z);
    },
    [measurementMode, handleWallClick, placeFloorPoint]
  );
  return { measure, measurePick, handleEmptyClick };
}
