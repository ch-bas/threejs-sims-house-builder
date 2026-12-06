import { plural, type MessageParams } from '../core';

/** "Will it fit?" (#1109): the delivery-route check on a large item's card. */
export const delivery = {
  check: 'Check delivery',
  checkHint: 'Trace the way in from the front door, and find a door, passage or stair it might not pass',
  fits: 'Likely fits: the way in from the front door looks clear.',
  fitsTight: ({ count }: MessageParams) =>
    plural(
      Number(count),
      {
        one: 'Likely fits, but one spot on the way is tight: measure it before delivery day.',
        other: 'Likely fits, but {count} spots on the way are tight: measure them before delivery day.',
      },
      'en'
    ),
  /** The first pinch point, one sentence per reason; {have} and {need} are lengths. */
  doorWidth: 'Check this door: about {have} clear, and the {item} needs at least {need}.',
  doorHeight: 'Check this door: about {have} high, and the {item} needs at least {need}.',
  doorTurn: 'Check this door: only about {have} of room in front of it to turn the {item}.',
  passage: 'Check this passage: about {have} wide, and the {item} needs at least {need}.',
  stairWidth: 'Check the stairs: about {have} wide inside the rail, and the {item} needs at least {need}.',
  stairHeadroom: 'Check the headroom over the stairs: about {have}, and the {item} needs at least {need}.',
  stairTurn: 'Check the turn on the stairs: it is likely too tight for the {item}.',
  noStairs: 'No stairs reach the {floor}, so the {item} can’t be carried there.',
  noWay: 'No way through from the front door to the {item}: a wall closes it off.',
  noDoor: 'This house has no outside door to bring the {item} in through.',
  /** Under a pinch on another storey than the one shown. */
  markedOn: 'The pinch point is marked in red on the plan of the {floor}.',
  caveat: 'A guide only: measure the item and each door on the way before you buy.',
  /** A button under the note: shows the plan of the storey the pinch (or the route) is on. */
  showOn: 'Show on the {floor}',
  loadFailed: 'The delivery check could not load. Check your connection and try again.',
} as const;
