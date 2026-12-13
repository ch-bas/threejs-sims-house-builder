/**
 * #1207: who the household at the hand-over is drawn as, so each brief has
 * its own faces, the same every time it is played. The client (the first
 * grown-up of the household, who commissioned the house) comes in work
 * clothes, one of `CLIENT_BODIES`; the other grown-ups wear everyday
 * bodies (`PERSON_BODIES`), no two alike, and the children are children
 * (`CHILD_BODIES`, #1197), a girl and a boy taken in turn from a seeded
 * start. Pure: a function of the brief's seed and residents, never of the
 * play.
 */

import { CHILD_BODIES, CLIENT_BODIES, PERSON_BODIES } from '../person-measures';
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
 * grown-up in a client's work clothes, the other grown-ups in everyday
 * bodies, no two alike up to eight, the children in the child bodies. A
 * brief with no grown-up has no client.
 */
export function householdBodies(commission: Pick<Commission, 'seed' | 'residents'>): string[] {
  const { seed, residents } = commission;
  const client = residents.findIndex(isGrownUp);
  const start = mix(seed, 1) % PERSON_BODIES.length;
  const childStart = mix(seed, 2) % CHILD_BODIES.length;
  let next = 0;
  let nextChild = 0;
  return residents.map((resident, i) => {
    if (i === client) return CLIENT_BODIES[mix(seed, 0) % CLIENT_BODIES.length]!;
    if (!isGrownUp(resident)) return CHILD_BODIES[(childStart + nextChild++) % CHILD_BODIES.length]!.name;
    return PERSON_BODIES[(start + next++) % PERSON_BODIES.length]!.name;
  });
}
