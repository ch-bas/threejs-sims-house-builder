import { budgetOf, budgetRemaining, budgetSpent, isHardBudgetOn } from './budget';
import { DEFAULT_ROOF } from './constants';
import { formatMoney } from './format';
import { ENGLISH, t } from './i18n';
import { INITIAL_GROUND_FLOOR } from './initial-layout';
import { householdLacks } from './npc-needs';
import { furnishedRooms, ROOM_CHECKS, type KnownCollisions, type RoomType } from './room-score';
import type { ChallengeKey } from './challenge-keys';
import type { FloorLayout, LayoutChallenge, RoomLayout } from './types';

/*
 * Challenge briefs (#909): a lot, funds and a few goals to meet. Pure and
 * static. A brief starts an empty house of its own size with its funds and
 * the hard budget on, and stores `layout.challenge` so the checklist rides
 * undo, saves, the library and share links with the house. Each goal is
 * read from the house as it stands, from the scorers the editor already
 * has: room types and stars (`houseRoomScores`), the money spent
 * (`budgetSpent`), the storey count and the walkers' needs on each storey
 * (`householdLacks`). Rooms are scored by zone, so a
 * room counts once a zone is drawn round it (`ZONE_HINT`).
 */

/** What the player must know for the room goals to count (#909), in the language shown. */
export function zoneHint(): string {
  return t('game.zoneHint');
}

/** `zoneHint()` in English. Kept for callers not yet translated: shown text calls `zoneHint()`. */
export const ZONE_HINT: string = ENGLISH.game.zoneHint;

/** One thing a brief asks for, as data, so a goal's label and its check can't drift apart. */
export type ChallengeGoal =
  /** `count` rooms of `type`, each with `minStars` stars or more. */
  | { readonly kind: 'room'; readonly type: RoomType; readonly count: number; readonly minStars: number }
  /** Any room with every star. */
  | { readonly kind: 'five-star' }
  /** Spent (furniture standing plus what selling back lost) under `amount`. */
  | { readonly kind: 'spend-under'; readonly amount: number }
  /** At least `count` storeys. */
  | { readonly kind: 'floors'; readonly count: number }
  /** A lamp in every furnished room, and at least `rooms` of them. */
  | { readonly kind: 'lit-rooms'; readonly rooms: number }
  /** Every walker need met on every storey: something to eat, rest, do and wash at on each. */
  | { readonly kind: 'needs-met' };

export interface Challenge {
  readonly id: string;
  readonly name: string;
  /** One line on what the brief is about. */
  readonly brief: string;
  /** The lot: width (x) and depth (z) in metres. */
  readonly width: number;
  readonly depth: number;
  /** Storeys the shell starts with. */
  readonly floors: number;
  /** Funds, with the hard budget on. */
  readonly funds: number;
  readonly goals: readonly ChallengeGoal[];
  /** The badge its completion earns in the achievements (#909): an icon no other achievement uses. */
  readonly badge: string;
  /** The brief's name as saved with its house (English, like every saved name). */
  readonly savedName: string;
}


/** A brief whose name and line are said in the language shown, read when shown. */
function brief(key: ChallengeKey, fields: Omit<Challenge, 'name' | 'brief' | 'savedName'>): Challenge {
  return {
    ...fields,
    get name() {
      return t(`game.ch${key}Name`);
    },
    get brief() {
      return t(`game.ch${key}Brief`);
    },
    savedName: ENGLISH.game[`ch${key}Name`],
  };
}

