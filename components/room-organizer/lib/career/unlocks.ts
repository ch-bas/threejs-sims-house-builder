/**
 * What the career opens, level by level (#1026): catalogue tiers per item
 * type, lot kinds, storeys and how many wishes a client brings. Pure.
 *
 * Gating applies in game mode only: free build ('home', or no choice yet)
 * keeps everything open, and an item type this table doesn't know is never
 * locked. A locked item stays in the catalogue, greyed with its level.
 */
import { MAX_FLOORS } from '../constants';
import { CUSTOM_FURNITURE_TYPE } from '../custom-furniture';
import { t, type MessageId } from '../i18n';
import { listPlain } from '../message-lists';
import { CAREER_LEVELS, levelFor, nextLevel } from './levels';
import type { AppMode, CareerLevel, LotKind } from './types';

/** Tier 1 is the starter catalogue; these types need a higher one. */
const TYPE_TIERS: Readonly<Record<string, 2 | 3>> = {
  // Tier 3, premium: the showpieces.
  pool: 3,
  pond: 3,
  'upright-piano': 3,
  aquarium: 3,
  fireplace: 3,
  'wood-stove': 3,
  chandelier: 3,
  'freestanding-bath': 3,
  'corner-sofa': 3,
  'american-fridge': 3,
  'oven-tower': 3,
  'garden-shed': 3,
  // #621
  'hot-tub': 3,
  car: 3,
  'farmhouse-table': 3,
  // Tier 2: most of Catalogue II (#1031–#1035). Single bed and cot stay
  // basics: a child's room must be possible from the first job.
  'bunk-bed': 2,
  'day-bed': 2,
  'vanity-table': 2,
  'chest-of-drawers': 2,
  'blanket-box': 2,
  'coat-stand': 2,
  'shoe-cabinet': 2,
  sideboard: 2,
  'display-cabinet': 2,
  'filing-cabinet': 2,
  'cube-shelving': 2,
  'ladder-shelf': 2,
  'wine-rack': 2,
  'toy-box': 2,
  'office-chair': 2,
  'rocking-chair': 2,
  recliner: 2,
  loveseat: 2,
  'chaise-longue': 2,
  ottoman: 2,
  'bean-bag': 2,
  'high-chair': 2,
  'dining-bench': 2,
  'round-dining-table': 2,
  'bistro-table': 2,
  'console-table': 2,
  'glass-coffee-table': 2,
  'bar-table': 2,
  'kitchen-island': 2,
  'cooker-hood': 2,
  'wall-cupboard': 2,
  'corner-counter': 2,
  'double-vanity': 2,
  'corner-shower': 2,
  'towel-rail': 2,
  'mirror-cabinet': 2,
  'tumble-dryer': 2,
  'laundry-basket': 2,
  radiator: 2,
  boiler: 2,
  'ironing-board': 2,
  'wall-light': 2,
  'arc-floor-lamp': 2,
  'hifi-speakers': 2,
  cactus: 2,
  'indoor-palm': 2,
  'sun-lounger': 2,
  parasol: 2,
  hammock: 2,
  'swing-set': 2,
  trampoline: 2,
  'vegetable-patch': 2,
  'fire-pit': 2,
  column: 2,
  'room-divider': 2,
  // #621
  treadmill: 2,
  'exercise-bike': 2,
  // #1114: the grab rail, the wall bed and the level-access shower are
  // basics (a guest room and a step-free bathroom from the first job, and
  // the two templates that show them load in game mode as they are); the
  // stair lift comes with experience.
  'stair-lift': 2,
};

/** The catalogue tier an item type belongs to: 1 for the starter catalogue and any type not listed. */
export function catalogueTier(type: string): number {
  return Object.hasOwn(TYPE_TIERS, type) ? (TYPE_TIERS[type] ?? 1) : 1;
}

/** The first level that opens a catalogue tier (the top level when none does). */
export function levelForTier(tier: number): number {
  return firstLevel((level) => level.catalogueTier >= tier);
}

/** The first level that offers a lot kind. */
export function levelForLot(kind: LotKind): number {
  return firstLevel((level) => level.lots.includes(kind));
}

/** The first level that allows this many storeys. */
export function levelForFloors(floors: number): number {
  return firstLevel((level) => level.maxFloors >= floors);
}

function firstLevel(opens: (level: CareerLevel) => boolean): number {
  const found = CAREER_LEVELS.find(opens) ?? CAREER_LEVELS[CAREER_LEVELS.length - 1];
  return found?.level ?? 1;
}

/** `typeLockedLevel` for a type no level opens: the player's own furniture (#1110). */
export const NEVER_UNLOCKED = Number.POSITIVE_INFINITY;

/** Why a locked type can't be placed, in the language shown: the level that opens it, or never. */
export function lockedText(level: number): string {
  return level === NEVER_UNLOCKED ? t('furniture.notInGame') : t('careerProgress.itemLocked', { level });
}

