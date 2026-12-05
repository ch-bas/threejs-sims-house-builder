import { checkWish, wishLabel } from './career/wishes';
import { cozyPromptById, cozyThingLabel, type CozyPrompt, type CozyWish } from './cozy-prompts';
import { isInsideBuilding } from './footprint';
import { getDisplayUnit, type LengthUnit } from './format';
import type { Commission } from './career/types';
import type { RoomLayout } from './types';

/*
 * A cosy prompt's soft ticks (#1124). Pure: read from the furniture as it
 * stands, no zones needed. A "wish" is one of the clients' wishes
 * (`lib/career/wishes.ts`), checked for a household of no one in
 * particular; "things" ask for a few item types inside the walls (or in the
 * garden). A tick never fails anything: the player finishes when they like.
 */

/**
 * The client the career wishes are checked for: nobody with a trait, so a
 * home office is one desk, and no money (no cosy wish reads it).
 */
const NO_ONE_IN_PARTICULAR: Commission = {
  id: 'cozy',
  seed: 0,
  level: 0,
  householdKey: '',
  residents: [],
  lot: { kind: 'starter', width: 0, depth: 0, floors: 1 },
  budget: 0,
  fee: 0,
  wishes: [],
};

/** Whether the house meets one soft wish now. */
export function cozyWishMet(wish: CozyWish, layout: RoomLayout): boolean {
  switch (wish.kind) {
    case 'wish':
      return checkWish(wish.id, layout, NO_ONE_IN_PARTICULAR).met;
    case 'things': {
      const need = wish.count ?? 1;
      const outside = wish.outside === true;
      const items = layout.floors.flatMap((floor, index) => (outside && index > 0 ? [] : floor.items));
      const placed = items.filter(
        (item) => item.position !== undefined && isInsideBuilding(layout, item.position.x, item.position.z) !== outside
      );
      return wish.needs.every((group) => placed.filter((item) => group.includes(item.type)).length >= need);
    }
    default:
      return assertNever(wish);
  }
}

/** What a soft wish asks for, in the language and unit shown. */
export function cozyWishLabel(wish: CozyWish, layout: RoomLayout, unit: LengthUnit = getDisplayUnit()): string {
  return wish.kind === 'wish' ? wishLabel(wish.id, NO_ONE_IN_PARTICULAR, layout, unit) : cozyThingLabel(wish.key);
}

export interface CozyProgress {
  prompt: CozyPrompt;
  ticks: ReadonlyArray<{ label: string; met: boolean }>;
  met: number;
  /** Every wish ticked: a nudge to finish, never a condition for it. */
  allMet: boolean;
}

/** The house's prompt and its ticks, or null for a house with no prompt (or one this version doesn't know). */
export function cozyProgress(layout: RoomLayout, unit: LengthUnit = getDisplayUnit()): CozyProgress | null {
  const prompt = layout.cozy ? cozyPromptById(layout.cozy.id) : undefined;
  if (!prompt) return null;
  const ticks = prompt.wishes.map((wish) => ({ label: cozyWishLabel(wish, layout, unit), met: cozyWishMet(wish, layout) }));
  const met = ticks.filter((tick) => tick.met).length;
  return { prompt, ticks, met, allMet: met === ticks.length };
}

function assertNever(value: never): never {
  throw new Error(`Unknown cosy wish: ${JSON.stringify(value)}`);
}
