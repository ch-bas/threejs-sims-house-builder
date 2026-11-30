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
