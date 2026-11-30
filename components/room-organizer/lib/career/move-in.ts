/**
 * The move-in day (#1023). STUB: the move-in track implements it with this
 * signature. Pure and deterministic for (layout, commission).
 */
import type { RoomLayout } from '../types';
import type { Commission, MoveInResult } from './types';

export function runMoveIn(layout: RoomLayout, commission: Commission): MoveInResult {
  void layout; void commission;
  throw new Error('runMoveIn: not implemented yet');
}
