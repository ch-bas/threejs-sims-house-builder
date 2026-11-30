/**
 * The move-in reveal (#1030): the hand-over played as an event. Pure: the
 * timeline (when the household arrives, how the simulated day 07–23 is
 * played back, when each star lands and each reason slides in), where the
 * front door is and the camera pose that looks at it. No React, no
 * Three.js; `hooks/use-move-in-reveal.ts` drives the scene from it.
 *
 * The day plays accelerated: about 75 s for a commission and 30 s for the
 * quick job (#1029). Reduced motion keeps the day's lines but lands every
 * star and reason at once.
 */
import { ORBIT_FOV_DEG } from '../scene-insets';
import { ENTRANCE_DOOR_ID } from '../street';
import type { CameraPose } from '../camera-tween';
import type { FurnitureItem, RoomLayout } from '../types';
import type { HouseFinding, MoveInEvent, MoveInResult } from './types';

/** The simulated day's first and last hour. */
export const REVEAL_DAY_START = 7;
export const REVEAL_DAY_END = 23;

/** When each part of the reveal happens, in ms from its start. */
export interface RevealPlan {
  /** The household walks in from 0 to here; the day starts here. */
  readonly dayStartMs: number;
  /** The day ends and the rating starts. */
  readonly dayEndMs: number;
  /** When the after photo is taken: an afternoon, with the household home. */
  readonly afterPhotoMs: number;
  /** When each star lands, one per star of the result. */
  readonly starMs: readonly number[];
  /** When each shown reason slides in. */
  readonly reasonMs: readonly number[];
  /** Everything has landed: Continue is the only thing left. */
  readonly settledMs: number;
}

export type RevealPhase = 'arriving' | 'day' | 'rating';

/** Reasons the rating shows: the most important few. */
export const REVEAL_REASONS = 3;

interface Pace {
  arrive: number;
  day: number;
  starGap: number;
  reasonGap: number;
}

/** A commission's day, about 75 s in all. */
const COMMISSION_PACE: Pace = { arrive: 4000, day: 62_000, starGap: 800, reasonGap: 700 };
/** The quick job's, about 30 s (#1029). */
const QUICK_PACE: Pace = { arrive: 3000, day: 21_000, starGap: 650, reasonGap: 550 };
/** The pause between the day's end and the first star. */
const BEFORE_STARS_MS = 500;
/** The pause between the last star and the first reason. */
const BEFORE_REASONS_MS = 400;
/** The afternoon hour the after photo is taken at, a skipped day too. */
export const AFTER_PHOTO_HOUR = 16;

export interface RevealOptions {
  readonly quick?: boolean;
  readonly reducedMotion?: boolean;
}

/** The reveal's timeline for a result. */
export function revealPlan(result: Pick<MoveInResult, 'stars' | 'findings'>, { quick = false, reducedMotion = false }: RevealOptions = {}): RevealPlan {
  const pace = quick ? QUICK_PACE : COMMISSION_PACE;
  const dayStartMs = pace.arrive;
  const dayEndMs = dayStartMs + pace.day;
  const afterPhotoMs = dayStartMs + Math.round((pace.day * (AFTER_PHOTO_HOUR - REVEAL_DAY_START)) / (REVEAL_DAY_END - REVEAL_DAY_START));
  const reasons = Math.min(REVEAL_REASONS, result.findings.length);
  if (reducedMotion) {
    // Everything at once: no landing, no sliding.
    const all = dayEndMs;
    return {
      dayStartMs, dayEndMs, afterPhotoMs,
      starMs: Array.from({ length: result.stars }, () => all),
      reasonMs: Array.from({ length: reasons }, () => all),
      settledMs: all,
    };
  }
  const firstStar = dayEndMs + BEFORE_STARS_MS;
  const starMs = Array.from({ length: result.stars }, (_, index) => firstStar + index * pace.starGap);
  const firstReason = (starMs[starMs.length - 1] ?? firstStar) + BEFORE_REASONS_MS;
  const reasonMs = Array.from({ length: reasons }, (_, index) => firstReason + index * pace.reasonGap);
  const settledMs = Math.max(reasonMs[reasonMs.length - 1] ?? 0, starMs[starMs.length - 1] ?? 0, dayEndMs);
  return { dayStartMs, dayEndMs, afterPhotoMs, starMs, reasonMs, settledMs };
}

