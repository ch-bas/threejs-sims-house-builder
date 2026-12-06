import { CHALLENGES, challengeAchievementId, challengeProgress, type Challenge } from './challenges';
import { DEFAULT_ROOF, ROOF_STYLE_DEFAULT_COLORS } from './constants';
import { isCustomPiece } from './custom-furniture';
import { formatMoney } from './format';
import { totalCost } from './geometry';
import { t, type MessageId } from './i18n';
import { furnishedRooms, ROOM_CHECKS, type HouseRoomScore, type KnownCollisions, type RoomType } from './room-score';
import { ENTRANCE_DOOR_ID, ENTRANCE_WALL_ID } from './street';
import type { ModeTool } from './career/mode-tools';
import type { RoomLayout } from './types';

// Furniture types that read as "planted greenery" in the catalog — kept in sync
// with the `outdoor`/`decor` plant entries in FURNITURE_CATALOG. Water features
// (pond, pool, birdbath) are intentionally excluded.
const PLANTED_TYPES: ReadonlySet<string> = new Set([
  'plant',
  'flowerpot',
  'tree',
  'pine-tree',
  'bush',
  'hedge',
  'flowerbed',
  'tulips',
  'sunflower',
  'rose-bush',
]);

/** The rooms Home Sweet Home asks for, and the stars each needs. */
const HOME_ROOMS: readonly RoomType[] = ['bedroom', 'kitchen', 'bathroom', 'living'];
const HOME_MIN_STARS = 3;

export interface Achievement {
  id: string;
  name: string;
  description: string;
  icon: string;
  isMet(layout: RoomLayout): boolean;
  /**
   * How far along the goal is, for goals that are counts (items, floors,
   * doors, …). An edit that raises it earns the goal even when a loaded house
   * already met it: placing another access point is doing the thing (#450).
   * Goals that aren't counts ("under §3,000") leave it out.
   */
  progress?(layout: RoomLayout): number;
  /** Set on a brief's completion (#909): the brief's id, so the toast can say so. */
  challengeId?: string;
  /** The tool the goal needs, when a mode may leave it out (#1134): the list hides the goal with it. */
  tool?: ModeTool;
}

