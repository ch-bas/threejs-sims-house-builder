import type { CareerLevel } from './types';

/** Reputation levels and what each opens (#1026). Owned by the career-progress track; tune freely. */
export const CAREER_LEVELS: readonly CareerLevel[] = [
  { level: 1, reputation: 0, lots: ['starter'], catalogueTier: 1, maxFloors: 1, wishes: 2 },
  { level: 2, reputation: 30, lots: ['starter', 'narrow'], catalogueTier: 1, maxFloors: 2, wishes: 3 },
  { level: 3, reputation: 80, lots: ['starter', 'narrow', 'corner'], catalogueTier: 2, maxFloors: 2, wishes: 3 },
  { level: 4, reputation: 150, lots: ['starter', 'narrow', 'corner', 'wideGarden'], catalogueTier: 2, maxFloors: 3, wishes: 4 },
  { level: 5, reputation: 250, lots: ['starter', 'narrow', 'corner', 'wideGarden', 'sloped'], catalogueTier: 3, maxFloors: 4, wishes: 5 },
];

/** The level a reputation reaches. */
export function levelFor(reputation: number): CareerLevel {
  let best = CAREER_LEVELS[0]!;
  for (const level of CAREER_LEVELS) if (reputation >= level.reputation) best = level;
  return best;
}

/** The level after `level`, or null at the top. */
export function nextLevel(level: number): CareerLevel | null {
  return CAREER_LEVELS.find((candidate) => candidate.level > level) ?? null;
}

export interface LevelProgress {
  readonly level: CareerLevel;
  /** The next level, or null at the top. */
  readonly next: CareerLevel | null;
  /** Reputation earned since this level, and needed from it to the next (0 at the top). */
  readonly into: number;
  readonly span: number;
  /** 0–1 towards the next level; 1 at the top. */
  readonly fraction: number;
}

/** How far a reputation is through its level. */
export function levelProgress(reputation: number): LevelProgress {
  const level = levelFor(reputation);
  const next = nextLevel(level.level);
  if (!next) return { level, next, into: Math.max(0, reputation - level.reputation), span: 0, fraction: 1 };
  const span = next.reputation - level.reputation;
  const into = Math.min(span, Math.max(0, reputation - level.reputation));
  return { level, next, into, span, fraction: span > 0 ? into / span : 1 };
}
