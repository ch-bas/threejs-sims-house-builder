import { fill, plural, type MessageParams } from '../core';

/** v2.4 career fixes (#1133, #1136, #1137): a level lost, paid re-rolls of the offers, day averages on the rating card. */
export const fixCareerA = {
  // hooks/use-hand-over.ts, panels/move-in-card.tsx: a hand-over that drops the level (#1136).
  levelLost: 'Back to architect level {level}. Reach level {next} again to unlock: {list}.',
  // panels/commission-offers.tsx: re-rolls past the free one cost career earnings (#1133, #1137).
  otherClientsPrice: 'Other clients ({amount})',
  otherClientsHelp: 'One new set of clients is free; after that each costs {amount} of your career earnings.',
  rerollTooPoor: 'Other clients cost {amount}, and your career earnings are {money}.',
  // lib/career/move-in-text.ts: numbers that are a mean over the simulated days (#1137).
  ateStandingPerDay: (p: MessageParams) =>
    fill(plural(Number(p.count), { one: '{count} meal a day eaten standing up', other: '{count} meals a day eaten standing up' }, 'en'), p),
  stairsForAvoiderPerDay: (p: MessageParams) =>
    fill(
      plural(Number(p.count), { one: '{resident} had to take the stairs once a day, which they avoid', other: '{resident} had to take the stairs {count} times a day, which they avoid' }, 'en'),
      p
    ),
} as const;
