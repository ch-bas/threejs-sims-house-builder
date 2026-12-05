import { useSyncExternalStore } from 'react';
import { boundsWithPlanImage, type PlanRect } from '../lib/floor-plan-fit';
import type { FloorPlanTransform, Vec2 } from '../lib/types';

/**
 * The traced plan's calibration session (#726), in the 2D plan: pick two
 * points on the image, type the length between them, then drag the image
 * into place. Calibrated, two opposite outside corners ('corners') give the
 * house's size to accept ('size'). The house only changes when a step
 * commits (the reducer's `setFloorPlanTransform`, `fitHouseToPlan`); this
 * store holds what the steps share.
 */
export type CalibrationPhase = 'points' | 'distance' | 'move' | 'corners' | 'size';

/** The step two picked points move on to: the length, or the size they span. */
const AFTER_TWO: Partial<Record<CalibrationPhase, CalibrationPhase>> = { points: 'distance', corners: 'size' };

/** Whether the phase picks points (a tap on the plan places one). */
export function picksPoints(phase: CalibrationPhase): boolean {
  return phase === 'points' || phase === 'corners';
}

/** Whether the picked points span the house's rectangle rather than a length. */
export function marksCorners(phase: CalibrationPhase | undefined): boolean {
  return phase === 'corners' || phase === 'size';
}

export interface PlanCalibration {
  phase: CalibrationPhase;
  /** The image's size in pixels, decoded when the session starts. */
  image: { width: number; height: number };
  /** World metres, at most two. */
  points: readonly Vec2[];
  /** The storey whose image is calibrated (#936); the session ends when another one shows. */
  floorIndex: number;
}

let current: PlanCalibration | null = null;
const listeners = new Set<() => void>();

function emit(next: PlanCalibration | null): void {
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
}

export function getPlanCalibration(): PlanCalibration | null {
  return current;
}

/** What the plan fit needs of a session marking the house's corners: the storey and its image's size. */
export interface CornersFit {
  floorIndex: number;
  imageWidth: number;
  imageHeight: number;
}

/** The corners fit of a session, or null when it isn't marking corners. */
export function cornersFitOf(session: PlanCalibration | null): CornersFit | null {
  if (!session || !marksCorners(session.phase)) return null;
  return { floorIndex: session.floorIndex, imageWidth: session.image.width, imageHeight: session.image.height };
}

/**
 * The plan's fit bounds while house corners are marked on storey
 * `floorIndex` (#726): grown to the whole calibrated image, so walls past
 * the house can be reached. Both the painter and the pointer mapping take
 * it, so they agree. `bounds` itself otherwise.
 */
export function calibrationFitBounds<B extends PlanRect>(
  bounds: B,
  corners: CornersFit | null,
  floorIndex: number,
  transform: FloorPlanTransform | undefined
): B {
  if (!corners || corners.floorIndex !== floorIndex || !transform) return bounds;
  return boundsWithPlanImage(bounds, corners.imageWidth, corners.imageHeight, transform);
}

/** Start picking points on storey `floorIndex`'s image, of this size. */
export function startPlanCalibration(image: { width: number; height: number }, phase: CalibrationPhase = 'points', floorIndex = 0): void {
  emit({ phase, image, points: [], floorIndex });
}

export function endPlanCalibration(): void {
  emit(null);
}

/** A press on the plan while picking: the second point moves on to the length, or to the size. */
export function addCalibrationPoint(point: Vec2): void {
  if (!current || !picksPoints(current.phase)) return;
  const points = [...current.points, point].slice(-2);
  emit({ ...current, points, phase: points.length === 2 ? (AFTER_TWO[current.phase] ?? current.phase) : current.phase });
}

export function setCalibrationPhase(phase: CalibrationPhase): void {
  if (!current || current.phase === phase) return;
  // The points mark the length while it's typed, and the house while its
  // size is offered; the other steps clear them.
  emit({ ...current, phase, points: phase === 'distance' || phase === 'size' ? current.points : [] });
}

/**
 * Back to marking corners with only `keep` marked (#726): a second corner
 * that can't size the house is taken back, and a calibration changed under
 * the marks (undo, redo, a load) clears them. Only while corners are marked.
 */
export function restartCorners(keep: readonly Vec2[] = []): void {
  if (!current || !marksCorners(current.phase)) return;
  if (current.phase === 'corners' && current.points.length === keep.length && current.points.every((point, i) => point === keep[i])) return;
  emit({ ...current, phase: 'corners', points: keep.slice(0, 1) });
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePlanCalibration(): PlanCalibration | null {
  return useSyncExternalStore(subscribe, getPlanCalibration, () => null);
}