export const ACHIEVEMENTS: readonly Achievement[] = [
  {
    id: 'first-steps',
    get name() {
      return t('game.achFirstStepsName');
    },
    get description() {
      return t('game.achFirstStepsDesc');
    },
    icon: '👟',
    isMet: (layout) => allItems(layout).length >= 1,
    progress: (layout) => allItems(layout).length,
  },
  {
    id: 'furnished',
    get name() {
      return t('game.achFurnishedName');
    },
    get description() {
      return t('game.achFurnishedDesc');
    },
    icon: '🪑',
    isMet: (layout) => allItems(layout).length >= 10,
    progress: (layout) => allItems(layout).length,
  },
  {
    id: 'overstuffed',
    get name() {
      return t('game.achOverstuffedName');
    },
    get description() {
      return t('game.achOverstuffedDesc');
    },
    icon: '📦',
    isMet: (layout) => allItems(layout).length >= 25,
    progress: (layout) => allItems(layout).length,
  },
  {
    id: 'big-spender',
    get name() {
      return t('game.achBigSpenderName');
    },
    get description() {
      return t('game.achBigSpenderDesc', { amount: formatMoney(10_000) });
    },
    icon: '💸',
    // "over" means strictly greater than — exactly 10,000 doesn't count.
    isMet: (layout) => totalCost(allItems(layout)) > 10_000,
    progress: (layout) => totalCost(allItems(layout)),
  },
  {
    id: 'wifi-everywhere',
    get name() {
      return t('game.achWifiName');
    },
    get description() {
      return t('game.achWifiDesc');
    },
    icon: '📶',
    tool: 'wifi',
    isMet: (layout) => allItems(layout).some((item) => item.isWiFiAccessPoint === true),
    progress: (layout) => allItems(layout).filter((item) => item.isWiFiAccessPoint === true).length,
  },
  {
    id: 'sky-high',
    get name() {
      return t('game.achSkyHighName');
    },
    get description() {
      return t('game.achSkyHighDesc');
    },
    icon: '🌤',
    isMet: (layout) => layout.floors.length >= 2,
    progress: (layout) => layout.floors.length,
  },
  {
    id: 'penthouse',
    get name() {
      return t('game.achPenthouseName');
    },
    get description() {
      return t('game.achPenthouseDesc');
    },
    icon: '🏙',
    isMet: (layout) => layout.floors.length >= 4,
    progress: (layout) => layout.floors.length,
  },
  {
    id: 'going-up',
    get name() {
      return t('game.achGoingUpName');
    },
    get description() {
      return t('game.achGoingUpDesc');
    },
    icon: '🪜',
    isMet: (layout) => allItems(layout).some((item) => item.type === 'stairs'),
    progress: (layout) => countType(layout, 'stairs'),
  },
  {
    id: 'roof-it',
    get name() {
      return t('game.achRoofItName');
    },
    get description() {
      return t('game.achRoofItDesc');
    },
    icon: '🏠',
    // Every layout starts with the default roof, so "has a roof" was met before
    // the first click and could never actually be earned (#165).
    isMet: (layout) => {
      const roof = layout.roof;
      if (!roof || roof.style === 'none') return false;
      // Compare what's actually drawn: a colourless roof renders in its
      // style's default, which for a gable is not the starter colour.
      const color = roof.color ?? ROOF_STYLE_DEFAULT_COLORS[roof.style];
      return roof.style !== DEFAULT_ROOF.style || color.toLowerCase() !== DEFAULT_ROOF.color.toLowerCase();
    },
  },
  {
    id: 'green-thumb',
    get name() {
      return t('game.achGreenThumbName');
    },
    get description() {
      return t('game.achGreenThumbDesc');
    },
    icon: '🌿',
    isMet: (layout) =>
      allItems(layout).filter((item) => PLANTED_TYPES.has(item.type)).length >= 3,
    progress: (layout) => allItems(layout).filter((item) => PLANTED_TYPES.has(item.type)).length,
  },
  {
    id: 'door-installer',
    get name() {
      return t('game.achDoorName');
    },
    get description() {
      return t('game.achDoorDesc');
    },
    icon: '🚪',
    isMet: (layout) => allItems(layout).some((item) => item.type === 'door'),
    progress: (layout) => countType(layout, 'door'),
  },
  {
    id: 'window-watcher',
    get name() {
      return t('game.achWindowName');
    },
    get description() {
      return t('game.achWindowDesc');
    },
    icon: '🪟',
    isMet: (layout) => allItems(layout).filter((item) => item.type === 'window').length >= 3,
    progress: (layout) => countType(layout, 'window'),
  },
  {
    id: 'wall-whisperer',
    get name() {
      return t('game.achWallName');
    },
    get description() {
      return t('game.achWallDesc');
    },
    icon: '🧱',
    isMet: (layout) =>
      layout.floors.some((floor) => (floor.interiorWalls ?? []).some((wall) => wall.id !== ENTRANCE_WALL_ID)),
    progress: (layout) =>
      layout.floors.reduce(
        (sum, floor) => sum + (floor.interiorWalls ?? []).filter((wall) => wall.id !== ENTRANCE_WALL_ID).length,
        0
      ),
  },
  {
    id: 'decorator',
    get name() {
      return t('game.achDecoratorName');
    },
    get description() {
      return t('game.achDecoratorDesc');
    },
    icon: '🎨',
    isMet: (layout) => new Set(allItems(layout).map((item) => item.type)).size >= 6,
    progress: (layout) => new Set(allItems(layout).map((item) => item.type)).size,
  },
  {
    id: 'open-plan',
    get name() {
      return t('game.achOpenPlanName');
    },
    get description() {
      return t('game.achOpenPlanDesc', { amount: formatMoney(3_000) });
    },
    icon: '🏷️',
    isMet: (layout) => {
      const items = allItems(layout);
      // The player's own pieces (#1110), priced to taste, don't make up the five.
      return items.filter((item) => !isCustomPiece(item)).length >= 5 && totalCost(items) < 3_000;
    },
  },
  {
    id: 'real-kitchen',
    get name() {
      return t('game.achKitchenName');
    },
    get description() {
      return t('game.achKitchenDesc');
    },
    icon: '🍳',
    isMet: (layout) => roomsOfType(layout, 'kitchen') >= 1,
    progress: (layout) => roomsOfType(layout, 'kitchen'),
  },
  {
    id: 'five-stars',
    get name() {
      return t('game.achFiveStarsName');
    },
    get description() {
      return t('game.achFiveStarsDesc', { count: ROOM_CHECKS.length });
    },
    icon: '⭐',
    isMet: (layout) => fiveStarRooms(layout) >= 1,
    // Another five-star room is doing the thing (#450). Before the first,
    // the best room's stars keep it a count: 3 to 4 stars is progress.
    progress: (layout) => fiveStarRooms(layout) * (ROOM_CHECKS.length + 1) + bestStars(layout),
  },
  // Five stars in a room of one kind (#613): another such room, or a better
  // best one of the kind before the first, is progress.
  fiveStarRoomOf('five-star-bedroom', 'bedroom', '🛌', 'game.achBedroomFiveName', 'game.achBedroomFiveDesc'),
  fiveStarRoomOf('chefs-kitchen', 'kitchen', '🔪', 'game.achChefName', 'game.achChefDesc'),
  {
    id: 'home-sweet-home',
    get name() {
      return t('game.achHomeName');
    },
    get description() {
      return t('game.achHomeDesc', { stars: HOME_MIN_STARS });
    },
    icon: '🏡',
    isMet: (layout) => homeRoomsMet(layout) === HOME_ROOMS.length,
    // Every room of the four kinds at three stars counts: a second good bedroom too.
    progress: (layout) => homeRooms(layout).length,
  },
  {
    id: 'night-owl',
    get name() {
      return t('game.achNightOwlName');
    },
    get description() {
      return t('game.achNightOwlDesc');
    },
    icon: '🦉',
    isMet: (layout) => {
      const rooms = furnishedRooms(layout);
      return rooms.length > 0 && rooms.every(hasLamp);
    },
    progress: (layout) => furnishedRooms(layout).filter(hasLamp).length,
  },
  // Completing a challenge brief (#909): one each, earned by the edit that
  // meets its last goal. Not a count: a house loaded with every goal met
  // earns nothing until it falls short and is completed again.
  ...CHALLENGES.map(challengeAchievement),
];

