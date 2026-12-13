/**
 * #1207: who the household at the hand-over is drawn as, so each brief has
 * its own faces, the same every time it is played. The client (the first
 * grown-up of the household, who commissioned the house) comes in work
 * clothes, one of `CLIENT_BODIES`; the rest of the household wear everyday
 * bodies (`PERSON_BODIES`), no two alike. Pure: a function of the brief's
 * seed and residents, never of the play.
 */

import { CLIENT_BODIES, PERSON_BODIES } from '../person-measures';
import type { Commission, Resident } from './types';

/** A whole number in 0…2³²−1 from a seed and a stream (a mix, so neighbouring seeds draw apart). */
function mix(seed: number, stream: number): number {
  let h = (Math.trunc(seed) ^ Math.imul(stream + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Whether a resident is a grown-up: a client is never a child. */
export function isGrownUp(resident: Resident): boolean {
  return !resident.traits.includes('child');
}

/**
 * Each resident's body, by name, in the residents' order: the first
 * grown-up in a client's work clothes, everyone else in an everyday body,
 * no two alike up to eight. A brief with no grown-up has no client.
 */
export function householdBodies(commission: Pick<Commission, 'seed' | 'residents'>): string[] {
  const { seed, residents } = commission;
  const client = residents.findIndex(isGrownUp);
  const start = mix(seed, 1) % PERSON_BODIES.length;
  let next = 0;
  return residents.map((_, i) => {
    if (i === client) return CLIENT_BODIES[mix(seed, 0) % CLIENT_BODIES.length]!;
    return PERSON_BODIES[(start + next++) % PERSON_BODIES.length]!.name;
  });
}
