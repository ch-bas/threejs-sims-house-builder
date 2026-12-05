/*
 * Each challenge brief's message key (#909), by brief id: the brief's name
 * is `game.ch<Key>Name` and its line `game.ch<Key>Brief`. Kept apart from
 * lib/challenges.ts so the shown-names module (lib/i18n/names.ts) can name
 * a brief's house without importing the briefs, which reach back to it
 * through the room scores.
 */
export const CHALLENGE_KEYS = {
  'starter-home': 'Starter',
  'shoestring-studio': 'Shoestring',
  'family-of-four': 'Family',
  'show-home': 'ShowHome',
  'night-shift': 'NightShift',
  'lived-in': 'LivedIn',
  'full-house': 'FullHouse',
  'dinner-party': 'DinnerParty',
} as const;

export type ChallengeId = keyof typeof CHALLENGE_KEYS;
export type ChallengeKey = (typeof CHALLENGE_KEYS)[ChallengeId];

/** The `game` message key naming the brief with this id (`chStarterName`), or null for an id this version doesn't know. */
export function challengeNameKey(id: string): `ch${ChallengeKey}Name` | null {
  return Object.hasOwn(CHALLENGE_KEYS, id) ? `ch${CHALLENGE_KEYS[id as ChallengeId]}Name` : null;
}
