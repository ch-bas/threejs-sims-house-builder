/**
 * #1207: who the household at the hand-over is drawn as, so each brief has
 * its own faces, the same every time it is played. The client (the first
 * grown-up under `ELDER_AGE` of the household, who commissioned the house)
 * comes in work clothes, one of `CLIENT_BODIES`; the other grown-ups wear
 * everyday bodies (`PERSON_BODIES`), no two alike while there are enough,
 * and the children are children (`CHILD_BODIES`, #1197). #1197 review:
 * every body follows the brief: a woman's name (the list it is from,
 * lib/career/names `nameGender`) gets a woman's body, a man's a man's, a
 * girl the girl and a boy the boy; a name of no known list alternates.
 * Elders wear an everyday body, never work clothes: the two that look
 * oldest of the eight first (`ELDER_BODIES`). Pure: a function of the
 * brief's seed and residents, never of the play.
 */

import { CHILD_BODIES, CLIENT_BODIES, PERSON_BODIES, WORK_BODIES, type PersonBodySpec } from '../person-measures';
import { nameGender } from './names';
import type { Commission, Resident } from './types';

type Gender = 'female' | 'male';

/** From this age a resident is an elder: an everyday body, never a client. */
export const ELDER_AGE = 65;

/**
 * The everyday bodies that look oldest, per gender: Business_Female_02
 * (greying fair hair, a blazer) and Male_Adult_03 (grey hair, a tweed
 * jacket). Rocketbox has no older avatar among the eight.
 */
export const ELDER_BODIES: Readonly<Record<Gender, string>> = { female: 'female4', male: 'male3' };

/** A child's size against its body's, by age (#1197): 0.8 at 3 to 1 at 14 and over. */
export function childScale(age: number): number {
  const t = Math.min(1, Math.max(0, (age - 3) / 11));
  return 0.8 + 0.2 * t;
}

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

/** Whether a resident is an elder (a grown-up of `ELDER_AGE` or more). */
export function isElder(resident: Resident): boolean {
  return isGrownUp(resident) && resident.age >= ELDER_AGE;
}

/** A body's gender: its skeleton's (each body on a rig of its own gender). */
function genderOf(spec: PersonBodySpec): Gender {
  return spec.skeleton;
}

/**
 * Each resident's body, by name, in the residents' order: the client in
 * work clothes of their gender, elders in the oldest-looking everyday body
 * of theirs, the other grown-ups in everyday bodies of theirs, no two alike
 * while there are enough, the children as the girl or the boy. A brief
 * with no grown-up under `ELDER_AGE` has no client.
 */
export function householdBodies(commission: Pick<Commission, 'seed' | 'residents'>): string[] {
  const { seed, residents } = commission;
  const client = residents.findIndex((resident) => isGrownUp(resident) && !isElder(resident));
  // A name of no known list: alternate from a seeded start.
  let unknown = mix(seed, 3) % 2;
  const genders: Gender[] = residents.map((resident) => nameGender(resident.nameKey) ?? (unknown++ % 2 === 0 ? 'female' : 'male'));
  const used = new Set<string>();
  const everyday = (gender: Gender, stream: number, prefer?: string): string => {
    if (prefer && !used.has(prefer)) return prefer;
    const pool = PERSON_BODIES.filter((spec) => genderOf(spec) === gender);
    const start = mix(seed, stream) % pool.length;
    for (let i = 0; i < pool.length; i++) {
      const name = pool[(start + i) % pool.length]!.name;
      if (!used.has(name)) return name;
    }
    // More of a gender than bodies: a repeat.
    return pool[start]!.name;
  };
  const bodies: string[] = residents.map(() => '');
  // The elders first, so the oldest-looking bodies are theirs.
  residents.forEach((resident, i) => {
    if (!isElder(resident)) return;
    bodies[i] = everyday(genders[i]!, 4 + i, ELDER_BODIES[genders[i]!]);
    used.add(bodies[i]);
  });
  residents.forEach((resident, i) => {
    if (isElder(resident)) return;
    const gender = genders[i]!;
    if (!isGrownUp(resident)) {
      bodies[i] = CHILD_BODIES.find((spec) => genderOf(spec) === gender)!.name;
    } else if (i === client) {
      const clients = WORK_BODIES.filter((spec) => CLIENT_BODIES.includes(spec.name) && genderOf(spec) === gender);
      bodies[i] = clients[mix(seed, 0) % clients.length]!.name;
    } else {
      bodies[i] = everyday(gender, 1);
    }
    used.add(bodies[i]);
  });
  return bodies;
}

/** Each resident's size against their body's (#1197): a child's by age, null for a grown-up (the walkers' usual variety). */
export function householdScales(commission: Pick<Commission, 'residents'>): (number | null)[] {
  return commission.residents.map((resident) => (isGrownUp(resident) ? null : childScale(resident.age)));
}