export const CHALLENGES: readonly Challenge[] = [
  brief('Starter', {
    id: 'starter-home',
    width: 9,
    depth: 7,
    floors: 1,
    funds: 8_000,
    badge: '🔑',
    goals: [
      { kind: 'room', type: 'bedroom', count: 1, minStars: 3 },
      { kind: 'room', type: 'kitchen', count: 1, minStars: 3 },
      { kind: 'room', type: 'bathroom', count: 1, minStars: 3 },
    ],
  }),
  brief('Shoestring', {
    id: 'shoestring-studio',
    width: 6,
    depth: 5,
    floors: 1,
    funds: 4_000,
    badge: '🪙',
    goals: [
      { kind: 'room', type: 'bedroom', count: 1, minStars: 1 },
      { kind: 'room', type: 'kitchen', count: 1, minStars: 1 },
      { kind: 'spend-under', amount: 3_000 },
    ],
  }),
  brief('Family', {
    id: 'family-of-four',
    width: 10,
    depth: 8,
    floors: 1,
    funds: 20_000,
    badge: '🧸',
    goals: [
      { kind: 'room', type: 'bedroom', count: 2, minStars: 3 },
      { kind: 'room', type: 'kitchen', count: 1, minStars: 3 },
      { kind: 'room', type: 'bathroom', count: 1, minStars: 3 },
      { kind: 'floors', count: 2 },
    ],
  }),
  brief('ShowHome', {
    id: 'show-home',
    width: 8,
    depth: 8,
    floors: 1,
    funds: 12_000,
    badge: '🥇',
    goals: [
      { kind: 'five-star' },
      { kind: 'room', type: 'living', count: 1, minStars: 4 },
    ],
  }),
  brief('NightShift', {
    id: 'night-shift',
    width: 9,
    depth: 8,
    floors: 1,
    funds: 10_000,
    badge: '🌃',
    goals: [
      { kind: 'lit-rooms', rooms: 3 },
      { kind: 'room', type: 'study', count: 1, minStars: 3 },
    ],
  }),
  brief('LivedIn', {
    id: 'lived-in',
    width: 8,
    depth: 7,
    floors: 1,
    funds: 7_000,
    badge: '🍲',
    goals: [
      { kind: 'floors', count: 2 },
      { kind: 'needs-met' },
      { kind: 'room', type: 'bedroom', count: 2, minStars: 3 },
    ],
  }),
  // A household that never goes without (#909): two storeys, every need
  // met on each, three bedrooms and two bathrooms in all.
  brief('FullHouse', {
    id: 'full-house',
    width: 10,
    depth: 8,
    floors: 1,
    funds: 12_000,
    badge: '🏘️',
    goals: [
      { kind: 'floors', count: 2 },
      { kind: 'needs-met' },
      { kind: 'room', type: 'bedroom', count: 3, minStars: 3 },
      { kind: 'room', type: 'bathroom', count: 2, minStars: 3 },
    ],
  }),
  brief('DinnerParty', {
    id: 'dinner-party',
    width: 9,
    depth: 7,
    floors: 1,
    funds: 8_000,
    badge: '🥂',
    goals: [
      { kind: 'room', type: 'kitchen', count: 1, minStars: 4 },
      { kind: 'room', type: 'dining', count: 1, minStars: 4 },
      { kind: 'room', type: 'living', count: 1, minStars: 3 },
    ],
  }),
];

/** The brief with this id, or undefined (an id from a newer version, a typo in a file). */
export function challengeById(id: string): Challenge | undefined {
  return CHALLENGES.find((challenge) => challenge.id === id);
}

/**
 * The storeys a brief asks for (#1157): what its shell starts with, or the
 * most a goal of its asks for. A challenge house may have that many in game
 * mode whatever the career level (`careerFloorLimit`).
 */
export function challengeFloors(challenge: Pick<Challenge, 'floors' | 'goals'>): number {
  let floors = challenge.floors;
  for (const goal of challenge.goals) if (goal.kind === 'floors') floors = Math.max(floors, goal.count);
  return floors;
}

/** The achievement a brief's completion records (#909): one per brief, earned once. */
export function challengeAchievementId(id: string): string {
  return `challenge-${id}`;
}

/** What the checklist says a goal asks for. */
export function goalLabel(goal: ChallengeGoal): string {
  switch (goal.kind) {
    case 'room':
      return t('game.goalRoom', { room: goal.type, count: goal.count, stars: goal.minStars });
    case 'five-star':
      return t('game.goalFiveStar', { count: ROOM_CHECKS.length });
    case 'spend-under':
      return t('game.goalSpendUnder', { amount: formatMoney(goal.amount) });
    case 'floors':
      return t('game.goalFloors', { count: goal.count });
    case 'lit-rooms':
      return t('game.goalLitRooms', { count: goal.rooms });
    case 'needs-met':
      return t('game.goalNeedsMet');
    default:
      return assertNever(goal);
  }
}

/** Whether a goal reads the room scores, which need zones. */
export function isRoomGoal(goal: ChallengeGoal): boolean {
  return goal.kind === 'room' || goal.kind === 'five-star' || goal.kind === 'lit-rooms';
}

/** Whether the house meets a goal right now. `known`: the editor's collisions on the active storey, as for `houseRoomScores`. */
export function goalMet(goal: ChallengeGoal, layout: RoomLayout, known?: KnownCollisions): boolean {
  switch (goal.kind) {
    case 'room':
      return furnishedRooms(layout, known).filter((room) => room.type === goal.type && room.stars >= goal.minStars).length >= goal.count;
    case 'five-star':
      return furnishedRooms(layout, known).some((room) => room.stars >= ROOM_CHECKS.length);
    case 'spend-under':
      return budgetSpent(layout) < goal.amount;
    case 'floors':
      return layout.floors.length >= goal.count;
    case 'lit-rooms': {
      const rooms = furnishedRooms(layout, known);
      return rooms.length >= goal.rooms && rooms.every((room) => !room.missing.includes('lamp'));
    }
    case 'needs-met':
      return householdLacks(layout).every((storey) => storey.lacks.length === 0);
    default:
      return assertNever(goal);
  }
}