export function revealPhase(plan: RevealPlan, elapsedMs: number): RevealPhase {
  if (elapsedMs < plan.dayStartMs) return 'arriving';
  if (elapsedMs < plan.dayEndMs) return 'day';
  return 'rating';
}

/** The in-game hour at `elapsedMs`: the first hour while they arrive, the last once rated. */
export function revealHour(plan: RevealPlan, elapsedMs: number): number {
  if (elapsedMs <= plan.dayStartMs) return REVEAL_DAY_START;
  if (elapsedMs >= plan.dayEndMs) return REVEAL_DAY_END;
  const progress = (elapsedMs - plan.dayStartMs) / (plan.dayEndMs - plan.dayStartMs);
  return REVEAL_DAY_START + progress * (REVEAL_DAY_END - REVEAL_DAY_START);
}

/** How far through the day (0..1), for the progress bar. */
export function revealDayProgress(plan: RevealPlan, elapsedMs: number): number {
  return (revealHour(plan, elapsedMs) - REVEAL_DAY_START) / (REVEAL_DAY_END - REVEAL_DAY_START);
}

/** How many of `times` have passed at `elapsedMs`. */
export function landedCount(times: readonly number[], elapsedMs: number): number {
  let count = 0;
  for (const at of times) if (at <= elapsedMs) count++;
  return count;
}

/** The day's events in order of the hour (stable for ties). */
export function eventsInOrder(events: readonly MoveInEvent[]): MoveInEvent[] {
  return events
    .map((event, index) => ({ event, index }))
    .filter(({ event }) => Number.isFinite(event.hour))
    .sort((a, b) => a.event.hour - b.event.hour || a.index - b.index)
    .map(({ event }) => event);
}

/** The latest `count` events that have happened by `hour`, newest last. `ordered`: from `eventsInOrder`. */
export function recentEvents(ordered: readonly MoveInEvent[], hour: number, count = 3): MoveInEvent[] {
  let end = 0;
  while (end < ordered.length && ordered[end]!.hour <= hour) end++;
  return ordered.slice(Math.max(0, end - count), end);
}

/** The reasons the rating shows: the heaviest first, good and bad alike, flavour (weight 0) last. */
export function revealReasons(findings: readonly HouseFinding[], count = REVEAL_REASONS): HouseFinding[] {
  return findings
    .map((finding, index) => ({ finding, index }))
    .sort((a, b) => Math.abs(b.finding.weight) - Math.abs(a.finding.weight) || a.index - b.index)
    .slice(0, count)
    .map(({ finding }) => finding);
}

/** A clock reading "07:00" for an hour. */
export function clockText(hour: number): string {
  const whole = Math.floor(Math.min(23.99, Math.max(0, hour)));
  const minutes = Math.floor((hour - whole) * 60);
  return `${String(whole).padStart(2, '0')}:${String(Math.max(0, Math.min(59, minutes))).padStart(2, '0')}`;
}

const FRONT_TOLERANCE = 0.3;

/**
 * Where the household comes in: the ground floor's door on the front
 * (north) wall nearest the middle, else the porch's door, else the middle
 * of the front wall. World x, z (the house is centred on the origin).
 */
export function frontDoorOf(layout: Pick<RoomLayout, 'height' | 'floors' | 'entrance'>): { x: number; z: number } {
  const frontZ = -layout.height / 2;
  const items: readonly FurnitureItem[] = layout.floors[0]?.items ?? [];
  const doors = items.filter((item) => item.type === 'door' && item.position && Math.abs(item.position.z - frontZ) <= FRONT_TOLERANCE);
  const porch = items.find((item) => item.id === ENTRANCE_DOOR_ID && item.position);
  if (doors.length > 0 && !porch) {
    const nearest = doors.reduce((best, door) => (Math.abs(door.position!.x) < Math.abs(best.position!.x) ? door : best));
    return { x: nearest.position!.x, z: frontZ };
  }
  if (porch?.position) return { x: porch.position.x, z: porch.position.z };
  return { x: layout.entrance?.offset ?? 0, z: frontZ };
}

