import { plural, type MessageParams } from '../core';

/** Room mood and cosiness (#1125): the plan badge's reading, its reasons, and the Statistics section. */
export const mood = {
  title: 'Cosiness',
  help: 'How each room feels: warm lamps, plants, soft things, daylight and matching colours add; clutter and clashing colours take away.',
  /** feel: Bare, Homely or Cosy; hearts: "♥♥♥♡♡". */
  badge: '{feel} {hearts}',
  /** The badge in words, for screen readers and the zone chip: feel, then hearts ("4 of 5 hearts"). */
  badgeSpoken: '{feel} ({hearts})',
  /** count, total: numbers. */
  heartsOf: '{count} of {total} hearts',
  feelBare: 'Bare',
  feelHomely: 'Homely',
  feelCosy: 'Cosy',
  /** badge: "Cosy ♥♥♥♥♡"; reasons: the list of reasons. */
  line: '{badge}: {reasons}',
  /** what: one of the reasons below; points: a number. */
  reasonUp: '{what} (+{points})',
  reasonDown: '{what} (−{points})',
  warmLamps: (p: MessageParams) => plural(Number(p.count), { one: '{count} lamp with warm light', other: '{count} lamps with warm light' }, 'en'),
  fire: 'a fire or candles',
  plants: (p: MessageParams) => plural(Number(p.count), { one: '{count} plant', other: '{count} plants' }, 'en'),
  soft: 'somewhere soft to sit or sleep',
  rug: 'a rug',
  curtains: 'curtains',
  window: 'daylight from a window',
  harmony: 'colours that go together',
  clash: 'clashing colours',
  clutter: (p: MessageParams) => plural(Number(p.count), { one: 'crowded: {count} piece', other: 'crowded: {count} pieces' }, 'en'),
  nothingYet: 'nothing adds to it yet',
};