/**
 * Why the house no longer keeps to its brief's terms, or null when it does
 * (#909): the hard budget on, funds no higher than the brief's, spent
 * within those funds, the brief's lot. A brief finished outside its terms
 * earns no badge. Spending is checked too: with the funds raised or the
 * budget off, a house can overspend, and lowering the funds or switching
 * the budget back on afterwards must not make it count.
 */
export function briefTermsBroken(layout: RoomLayout, challenge: Challenge): string | null {
  if (!isHardBudgetOn(layout)) return t('game.termsBudgetOff');
  if (budgetOf(layout) > challenge.funds) return t('game.termsFundsRaised', { amount: formatMoney(challenge.funds) });
  const remaining = budgetRemaining(layout) ?? 0;
  if (remaining < 0) return t('game.termsOverspent', { amount: formatMoney(-remaining) });
  if (layout.width !== challenge.width || layout.height !== challenge.depth) return t('game.termsLotResized');
  return null;
}

export interface ChallengeProgress {
  challenge: Challenge;
  goals: ReadonlyArray<{ label: string; met: boolean }>;
  met: number;
  /** Every goal met. */
  done: boolean;
  /** Why the house is outside the brief's terms, or null (`briefTermsBroken`). */
  termsBroken: string | null;
}

/** The house's brief and how far along it is, or null for a house with no brief (or one this version doesn't know). */
export function challengeProgress(layout: RoomLayout, known?: KnownCollisions): ChallengeProgress | null {
  const challenge = layout.challenge ? challengeById(layout.challenge.id) : undefined;
  if (!challenge) return null;
  const goals = challenge.goals.map((goal) => ({ label: goalLabel(goal), met: goalMet(goal, layout, known) }));
  const met = goals.filter((goal) => goal.met).length;
  return { challenge, goals, met, done: met === goals.length, termsBroken: briefTermsBroken(layout, challenge) };
}

/**
 * The empty house a brief starts from: its lot, its storeys, its funds with
 * the hard budget on, and the brief itself. `startedAt` is ms since the epoch.
 */
export function challengeLayout(challenge: Challenge, startedAt: number): RoomLayout {
  const floors: FloorLayout[] = Array.from({ length: challenge.floors }, (_, index) =>
    index === 0
      ? { ...INITIAL_GROUND_FLOOR, items: [] }
      : { id: `floor-${index + 1}`, name: `Floor ${index + 1}`, floorColor: INITIAL_GROUND_FLOOR.floorColor, items: [] }
  );
  return {
    name: challenge.savedName,
    width: challenge.width,
    height: challenge.depth,
    floors,
    roof: DEFAULT_ROOF,
    floorPlanOpacity: 0.5,
    floorPlanFitMode: 'stretch',
    budget: { writeOff: 0, amount: challenge.funds },
    challenge: { id: challenge.id, startedAt },
  };
}

/**
 * Whether `layout` is a brief's lot as it started, nothing done on it yet:
 * starting another brief over it asks nothing, as over the untouched
 * starting house. The house id is a label, not work, and is left out.
 */
export function isUntouchedChallengeLot(layout: RoomLayout): boolean {
  const challenge = layout.challenge ? challengeById(layout.challenge.id) : undefined;
  if (!challenge || !layout.challenge) return false;
  const { id: _id, ...content } = layout;
  return canonicalJson(content) === canonicalJson(challengeLayout(challenge, layout.challenge.startedAt));
}

/** JSON with every object's keys sorted: the schema and the store rebuild objects in their own key order. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) => {
    if (inner === null || typeof inner !== 'object' || Array.isArray(inner)) return inner;
    const record = inner as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map((key) => [key, record[key]]));
  });
}

/**
 * The brief field as loaded from a save, file or link. It REPAIRS, never
 * refuses (see lib/schema.ts): anything that isn't a known brief with a sane
 * start time is dropped, and the house loads without it. Returns `value`
 * itself when it is already clean.
 */
export function repairChallenge(value: unknown): LayoutChallenge | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const { id, startedAt } = value as { id?: unknown; startedAt?: unknown };
  if (typeof id !== 'string' || !challengeById(id)) return undefined;
  const start = typeof startedAt === 'number' && Number.isFinite(startedAt) && startedAt >= 0 ? startedAt : 0;
  if (start === startedAt && Object.keys(value).length === 2) return value as LayoutChallenge;
  return { id, startedAt: start };
}

function assertNever(value: never): never {
  throw new Error(`Unknown challenge goal: ${JSON.stringify(value)}`);
}