/** Where the household appears: a step outside the front door. */
export function arrivalSpot(layout: Pick<RoomLayout, 'height' | 'floors' | 'entrance'>): { x: number; z: number } {
  const door = frontDoorOf(layout);
  return { x: door.x, z: door.z - 0.9 };
}

/**
 * How far back the orbit lens (`ORBIT_FOV_DEG`, lib/scene-insets.ts) must
 * stand for `halfWidth` metres either side of its target to fit across a
 * view of `aspect` (width / height): a narrow portrait screen sees far less
 * across than up and down.
 */
export function distanceToFitAcross(halfWidth: number, aspect: number): number {
  const halfVertical = (ORBIT_FOV_DEG * Math.PI) / 360;
  const halfAcross = Math.atan(Math.tan(halfVertical) * Math.max(0.1, aspect));
  return halfWidth / Math.tan(halfAcross);
}

/** The farthest a reveal pose stands back, however narrow the screen. */
const MAX_BACK = 40;

/**
 * The camera at the front door: out on the street side, a little to the
 * side and above, looking at the door at about head height. Far enough
 * back for the whole facade to fit across the view: a
 * portrait phone stands further back (`aspect`: the view's width / height).
 */
export function frontDoorPose(layout: Pick<RoomLayout, 'width' | 'height' | 'floors' | 'entrance'>, aspect = 16 / 10): CameraPose {
  const door = frontDoorOf(layout);
  const base = Math.max(8, Math.min(14, Math.max(layout.width, layout.height) * 1.2));
  // Aimed at the door: the facade's far corner is half the width plus the
  // door's way off the middle from it.
  const back = Math.min(MAX_BACK, Math.max(base, distanceToFitAcross(layout.width / 2 + Math.abs(door.x) + 0.5, aspect)));
  return {
    target: [door.x, 1.3, door.z],
    position: [door.x + back * 0.3, 1.3 + back * 0.35, door.z - back],
  };
}

/**
 * The camera for the day: from the street side, high enough to look down
 * into the house with its walls cut away, the whole footprint in view.
 */
export function dayPose(layout: Pick<RoomLayout, 'width' | 'height'>, aspect = 16 / 10): CameraPose {
  const size = Math.max(layout.width, layout.height);
  const offset: [number, number, number] = [size * 0.35, size * 1.05 + 2, -layout.height / 2 - size * 0.85 - 2];
  // A portrait phone: the same direction, further out until the house fits across.
  const reach = Math.hypot(offset[0], offset[1] - 0.6, offset[2]);
  const scale = Math.min(MAX_BACK / reach, Math.max(1, distanceToFitAcross(size / 2 + 1, aspect) / reach));
  return {
    target: [0, 0.6, 0],
    position: [offset[0] * scale, 0.6 + (offset[1] - 0.6) * scale, offset[2] * scale],
  };
}

/** What a key does while the reveal owns the screen. */
export type RevealKeyAction = 'pass' | 'skip' | 'block';

export interface RevealKeyTarget {
  /** Focus is on one of the reveal card's buttons. */
  readonly onButton: boolean;
  /** The day is still playing (Skip is on offer). */
  readonly playing: boolean;
}

/**
 * Keys during the reveal (review #2, #9): the house's shortcuts (undo, 2D,
 * the walls, the time…) would act on a house whose HUD is hidden, so they
 * stop. Tab moves through the card, Enter and Space press its buttons, and
 * Escape skips the day (the rating then waits for Continue).
 */
export function revealKeyAction(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>, target: RevealKeyTarget): RevealKeyAction {
  if (event.key === 'Escape') return target.playing ? 'skip' : 'block';
  if (event.ctrlKey || event.metaKey || event.altKey) return 'block';
  if (event.key === 'Tab') return 'pass';
  if (target.onButton && (event.key === 'Enter' || event.key === ' ')) return 'pass';
  return 'block';
}
