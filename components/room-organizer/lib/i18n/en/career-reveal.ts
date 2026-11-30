/** The move-in reveal (#1030): handing a house over, the day played back, the stars. */
import { type MessageParams, plural } from '../core';

export const careerReveal = {
  region: 'Move-in day',
  /** household: the household's name, as the commission says it. */
  titleFor: 'Move-in day: {household}',
  arriving: 'They’re at the front door…',
  /** time: a clock reading, "07:00". */
  clock: 'It’s {time}',
  dayProgress: 'Their first day',
  skip: 'Skip to the rating',
  ratingTitle: 'Their rating',
  /** stars: 1–3. */
  stars: '{stars} of 3 stars',
  score: 'Score {score} of 100',
  wishesTitle: 'Their wishes',
  wishMet: 'met',
  wishMissed: 'not met',
  reasonsTitle: 'What they said',
  continue: 'Continue',
  /** resident: a resident's first name. */
  woke: '{resident} woke up.',
  ate: '{resident} ate at the table.',
  ateStanding: '{resident} ate standing up.',
  washed: '{resident} washed.',
  queued: '{resident} queued for the bathroom.',
  worked: '{resident} got some work done.',
  played: '{resident} had some fun.',
  rested: '{resident} put their feet up.',
  slept: '{resident} went to bed.',
  wentOutside: '{resident} went outside.',
  /** resident; text: what they said, a whole sentence. */
  said: '{resident}: “{text}”',
  /** n: 1, 2, … */
  residentFallback: 'Resident {n}',
  householdFallback: 'your client',
  findingGood: 'Something they liked.',
  findingBad: 'Something that bothered them.',
  wishFallback: 'Wish {n}',
  photoBefore: 'Before',
  photoAfter: 'After',
  photoKept: 'A before and after photo is in the album.',
  photoAlbumFull: 'The album is full, so this hand-over has no before and after photo.',
  /** stars: 1–3. */
  announce: (p: MessageParams) => plural(Number(p.stars), { one: 'Rated {count} star of 3.', other: 'Rated {count} stars of 3.' }, 'en'),
} as const;
