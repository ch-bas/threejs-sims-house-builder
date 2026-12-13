/**
 * Sharper people up close (#1208): when the people drawn with the light
 * bodies (assets/people-rb*.glb, 512 px) swap to their sharp ones
 * (assets/people-rb-sharp-<body>.glb, 1024 px, the unsimplified mesh) and
 * back. Pure: three/sharp-people.ts does the swap, hooks/use-sharp-people.ts
 * runs it.
 *
 * - In photo mode, everyone in the camera's view within `PHOTO_RANGE`.
 * - In EXPLORE, everyone within `CLOSE_RANGE` of the camera (the player's
 *   eyes in the walk), in view or just turned away from.
 * - Never on phones (their memory, their download) or on the Low tier, and
 *   not while the 2D plan shows.
 *
 * Each range has a wider one to leave by, so a person at the edge doesn't
 * swap back and forth. At most `MAX_SHARP_BODIES` bodies are held, worn or
 * not. A sharp body nobody wears is freed after `SHARP_LINGER_SECONDS` (a
 * step back and forth fetches nothing), sooner when the cap needs its room,
 * and at once when photo mode or EXPLORE ends.
 */

import type { QualityTier } from './render-quality';

/** Why people are sharp now; null: nobody is. */
export type SharpMode = 'photo' | 'close' | null;

export interface SharpConditions {
  photo: boolean;
  exploring: boolean;
  /** `drawsForPhone()`. */
  phone: boolean;
  tier: QualityTier;
  view2D: boolean;
}

export function sharpMode({ photo, exploring, phone, tier, view2D }: SharpConditions): SharpMode {
  if (phone || tier === 'low' || view2D) return null;
  if (photo) return 'photo';
  return exploring ? 'close' : null;
}

/** Metres from the camera within which EXPLORE sharpens a person, and past which it lets go. */
export const CLOSE_RANGE = 4;
export const CLOSE_RANGE_OUT = 6;
/** The same in photo mode, for the people in the frame. */
export const PHOTO_RANGE = 15;
export const PHOTO_RANGE_OUT = 18;
/** How long a sharp body nobody wears is kept before it is freed. */
export const SHARP_LINGER_SECONDS = 10;
/** How often the people in view are looked over. */
export const SHARP_CHECK_SECONDS = 0.25;

/**
 * Whether one person should wear its sharp body: `distance` from the camera
 * in metres, `inView` in its frustum, `sharp` whether it does now.
 */
export function wantsSharp(mode: SharpMode, distance: number, inView: boolean, sharp: boolean): boolean {
  if (mode === null || !Number.isFinite(distance)) return false;
  if (mode === 'photo') return inView && distance <= (sharp ? PHOTO_RANGE_OUT : PHOTO_RANGE);
  // Up close a person turned away from stays sharp: looking back finds it so.
  if (sharp) return distance <= CLOSE_RANGE_OUT;
  return inView && distance <= CLOSE_RANGE;
}

/**
 * Most sharp bodies held at once: each costs about 12 MB of texture memory
 * (two 1024 px maps and a 512 px one, with mipmaps), so a photo of all
 * eight would add 100 MB. The nearest people's bodies come first.
 */
export const MAX_SHARP_BODIES = 4;

/** Metres nearer a newcomer must be than a worn body's nearest wearer to take its place at the cap. */
export const DISPLACE_MARGIN = 1;

/**
 * Of the people that want a sharp body, the bodies that get one: up to
 * `MAX_SHARP_BODIES` (people who share a body share its file), the nearest
 * people's first. A body worn now (`worn`) keeps its place unless a
 * newcomer is nearer by `DISPLACE_MARGIN`, so two people at the same
 * distance don't swap bodies every check.
 */
export function sharpBodiesFor(
  wanted: ReadonlyArray<{ body: string; distance: number }>,
  worn: ReadonlySet<string> = new Set(),
  max = MAX_SHARP_BODIES
): Set<string> {
  const nearest = bodyDistances(wanted);
  const ranked = [...nearest].sort((a, b) => a[1] - b[1]);
  const bodies = new Map<string, number>();
  for (const [body, distance] of ranked) if (worn.has(body) && bodies.size < max) bodies.set(body, distance);
  for (const [body, distance] of ranked) {
    if (bodies.has(body)) continue;
    if (bodies.size < max) {
      bodies.set(body, distance);
      continue;
    }
    let farthest: string | null = null;
    for (const [held, at] of bodies) if (farthest === null || at > bodies.get(farthest)!) farthest = held;
    if (farthest !== null && distance + DISPLACE_MARGIN < bodies.get(farthest)!) {
      bodies.delete(farthest);
      bodies.set(body, distance);
    }
  }
  return new Set(bodies.keys());
}

/** Each body's nearest wearer, in metres. */
export function bodyDistances(wanted: ReadonlyArray<{ body: string; distance: number }>): Map<string, number> {
  const nearest = new Map<string, number>();
  for (const { body, distance } of wanted) nearest.set(body, Math.min(distance, nearest.get(body) ?? Number.POSITIVE_INFINITY));
  return nearest;
}

/**
 * The sharp bodies to free now, of the loaded ones nobody wears: those
 * unworn for `SHARP_LINGER_SECONDS` (`unwornSince`, seconds on the same
 * clock as `now`), all of them once the mode is off, and, while more than
 * `max` bodies are held, the unworn ones furthest away (`distances`, a
 * body with no wearer in range first) until `max` are left: the cap is on
 * the memory, not only on the bodies worn.
 */
export function sharpBodiesToFree(
  loaded: Iterable<string>,
  worn: ReadonlySet<string>,
  unwornSince: ReadonlyMap<string, number>,
  now: number,
  mode: SharpMode,
  distances: ReadonlyMap<string, number> = new Map(),
  max = MAX_SHARP_BODIES
): string[] {
  const held = [...loaded];
  const free: string[] = [];
  const spare: string[] = [];
  for (const body of held) {
    if (worn.has(body)) continue;
    const since = unwornSince.get(body) ?? now;
    if (mode === null || now - since >= SHARP_LINGER_SECONDS) free.push(body);
    else spare.push(body);
  }
  const far = (body: string) => distances.get(body) ?? Number.POSITIVE_INFINITY;
  spare.sort((a, b) => far(b) - far(a));
  let count = held.length - free.length;
  for (const body of spare) {
    if (count <= max) break;
    free.push(body);
    count -= 1;
  }
  return free;
}