function fiveStarRoomOf(id: string, type: RoomType, icon: string, name: MessageId, description: MessageId): Achievement {
  return {
    id,
    get name() {
      return t(name);
    },
    get description() {
      return t(description, { count: ROOM_CHECKS.length });
    },
    icon,
    isMet: (layout) => fiveStarRooms(layout, type) >= 1,
    progress: (layout) => fiveStarRooms(layout, type) * (ROOM_CHECKS.length + 1) + bestStars(layout, type),
  };
}

function challengeAchievement(challenge: Challenge): Achievement {
  return {
    id: challengeAchievementId(challenge.id),
    get name() {
      return challenge.name;
    },
    get description() {
      return t('game.achChallengeDesc', { name: challenge.name });
    },
    icon: challenge.badge,
    challengeId: challenge.id,
    // Only within the brief's terms: raising the funds, switching the hard
    // budget off or resizing the lot forfeits the badge.
    isMet: (layout) => {
      if (layout.challenge?.id !== challenge.id) return false;
      const progress = challengeProgress(layout);
      return progress !== null && progress.done && progress.termsBroken === null;
    },
  };
}

/**
 * How the layout on screen came to be, as far as achievements care (#450).
 *
 * - `loaded`: a house the player didn't build here, or not just now: the
 *   starting house, the saved or shared house the session opens on, a
 *   template, a library house, a restore point, an import, a cross-tab
 *   adopt, an undo/redo step. It earns nothing; what the player really
 *   earned was saved when they earned it.
 * - `edit`: the player changed the house.
 */
export type LayoutChange = 'loaded' | 'edit';

/**
 * The achievements a layout change earns. An edit earns a goal it meets
 * when the goal wasn't met before it, or when the edit raised the goal's
 * own count: a template that already has an access point doesn't hand out
 * "Wi-Fi Everywhere", but placing another one earns it.
 */
