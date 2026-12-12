/**
 * Who a placed person is (#1201). A person item may carry `personBody`
 * (one of the eight bodies of lib/person-measures); without it the person
 * keeps the body its id's hash gives, as
 * every house saved before the choice existed does, so those houses look
 * the same. Pure: the builder (three/builders/builders-people.ts), the
 * picker and the reducer read the same answers.
 */

import { PERSON_BODIES } from './person-measures';
import type { FurnitureItem, PersonBodyName } from './types';

/** The bodies, in PERSON_BODIES order (women and men alternating). */
export const PERSON_BODY_NAMES: readonly PersonBodyName[] = PERSON_BODIES.map((spec) => spec.name as PersonBodyName);

const BODY_SET: ReadonlySet<string> = new Set(PERSON_BODY_NAMES);

export function isPersonBodyName(value: unknown): value is PersonBodyName {
  return typeof value === 'string' && BODY_SET.has(value);
}

/**
 * FNV-1a over a string: the seed an item id gives. The same function as
 * three/people-model `hashSeed` (a test holds them together), so the body
 * an unchosen person shows is the one it showed before #1201.
 */
export function personSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The body a placed person is drawn with: its own choice, else the one its id's hash picks. */
export function personBodyOf(item: Pick<FurnitureItem, 'id' | 'personBody'>): PersonBodyName {
  if (isPersonBodyName(item.personBody)) return item.personBody;
  return PERSON_BODY_NAMES[personSeed(item.id) % PERSON_BODY_NAMES.length]!;
}

/** The index of a body in PERSON_BODIES: the seed `pickBody` takes to draw exactly that body. */
export function personBodyIndex(body: PersonBodyName): number {
  return PERSON_BODY_NAMES.indexOf(body);
}

/**
 * The body the next person placed on a storey gets, which the catalogue
 * card shows: the first in PERSON_BODIES order nobody on the storey has
 * yet, so a household of up to eight comes out all different; past that,
 * the first of the least used.
 */
export function nextPersonBody(items: readonly Pick<FurnitureItem, 'id' | 'type' | 'personBody'>[]): PersonBodyName {
  const uses = new Map<PersonBodyName, number>(PERSON_BODY_NAMES.map((name) => [name, 0]));
  for (const item of items) {
    if (item.type !== 'person') continue;
    const body = personBodyOf(item);
    uses.set(body, (uses.get(body) ?? 0) + 1);
  }
  let best = PERSON_BODY_NAMES[0]!;
  for (const name of PERSON_BODY_NAMES) if (uses.get(name)! < uses.get(best)!) best = name;
  return best;
}

/**
 * The body a person placed from the catalogue gets (#1201): the tile's pick
 * while nobody on the storey has it, else the storey's next
 * (`nextPersonBody`, which wraps round after eight).
 */
export function placedPersonBody(picked: unknown, items: readonly Pick<FurnitureItem, 'id' | 'type' | 'personBody'>[]): PersonBodyName {
  if (isPersonBodyName(picked) && !items.some((item) => item.type === 'person' && personBodyOf(item) === picked)) return picked;
  return nextPersonBody(items);
}

/**
 * A copy of a person (duplicate, paste, a cloned storey, a room copy) with
 * the body its source shows written on it (#1201): the copy has a new id,
 * which would hash to another body. The source itself is left as it is.
 */
export function withCopiedLook<T extends Pick<FurnitureItem, 'id' | 'type' | 'personBody'>>(item: T): T {
  if (item.type !== 'person' || isPersonBodyName(item.personBody)) return item;
  return { ...item, personBody: personBodyOf(item) };
}
