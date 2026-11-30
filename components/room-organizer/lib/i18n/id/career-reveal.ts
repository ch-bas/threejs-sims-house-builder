/** The move-in reveal (#1030): handing a house over, the day played back, the stars. */
import { type MessageParams, plural, type Translation } from '../core';
import type { careerReveal as en } from '../en/career-reveal';

export const careerReveal: Translation<typeof en> = {
  region: 'Hari pindahan',
  /** household: the household's name, as the commission says it. */
  titleFor: 'Hari pindahan: {household}',
  arriving: 'Mereka sudah di depan pintu…',
  /** time: a clock reading, "07:00". */
  clock: 'Pukul {time}',
  dayProgress: 'Hari pertama mereka',
  skip: 'Langsung ke penilaian',
  /** resident: a resident's first name. */
  woke: '{resident} bangun tidur.',
  ate: '{resident} makan di meja.',
  ateStanding: '{resident} makan sambil berdiri.',
  washed: '{resident} mandi.',
  queued: '{resident} mengantre kamar mandi.',
  worked: '{resident} menyelesaikan sedikit pekerjaan.',
  played: '{resident} bersenang-senang.',
  rested: '{resident} bersantai sejenak.',
  slept: '{resident} pergi tidur.',
  wentOutside: '{resident} keluar rumah.',
  /** resident; text: what they said, a whole sentence. */
  said: '{resident}: “{text}”',
  /** n: 1, 2, … */
  residentFallback: 'Penghuni {n}',
  householdFallback: 'klien Anda',
  findingGood: 'Sesuatu yang mereka sukai.',
  findingBad: 'Sesuatu yang mengganggu mereka.',
  photoBefore: 'Sebelum',
  photoAfter: 'Sesudah',
  photoKept: 'Foto sebelum dan sesudah tersimpan di album.',
  photoAlbumFull: 'Album sudah penuh, jadi penyerahan ini tidak memiliki foto sebelum dan sesudah.',
  /** stars: 1–3. */
  announce: (p: MessageParams) => plural(Number(p.stars), { other: 'Dinilai {count} dari 3 bintang.' }, 'id'),
};