export function achievementsEarned(
  change: LayoutChange,
  before: RoomLayout | null,
  now: RoomLayout,
  unlocked: ReadonlySet<string>,
  known: { before?: KnownCollisions | undefined; now?: KnownCollisions | undefined } = {}
): Achievement[] {
  if (change === 'loaded' || before === null) return [];
  // The room goals score the active storey with the editor's own collisions
  // (`collidingIds`, as each layout was on screen): no collision pass per edit.
  if (ROOM_GOAL_IDS.some((id) => !unlocked.has(id)) || playsUnearnedBrief(now, unlocked) || playsUnearnedBrief(before, unlocked)) {
    primeRooms(now, known.now);
    primeRooms(before, known.before);
  }
  return ACHIEVEMENTS.filter((achievement) => {
    if (unlocked.has(achievement.id) || !achievement.isMet(now)) return false;
    if (!achievement.isMet(before)) return true;
    return achievement.progress !== undefined && achievement.progress(now) > achievement.progress(before);
  });
}

/**
 * Everything the player placed. The porch's door and back wall come with the
 * recessed entrance — structure, not furniture — so they earn nothing (#382).
 */
function allItems(layout: RoomLayout): RoomLayout['floors'][number]['items'] {
  return layout.floors.flatMap((floor) => floor.items.filter((item) => item.id !== ENTRANCE_DOOR_ID));
}

function countType(layout: RoomLayout, type: string): number {
  return allItems(layout).filter((item) => item.type === type).length;
}

/** Scores `layout` with what the editor knew of its active storey, before a goal asks without it. */
function primeRooms(layout: RoomLayout, known: KnownCollisions | undefined): void {
  if (known) furnishedRooms(layout, known);
}

/** The goals that read room scores (`furnishedRooms`); achievements.test.ts checks the list is whole. */
export const ROOM_GOAL_IDS: readonly string[] = ['real-kitchen', 'five-stars', 'five-star-bedroom', 'chefs-kitchen', 'home-sweet-home', 'night-owl'];

/** Whether the house is played under a brief whose badge isn't earned yet: its goals may read room scores (#909). */
function playsUnearnedBrief(layout: RoomLayout, unlocked: ReadonlySet<string>): boolean {
  return layout.challenge !== undefined && !unlocked.has(challengeAchievementId(layout.challenge.id));
}

function roomsOfType(layout: RoomLayout, type: RoomType): number {
  return furnishedRooms(layout).filter((room) => room.type === type).length;
}

/** The best stars of any room, or of any room of `type`. */
function bestStars(layout: RoomLayout, type?: RoomType): number {
  return furnishedRooms(layout).reduce((best, room) => (type === undefined || room.type === type ? Math.max(best, room.stars) : best), 0);
}

/** Rooms with every star, of any type or of `type`. */
function fiveStarRooms(layout: RoomLayout, type?: RoomType): number {
  return furnishedRooms(layout).filter((room) => room.stars >= ROOM_CHECKS.length && (type === undefined || room.type === type)).length;
}

/** The rooms Home Sweet Home counts: the four kinds, at its stars or more. */
function homeRooms(layout: RoomLayout): readonly HouseRoomScore[] {
  return furnishedRooms(layout).filter((room) => room.type !== null && HOME_ROOMS.includes(room.type) && room.stars >= HOME_MIN_STARS);
}

function homeRoomsMet(layout: RoomLayout): number {
  const rooms = homeRooms(layout);
  return HOME_ROOMS.filter((type) => rooms.some((room) => room.type === type)).length;
}

function hasLamp(room: HouseRoomScore): boolean {
  return !room.missing.includes('lamp');
}

const STORAGE_KEY = 'standalone-room-organizer-achievements';

export function loadUnlocked(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((id): id is string => typeof id === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

/**
 * Persists the unlocks, merged with what is stored: another tab may have
 * unlocked something since this one loaded, and must not lose it.
 */
export function saveUnlocked(unlocked: ReadonlySet<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const merged = new Set([...loadUnlocked(), ...unlocked]);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(merged)));
  } catch {
    /* ignore */
  }
}
