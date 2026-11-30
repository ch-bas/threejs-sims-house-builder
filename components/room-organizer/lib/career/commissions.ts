/**
 * Commissions (#1022). STUB: the commissions track implements these with the
 * same signatures; other tracks may call them now.
 */
import type { Commission, CommissionRef } from './types';

export interface CommissionOptions {
  /** The daily brief's date (YYYY-MM-DD); seeds from the date (#1027). */
  readonly daily?: string;
  /** The quick first job (#1029). */
  readonly quick?: true;
}

/** The commission a seed and level give: the same inputs always give the same commission. */
export function generateCommission(seed: number, level: number, options: CommissionOptions = {}): Commission {
  void seed; void level; void options;
  throw new Error('generateCommission: not implemented yet');
}

/** Three offers for the player's level, varied by `seed`. */
export function offersFor(level: number, seed: number): readonly Commission[] {
  return [0, 1, 2].map((i) => generateCommission(seed * 3 + i, level));
}

/** The commission a house's stored ref stands for. */
export function commissionFromRef(ref: CommissionRef): Commission {
  return generateCommission(ref.seed, ref.level, { ...(ref.daily ? { daily: ref.daily } : {}), ...(ref.quick ? { quick: true as const } : {}) });
}
