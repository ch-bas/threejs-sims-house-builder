/**
 * When people are sharp (#1208, lib/sharp-people.ts): on its own so the
 * editor's first chunk carries only this; the rest comes with the swap code.
 */

import type { QualityTier } from './render-quality';

/** Why people are sharp now; null: nobody is. */
export type SharpMode = 'photo' | 'close' | null;

export interface SharpConditions {
  photo: boolean;
  exploring: boolean;
  /** `drawsForPhone()`. */
  phone: boolean;
  tier: QualityTier;
  view2D: boolean;
}

export function sharpMode({ photo, exploring, phone, tier, view2D }: SharpConditions): SharpMode {
  if (phone || tier === 'low' || view2D) return null;
  if (photo) return 'photo';
  return exploring ? 'close' : null;
}
