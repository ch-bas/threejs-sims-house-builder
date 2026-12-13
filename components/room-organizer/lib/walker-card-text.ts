/**
 * The walker card's words (#906): a first name per walker, the line saying
 * what it is doing, the bars' labels and what it can't find. Only the card
 * (panels/walker-card.tsx, lazy) imports this, so none of it is in the
 * first load.
 */

import { t, type MessageId } from './i18n';
import type { GardenChore } from './garden-chores';
import type { Expression } from './npc-expression';
import type { NeedKind } from './npc-needs';
import type { WalkerDoing } from './walker-card';

const NAMES: readonly string[] = [
  'Alex', 'Ash', 'Billie', 'Cam', 'Charlie', 'Dani', 'Eden', 'Ellis', 'Frankie', 'Harper', 'Jamie', 'Jo',
  'Jude', 'Kai', 'Kit', 'Lou', 'Morgan', 'Nico', 'Olly', 'Pat', 'Quinn', 'Remy', 'Riley', 'Robin',
  'Rowan', 'Sam', 'Sasha', 'Skye', 'Tam', 'Toni', 'Viv', 'Wren',
];

/**
 * A walker's first name, fixed by its seed. The walk hands out seeds in
 * order across the whole house, and a step coprime with the list's length
 * walks every name before one repeats: 32 walkers, 32 names.
 */
export function walkerName(seed: number): string {
  const n = NAMES.length;
  return NAMES[(((Math.trunc(seed) * 13 + 7) % n) + n) % n]!;
}

const USING_LINES: Readonly<Record<NeedKind, MessageId>> = {
  hunger: 'game.walkerEating',
  energy: 'game.walkerResting',
  fun: 'game.walkerHavingFun',
  hygiene: 'game.walkerWashing',
};

const SEEKING_LINES: Readonly<Record<NeedKind, MessageId>> = {
  hunger: 'game.walkerOffToEat',
  energy: 'game.walkerOffToRest',
  fun: 'game.walkerOffForFun',
  hygiene: 'game.walkerOffToWash',
};

/** The garden chores' lines (#1121, #1122). */
const CHORE_LINES: Readonly<Record<GardenChore, MessageId>> = {
  snowman: 'seasons.choreSnowman',
  water: 'seasons.choreWater',
  harvest: 'seasons.choreHarvest',
  cook: 'seasons.choreCook',
};

/** The card's line: asleep, at a garden chore, using something, on the way to it, chatting, on the phone, or pottering about. */
export function walkerActivity(doing: Readonly<WalkerDoing>): string {
  if (doing.asleep) return t('game.walkerAsleep');
  if (doing.chore) return t(CHORE_LINES[doing.chore]);
  if (doing.using) return t(USING_LINES[doing.using]);
  if (doing.seeking) return t(SEEKING_LINES[doing.seeking]);
  if (doing.chatting) return t('game.walkerChatting');
  if (doing.phone) return t('game.walkerOnPhone');
  return t(doing.seated ? 'game.walkerSitting' : 'game.walkerPottering');
}

/** The card's bars, in `NEED_KINDS` order: full is a need met. Read when shown, in the language shown. */
export const NEED_BAR_LABELS: Readonly<Record<NeedKind, string>> = {
  get hunger() {
    return t('game.needFood');
  },
  get energy() {
    return t('game.needEnergy');
  },
  get fun() {
    return t('game.needFun');
  },
  get hygiene() {
    return t('game.needHygiene');
  },
};

/** What the card says a walker with a bubble goes without. */
export const WANT_LINES: Readonly<Record<NeedKind, string>> = {
  get hunger() {
    return t('game.wantFood');
  },
  get energy() {
    return t('game.wantBed');
  },
  get fun() {
    return t('game.wantFun');
  },
  get hygiene() {
    return t('game.wantWash');
  },
};

const EXPRESSION_LINES: Readonly<Record<Exclude<Expression, 'content'>, MessageId>> = {
  pleased: 'game.walkerLooksPleased',
  tired: 'game.walkerLooksTired',
  unhappy: 'game.walkerLooksUnhappy',
};

/** #1209: the word for the expression a walker's face shows, or null when content (nothing to say). */
export function walkerExpressionLabel(expression: Expression | undefined): string | null {
  if (!expression || expression === 'content' || !Object.hasOwn(EXPRESSION_LINES, expression)) return null;
  return t(EXPRESSION_LINES[expression]);
}
