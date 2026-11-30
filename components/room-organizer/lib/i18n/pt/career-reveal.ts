/** The move-in reveal (#1030): handing a house over, the day played back, the stars. */
import { type MessageParams, plural, type Translation } from '../core';
import type { careerReveal as en } from '../en/career-reveal';

export const careerReveal: Translation<typeof en> = {
  region: 'Dia da mudança',
  /** household: the household's name, as the commission says it. */
  titleFor: 'Dia da mudança: {household}',
  arriving: 'Eles já estão na porta…',
  /** time: a clock reading, "07:00". */
  clock: 'Agora: {time}',
  dayProgress: 'O primeiro dia deles',
  skip: 'Pular para a avaliação',
  /** resident: a resident's first name. */
  woke: '{resident} acordou.',
  ate: '{resident} comeu à mesa.',
  ateStanding: '{resident} comeu em pé.',
  washed: '{resident} tomou banho.',
  queued: '{resident} entrou na fila do banheiro.',
  worked: '{resident} adiantou o trabalho.',
  played: '{resident} se divertiu um pouco.',
  rested: '{resident} descansou um pouco.',
  slept: '{resident} foi dormir.',
  wentOutside: '{resident} foi lá para fora.',
  /** resident; text: what they said, a whole sentence. */
  said: '{resident}: “{text}”',
  /** n: 1, 2, … */
  residentFallback: 'Morador {n}',
  householdFallback: 'seu cliente',
  findingGood: 'Algo de que eles gostaram.',
  findingBad: 'Algo que os incomodou.',
  photoBefore: 'Antes',
  photoAfter: 'Depois',
  photoKept: 'Uma foto de antes e depois está no álbum.',
  photoAlbumFull: 'O álbum está cheio, então esta entrega não tem foto de antes e depois.',
  /** stars: 1–3. */
  announce: (p: MessageParams) => plural(Number(p.stars), { one: 'Nota: {count} estrela de 3.', other: 'Nota: {count} estrelas de 3.' }, 'pt'),
};
