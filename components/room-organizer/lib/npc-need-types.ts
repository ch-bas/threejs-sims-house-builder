/**
 * What each item type is for (#617): the need it meets, if any. A leaf
 * module, so the garden (lib/npc-garden) and the needs (lib/npc-needs) can
 * both read it without importing each other.
 */

/** A walker's needs. */
export type NeedKind = 'hunger' | 'energy' | 'fun' | 'hygiene';

/** What each item type is for: everything else meets no need. */
const NEED_OF_TYPE: Readonly<Record<string, NeedKind>> = {
  fridge: 'hunger',
  stove: 'hunger',
  bed: 'energy',
  sofa: 'energy',
  tv: 'fun',
  bookshelf: 'fun',
  computer: 'fun',
  toilet: 'hygiene',
  shower: 'hygiene',
  bathtub: 'hygiene',
  'bathroom-sink': 'hygiene',
  // Catalogue II (#1031): seats to rest in, like the sofa.
  loveseat: 'energy',
  recliner: 'energy',
  'chaise-longue': 'energy',
  // Catalogue II (#1032)
  'toy-box': 'fun',
  'single-bed': 'energy',
  'day-bed': 'energy',
  // Catalogue II (#1033)
  'american-fridge': 'hunger',
  'oven-tower': 'hunger',
  'freestanding-bath': 'hygiene',
  'corner-shower': 'hygiene',
  'double-vanity': 'hygiene',
  // Catalogue II (#1035); the trampoline and the swing set are garden fun (lib/npc-garden).
  'upright-piano': 'fun',
  // #1114
  'wall-bed': 'energy',
  'level-access-shower': 'hygiene',
};

/** The need an item type meets; null for most things (and prototype keys such as "constructor"). */
export function needOfType(type: string): NeedKind | null {
  return Object.hasOwn(NEED_OF_TYPE, type) ? NEED_OF_TYPE[type]! : null;
}
