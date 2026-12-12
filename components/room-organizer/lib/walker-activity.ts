/**
 * Which clip a walker plays for what it is doing (hooks/use-npcs.ts): the
 * meal at the table, the desk, a phone on the sofa, a yawn when tired, a
 * stroll in the garden. Pure, with randomness injected, so the choices are
 * tested here; the walk only asks which clip, and plays it if the body has
 * it (`three/people-model` PEOPLE_CLIPS), else the plain idle.
 */

import { COOK_TYPES } from './garden-chores';
import type { NeedKind } from './npc-need-types';

/** What a walker plays standing at a stop with nothing to use. */
export type StandingClip = 'idle' | 'idleLook' | 'yawn' | 'phoneTalk' | 'phoneText';

/**
 * What a walker plays in a seat. `sitPhone`: the seated legs with the phone
 * in its hands; `sitRead`: with a newspaper held in both (#1205).
 */
export type SeatedClip = 'sitIdle' | 'sitTable' | 'sitPhone' | 'sitRead';

/** What a walker plays using something standing (#617, #904, #1122). */
export type UseClip = 'interact' | 'pickUp' | 'work' | 'idle';

/** The chance of a call or a look at the phone at a stop, each. */
export const PHONE_TALK_CHANCE = 0.08;
export const PHONE_TEXT_CHANCE = 0.1;
/** The chance of a look round at a stop. */
export const LOOK_CHANCE = 0.3;
/** A yawn's chance at a stop: this much rested and by day … */
export const YAWN_BASE_CHANCE = 0.03;
/** … plus this much more the emptier the walker's energy … */
export const YAWN_TIRED_CHANCE = 0.3;
/** … plus this much at night. */
export const YAWN_NIGHT_CHANCE = 0.12;
/** On a sofa or an armchair, resting: the chance of the phone in hand. */
export const SEATED_PHONE_CHANCE = 0.4;
/** On any seat, just sitting a while: the chance of the phone in hand. */
export const IDLE_SEATED_PHONE_CHANCE = 0.3;
/** On a sofa or an armchair, resting or for fun: the chance of the newspaper (#1205). */
export const SEATED_READ_CHANCE = 0.3;
/** What a newspaper is read in (#1205): the sofas and the armchairs. */
export const READING_SEAT_TYPES: ReadonlySet<string> = new Set(['sofa', 'armchair', 'loveseat', 'recliner', 'rocking-chair']);

/** How likely a yawn is at a stop: more the more tired, more at night. */
export function yawnChance(energy: number, night: boolean): number {
  const tired = Math.max(0, Math.min(1, 1 - energy));
  return YAWN_BASE_CHANCE + YAWN_TIRED_CHANCE * tired * tired + (night ? YAWN_NIGHT_CHANCE : 0);
}

/**
 * Standing at a stop with nothing to use: mostly the idle, now and then a
 * look round, a yawn (tired or late), a call or a look at the phone. One
 * random draw.
 */
export function standingClip(energy: number, night: boolean, random: () => number): StandingClip {
  let roll = random();
  const yawn = yawnChance(energy, night);
  if (roll < yawn) return 'yawn';
  roll -= yawn;
  if (roll < PHONE_TALK_CHANCE) return 'phoneTalk';
  roll -= PHONE_TALK_CHANCE;
  if (roll < PHONE_TEXT_CHANCE) return 'phoneText';
  roll -= PHONE_TEXT_CHANCE;
  if (roll < LOOK_CHANCE) return 'idleLook';
  return 'idle';
}

/** What a walker sits down for, as `seatedClip` reads it. */
export interface SeatedFor {
  /** The need met in the seat (`NpcState.using`), null for a sit down. */
  using: NeedKind | null;
  /** Watching a TV from the seat (#910). */
  watchingTv: boolean;
  asleep: boolean;
  /** A table or a desk top in front of the seat (`NpcSeat.atTop`). */
  atTop: boolean;
  /** The seat's item type (`NpcSeat.itemType`): a sofa or an armchair is somewhere to read (#1205). Absent: none. */
  seatType?: string;
}

/**
 * In a seat: at a table to eat, or at the desk with the computer, the arms
 * on the top (`sitTable`, only with a top in front); resting on the sofa or
 * just sitting, now and then the phone in hand, and on a sofa or an
 * armchair, resting or for fun, now and then the newspaper (#1205); asleep
 * or watching TV, still. One random draw at most.
 */
export function seatedClip(seated: Readonly<SeatedFor>, random: () => number): SeatedClip {
  if (seated.asleep || seated.watchingTv) return 'sitIdle';
  // At a table or a desk, the arms on the top: the meal (#904), or the computer.
  if (seated.atTop && (seated.using === 'hunger' || seated.using === 'fun')) return 'sitTable';
  if (seated.using === 'hunger') return 'sitIdle';
  // Fun with no top in front (the computer seen from the sofa): the phone, now and then.
  if (seated.using === 'energy' || seated.using === 'fun') {
    const roll = random();
    if (roll < SEATED_PHONE_CHANCE) return 'sitPhone';
    if (seated.seatType !== undefined && READING_SEAT_TYPES.has(seated.seatType) && roll < SEATED_PHONE_CHANCE + SEATED_READ_CHANCE) return 'sitRead';
    return 'sitIdle';
  }
  if (seated.using === null) return random() < IDLE_SEATED_PHONE_CHANCE ? 'sitPhone' : 'sitIdle';
  return 'sitIdle';
}

/**
 * Using something standing: cooking at the stove works at it; the fridge
 * and washing reach (`interact`); the bookshelf takes a book (`pickUp`);
 * a screen watched standing is the idle.
 */
export function clipForUse(itemType: string | null, need: NeedKind): UseClip {
  if (itemType !== null && COOK_TYPES.has(itemType)) return 'work';
  if (itemType === 'bookshelf') return 'pickUp';
  if (need === 'hunger' || need === 'hygiene') return 'interact';
  return 'idle';
}

/** Seconds a looping use or stand clip lasts, [min, max]. */
export const LOOP_SECONDS: Readonly<Record<'work' | 'phoneTalk' | 'phoneText' | 'idleLook' | 'idle', readonly [number, number]>> = {
  work: [5, 8],
  phoneTalk: [6, 10],
  phoneText: [5, 9],
  idleLook: [4, 6],
  idle: [1.5, 4.5],
};

/** Out on the lot the walk is a stroll, this much slower than indoors. */
export const STROLL_PACE = 0.8;
