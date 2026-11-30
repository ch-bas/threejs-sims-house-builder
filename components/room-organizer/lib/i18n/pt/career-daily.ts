/** The daily brief: its card, the result card and the tour's score to beat (#1027). */
import { plural, type MessageParams, type Translation } from '../core';
import type { careerDaily as en } from '../en/career-daily';

const n = (p: MessageParams, key = 'count'): number => Number(p[key]);

// Placeholder: the English text until it is translated.
export const careerDaily: Translation<typeof en> = {
  // panels/daily-card.tsx
  title: 'Daily brief',
  intro: 'One client a day, the same for everyone. Build their home, then compare scores with friends.',
  residents: (p: MessageParams) => plural(n(p), { one: '{count} resident', other: '{count} residents' }, 'en'),
  lot: 'Lot {size}',
  floors: (p: MessageParams) => plural(n(p), { one: '{count} storey', other: '{count} storeys' }, 'en'),
  budget: 'Budget {amount}',
  fee: 'Fee {amount}',
  wishes: (p: MessageParams) => plural(n(p), { one: '{count} wish', other: '{count} wishes' }, 'en'),
  streak: (p: MessageParams) => plural(n(p), { one: '{count}-day streak', other: '{count}-day streak' }, 'en'),
  noStreak: 'No streak yet: finish today’s brief to start one.',
  start: 'Start today’s brief',
  playAgain: 'Play again',
  doneToday: 'Done today: score {score}. A new client comes tomorrow.',
  notReady: 'Today’s brief isn’t ready yet.',
  close: 'Close the daily brief',
  fold: 'Fold the daily brief',
  show: 'Show the daily brief',
  // A daily brief played again (practice: never paid, never counted)
  practiceHint: 'Played again, it’s practice: not paid and not counted.',
  practiceCard: 'Practice run: this house isn’t paid and doesn’t count in your career.',
  practiceNotPaid: 'Practice, not paid',
  practiceDone: 'Practice run done: nothing was paid or counted.',
  // panels/daily-result-card.tsx
  resultTitle: 'Daily brief result',
  stars: (p: MessageParams) => plural(n(p), { one: '{count} of 3 stars', other: '{count} of 3 stars' }, 'en'),
  score: 'Score',
  leftover: 'Money left',
  topReason: 'Top reason',
  thumbnailAlt: 'The house you built',
  beatIt: 'You beat the score to beat: {score}.',
  missedIt: 'Not quite: the score to beat was {score}.',
  share: 'Share result',
  continue: 'Continue',
  shareText: 'Daily brief {date}: {stars} of 3 stars, score {score}, {leftover} left. Can you beat it?',
  sent: 'Result sent.',
  copied: 'Link to your result copied.',
  tooLarge: 'This house is too large for a link, so the result can’t be shared.',
  // panels/daily-score-to-beat.tsx
  toBeat: 'Score to beat',
  toBeatLine: 'Score {score} · {leftover} left',
  toBeatBar: 'To beat: score {score} · {leftover} left',
  toBeatToday: 'Today’s daily brief: can you beat it?',
  toBeatOther: 'Daily brief of {date}',
};
