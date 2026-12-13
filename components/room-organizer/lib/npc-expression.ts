/**
 * The walkers' expressions (#1209): what a walker's face shows from its
 * needs and the hour. Pleased for a while after a meal or a chat, tired late
 * at night or when its energy runs low, unhappy when a need presses and
 * nothing it can reach meets it (the thought bubble's case, lib/walker-card
 * `bubbleNeed`). The face shapes the bodies keep for it (smile, frown,
 * inner brows up; scripts/build-people-rocketbox.mjs) and the eyelid bones
 * (tired eyes, three/person-face.ts) draw it (three/person-expression.ts).
 * Pure and allocation-free where it runs per step.
 */

import type { NeedKind } from './npc-needs';

export type Expression = 'content' | 'pleased' | 'tired' | 'unhappy';

/** Every expression, in a fixed order. */
export const EXPRESSIONS: readonly Expression[] = ['content', 'pleased', 'tired', 'unhappy'];

/**
 * What a face shows: the three shapes (0 to about 1), the eyelids (1 shut)
 * and smiling eyes (`squint`: lower lids and cheeks up, by the face bones).
 */
export interface ExpressionFace {
  smile: number;
  frown: number;
  browsUp: number;
  lids: number;
  squint: number;
}

/**
 * How each expression is drawn. Content is the face at rest. The smile
 * shape is a closed-mouth one, so pleased takes it past full (1.2) and
 * smiles with the eyes too (`squint`) to read at house scale.
 */
export const EXPRESSION_FACES: Readonly<Record<Expression, Readonly<ExpressionFace>>> = {
  content: { smile: 0, frown: 0, browsUp: 0, lids: 0, squint: 0 },
  pleased: { smile: 1.2, frown: 0, browsUp: 0, lids: 0.12, squint: 1 },
  tired: { smile: 0, frown: 0.15, browsUp: 0, lids: 0.45, squint: 0 },
  unhappy: { smile: 0, frown: 0.85, browsUp: 0.7, lids: 0.05, squint: 0 },
};

/** Seconds a walker looks pleased after a meal or a chat. */
export const PLEASED_SECONDS = 20;
/** Energy under this shows: tired eyes, whatever the hour. */
export const TIRED_ENERGY = 0.25;
/** The late hours (24 h clock) a walker looks tired: from 22:00 to 06:00. */
export const LATE_FROM = 22;
export const LATE_UNTIL = 6;

/** Whether `hour` is late at night; false for no hour (NaN). */
export function lateNight(hour: number): boolean {
  if (!Number.isFinite(hour)) return false;
  const h = ((hour % 24) + 24) % 24;
  return h >= LATE_FROM || h < LATE_UNTIL;
}

export interface ExpressionInput {
  /** The hour of the day (`view.timeOfDay`); NaN for none. */
  hour: number;
  energy: number;
  /** The need its bubble shows (`bubbleNeed`): pressing, and nothing it can reach meets it. */
  wants: NeedKind | null;
  /** Seconds left of looking pleased (`PLEASED_SECONDS` after a meal or a chat). */
  pleasedLeft: number;
}

/**
 * The expression a walker wears now. A need it can't meet outweighs
 * everything (unhappy); then a recent meal or chat (pleased); then the
 * late hour or low energy (tired); else content.
 */
export function walkerExpression({ hour, energy, wants, pleasedLeft }: Readonly<ExpressionInput>): Expression {
  if (wants !== null) return 'unhappy';
  if (pleasedLeft > 0) return 'pleased';
  if (lateNight(hour) || energy < TIRED_ENERGY) return 'tired';
  return 'content';
}

/** Seconds an expression takes to settle on the face. */
export const EXPRESSION_EASE = 0.6;

/**
 * Moves `face` toward `target` by `delta` seconds (an exponential ease over
 * `EXPRESSION_EASE`), or onto it at once when `still` (reduced motion: the
 * face shows its expression without moving to it). True when anything
 * changed. Allocation-free.
 */
export function easeExpressionFace(face: ExpressionFace, target: Readonly<ExpressionFace>, delta: number, still: boolean): boolean {
  const k = still ? 1 : 1 - Math.exp(-Math.max(0, delta) / EXPRESSION_EASE);
  let changed = false;
  for (const key of FACE_KEYS) {
    const from = face[key];
    let next = from + (target[key] - from) * k;
    if (Math.abs(target[key] - next) < 1e-3) next = target[key];
    if (next !== from) {
      face[key] = next;
      changed = true;
    }
  }
  return changed;
}

const FACE_KEYS: readonly (keyof ExpressionFace)[] = ['smile', 'frown', 'browsUp', 'lids', 'squint'];

/** A face at rest, to ease from. */
export function restingExpressionFace(): ExpressionFace {
  return { ...EXPRESSION_FACES.content };
}

/**
 * The face bones' smile (a chat's, three/person-face) with the face
 * shapes' smile on: it gives way as the pleased shape comes in, so the
 * mouth isn't smiled twice (the two add up on the lip corners).
 */
export function boneSmileUnder(boneSmile: number, shapeSmile: number): number {
  const shown = Math.min(1, Math.max(0, shapeSmile / EXPRESSION_FACES.pleased.smile));
  return boneSmile * (1 - shown);
}