/** Whether the career gates anything: game mode only. */
export function careerGates(mode: AppMode | null): boolean {
  return mode === 'game';
}

/**
 * The level that unlocks an item type, or null when it can be placed: always
 * outside game mode, and once the reputation reaches its tier.
 */
export function typeLockedLevel(type: string, mode: AppMode | null, reputation: number): number | null {
  if (!careerGates(mode)) return null;
  // The player's own furniture (#1110) is priced to taste: no level opens it.
  if (type === CUSTOM_FURNITURE_TYPE) return NEVER_UNLOCKED;

  const tier = catalogueTier(type);
  if (tier <= levelFor(reputation).catalogueTier) return null;
  return levelForTier(tier);
}

export interface FloorLimit {
  /** Most storeys a house may have now. */
  readonly max: number;
  /** The level that allows one more storey, when the career is the limit; null otherwise. */
  readonly nextLevel: number | null;
}

/** What the house on screen brings to the storey limit. */
export interface FloorTerms {
  /** A challenge house: it brings its own terms (#1135). */
  readonly challenged?: boolean;
  /** A commission house's brief: the storeys it asks for (#1135 review). */
  readonly briefFloors?: number;
}

/**
 * The storey limit: the app's own outside game mode, the level's in it. A
 * challenge house is never held to the level: its brief may ask for storeys
 * the level doesn't open yet (#1135). A commission house may always have the
 * storeys its brief asks for, so a level lost since can't stop a rebuild.
 */
export function careerFloorLimit(mode: AppMode | null, reputation: number, house: FloorTerms = {}): FloorLimit {
  if (!careerGates(mode) || house.challenged === true) return { max: MAX_FLOORS, nextLevel: null };
  const brief = Number.isFinite(house.briefFloors) ? Math.trunc(house.briefFloors!) : 0;
  const max = Math.min(MAX_FLOORS, Math.max(levelFor(reputation).maxFloors, brief));
  return { max, nextLevel: max < MAX_FLOORS ? levelForFloors(max + 1) : null };
}

/** What reaching a level opens that the level before didn't. */
export interface LevelUnlocks {
  readonly level: number;
  readonly lots: readonly LotKind[];
  /** The catalogue tier it opens, when it opens one. */
  readonly catalogueTier: number | null;
  /** The storeys it allows, when more than before. */
  readonly maxFloors: number | null;
  /** Wishes per client, when more than before. */
  readonly wishes: number | null;
}

export function unlocksAt(level: number): LevelUnlocks | null {
  const index = CAREER_LEVELS.findIndex((candidate) => candidate.level === level);
  const now = CAREER_LEVELS[index];
  if (!now) return null;
  const before = CAREER_LEVELS[index - 1];
  return {
    level,
    lots: now.lots.filter((kind) => !before || !before.lots.includes(kind)),
    catalogueTier: !before || now.catalogueTier > before.catalogueTier ? now.catalogueTier : null,
    maxFloors: !before || now.maxFloors > before.maxFloors ? now.maxFloors : null,
    wishes: !before || now.wishes > before.wishes ? now.wishes : null,
  };
}

/** What the next level opens, or null at the top. */
export function nextUnlocks(reputation: number): LevelUnlocks | null {
  const next = nextLevel(levelFor(reputation).level);
  return next ? unlocksAt(next.level) : null;
}

/** How many item types each tier holds: the career panel's "catalogue" line. */
export function tierSizes(types: readonly string[]): Readonly<Record<1 | 2 | 3, number>> {
  const sizes = { 1: 0, 2: 0, 3: 0 };
  for (const type of new Set(types)) {
    const tier = catalogueTier(type);
    if (tier === 2 || tier === 3) sizes[tier] += 1;
    else sizes[1] += 1;
  }
  return sizes;
}

const LOT_KEYS: Readonly<Record<LotKind, MessageId>> = {
  starter: 'careerProgress.lotStarter',
  narrow: 'careerProgress.lotNarrow',
  corner: 'careerProgress.lotCorner',
  sloped: 'careerProgress.lotSloped',
  wideGarden: 'careerProgress.lotWideGarden',
};

/** What a level opens, as one list in the language shown. */
export function unlockList(opens: LevelUnlocks): string {
  const parts: string[] = opens.lots.map((kind) => t(LOT_KEYS[kind]));
  if (opens.catalogueTier === 2) parts.push(t('careerProgress.unlockTier2'));
  if (opens.catalogueTier === 3) parts.push(t('careerProgress.unlockTier3'));
  if (opens.maxFloors !== null) parts.push(t('careerProgress.unlockFloors', { count: opens.maxFloors }));
  if (opens.wishes !== null) parts.push(t('careerProgress.unlockWishes', { count: opens.wishes }));
  return listPlain(parts);
}
