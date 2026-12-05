import { afterEach, describe, expect, it } from 'vitest';
import {
  addCalibrationPoint,
  cornersFitOf,
  endPlanCalibration,
  getPlanCalibration,
  marksCorners,
  picksPoints,
  restartCorners,
  setCalibrationPhase,
  startPlanCalibration,
} from './plan-calibration';

const image = { width: 1000, height: 800 };

describe('plan calibration session (#726)', () => {
  afterEach(() => endPlanCalibration());

  it('two points ask for the length; the length step keeps them, placing clears them', () => {
    startPlanCalibration(image, 'points', 1);
    addCalibrationPoint({ x: 0, z: 0 });
    expect(getPlanCalibration()).toMatchObject({ phase: 'points', floorIndex: 1 });
    addCalibrationPoint({ x: 2, z: 0 });
    expect(getPlanCalibration()?.phase).toBe('distance');
    expect(getPlanCalibration()?.points).toHaveLength(2);
    // The length is typed now: a press picks nothing.
    addCalibrationPoint({ x: 5, z: 5 });
    expect(getPlanCalibration()?.points).toHaveLength(2);
    setCalibrationPhase('move');
    expect(getPlanCalibration()?.points).toEqual([]);
  });

  it('two corners offer the size, and keep marking the house while it is offered', () => {
    startPlanCalibration(image, 'move');
    setCalibrationPhase('corners');
    addCalibrationPoint({ x: -4, z: -3 });
    expect(getPlanCalibration()?.phase).toBe('corners');
    addCalibrationPoint({ x: 4, z: 3 });
    expect(getPlanCalibration()).toMatchObject({ phase: 'size', points: [{ x: -4, z: -3 }, { x: 4, z: 3 }] });
    setCalibrationPhase('move');
    expect(getPlanCalibration()?.points).toEqual([]);
  });

  it('takes a refused second corner back, and clears the marks only while corners are marked', () => {
    startPlanCalibration(image, 'move');
    setCalibrationPhase('corners');
    addCalibrationPoint({ x: 0, z: 0 });
    addCalibrationPoint({ x: 0.5, z: 0.5 });
    const first = getPlanCalibration()?.points[0];
    restartCorners(first ? [first] : []);
    expect(getPlanCalibration()).toMatchObject({ phase: 'corners', points: [{ x: 0, z: 0 }] });
    restartCorners();
    expect(getPlanCalibration()).toMatchObject({ phase: 'corners', points: [] });
    setCalibrationPhase('move');
    const placing = getPlanCalibration();
    restartCorners();
    expect(getPlanCalibration()).toBe(placing);
  });

  it('gives the plan fit only the storey and the image size while corners are marked', () => {
    startPlanCalibration(image, 'move', 2);
    expect(cornersFitOf(getPlanCalibration())).toBeNull();
    setCalibrationPhase('corners');
    expect(cornersFitOf(getPlanCalibration())).toEqual({ floorIndex: 2, imageWidth: 1000, imageHeight: 800 });
    expect(cornersFitOf(null)).toBeNull();
  });

  it('names the phases that pick points and the ones that mark the house', () => {
    expect(['points', 'distance', 'move', 'corners', 'size'].map((phase) => picksPoints(phase as never))).toEqual([true, false, false, true, false]);
    expect(['points', 'distance', 'move', 'corners', 'size', undefined].map((phase) => marksCorners(phase as never))).toEqual([false, false, false, true, true, false]);
  });
});
