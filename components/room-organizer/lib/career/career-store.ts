/**
 * The career save (#1025). STUB: the career-progress track implements these
 * with the same signatures (validated storage record, carried by backups).
 */
import type { CareerState, Commission, CommissionRef, MoveInResult } from './types';

export const EMPTY_CAREER: CareerState = { version: 1, money: 0, reputation: 0, history: [] };

/** The stored career, or a fresh one. Never writes. */
export function loadCareer(): CareerState {
  return EMPTY_CAREER;
}

/** Store the career; false when storage refused it. */
export function saveCareer(state: CareerState): boolean {
  void state;
  return false;
}

/** The career after a hand-over: pay, reputation, history (pure). */
export function settle(state: CareerState, commission: Commission, ref: CommissionRef, result: MoveInResult, libraryId: string, at: number): CareerState {
  void commission; void ref; void result; void libraryId; void at;
  return state;
}

/** Subscribe to career changes (other tabs too). */
export function subscribeCareer(listener: () => void): () => void {
  void listener;
  return () => {};
}
