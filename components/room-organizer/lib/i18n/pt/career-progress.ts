/** The architect career's progress (#1025, #1026): the career panel, locked catalogue tiles and storeys, the career save's notices. */
import { type MessageParams, plural, type Translation } from '../core';
import type { careerProgress as en } from '../en/career-progress';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);
const signed = (p: MessageParams): string => {
  const delta = n(p, 'delta');
  return delta < 0 ? `−${Math.abs(delta)}` : `+${delta}`;
};

// Placeholder: the English text until it is translated.
export const careerProgress: Translation<typeof en> = {
  // Unlocks (#1026)
  itemLocked: 'Unlocks at architect level {level}. Finish commissions to earn reputation.',
  lockedBadge: 'Lv {level}',
  floorsLocked: 'More storeys at architect level {level}.',
  // The career save (#1025)
  alreadyHandedOver: 'This house was already handed over: it is in your career history.',
  notWhileTouring: "Your career isn't saved while you look round a shared house.",
  newerCareer: "Your career was saved by a newer version of the app, so this one won't change it. Reload to update.",
  noRoom: "Your career couldn't be saved: this browser's storage is full. Delete a saved layout or an old restore point and try again.",
  invalidCareer: "This hand-over couldn't be recorded: its result didn't add up. Nothing was paid or saved.",
  storageBlocked: "Your career couldn't be saved: this browser blocks storage for the site.",
  backupHoldsCareer: (p: MessageParams) =>
    plural(n(p), { one: 'your architect career ({count} finished house)', other: 'your architect career ({count} finished houses)' }),
  restoredCareer: (p: MessageParams) =>
    plural(n(p), { one: '{count} finished house for your career', other: '{count} finished houses for your career' }),
  failedCareer: 'your career',
  // The career panel
  title: 'Architect career',
  level: 'Level {level}',
  earnings: 'Earnings',
  reputation: 'Reputation',
  towardsNext: 'Progress to the next level',
  progressText: '{into} of {span} reputation to level {level}',
  topLevel: 'Top level reached',
  nextOpens: 'Level {level} opens: {list}',
  lotStarter: 'starter lots',
  lotNarrow: 'narrow terrace lots',
  lotCorner: 'corner lots',
  lotSloped: 'sloped lots',
  lotWideGarden: 'lots with a wide garden',
  unlockTier2: 'more of the catalogue',
  unlockTier3: 'premium pieces',
  unlockFloors: (p: MessageParams) => plural(n(p), { one: 'up to {count} storey', other: 'up to {count} storeys' }),
  unlockWishes: (p: MessageParams) => plural(n(p), { one: 'clients with {count} wish', other: 'clients with {count} wishes' }),
  levelReached: 'Architect level {level}! New: {list}.',
  history: 'Finished houses',
  historyEmpty: 'No houses handed over yet. Each one pays its fee and builds your reputation.',
  starsLabel: (p: MessageParams) => plural(n(p), { one: '{count} of 3 stars', other: '{count} of 3 stars' }),
  paid: 'Paid {amount}',
  reputationChange: (p: MessageParams) => `${signed(p)} reputation`,
  dailyTag: 'Daily brief',
  quickTag: 'Quick job',
  commissionFallback: 'Commission',
  houseGone: 'Its saved house was deleted.',
  noNewTab: "The browser didn't open a new tab. Allow pop-ups for this site and try again.",
  tooBigToView: 'This house is too big to open as a link.',
  view: 'View',
  viewHint: 'Open it read-only in a new tab',
  viewNamed: 'View “{name}”',
  copy: 'Open a copy',
  copyHint: 'Save a copy to your library and open it to keep building',
  copyNamed: 'Open a copy of “{name}”',
  copyQuestion: 'Open a copy of “{name}”?',
  copyName: '{name} (copy)',
  openedCopy: 'Opened a copy of “{name}”. Undo brings back the house you had.',
};
