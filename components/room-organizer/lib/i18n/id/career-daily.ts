/** The daily brief: its card, the result card and the tour's score to beat (#1027). */
import { plural, type MessageParams, type Translation } from '../core';
import type { careerDaily as en } from '../en/career-daily';

const n = (p: MessageParams, key = 'count'): number => Number(p[key]);

export const careerDaily: Translation<typeof en> = {
  // panels/daily-card.tsx
  title: 'Proyek harian',
  intro: 'Satu klien setiap hari, sama untuk semua orang. Bangun rumah mereka, lalu bandingkan skor dengan teman.',
  residents: (p: MessageParams) => plural(n(p), { other: '{count} penghuni' }, 'id'),
  lot: 'Lahan {size}',
  floors: (p: MessageParams) => plural(n(p), { other: '{count} lantai' }, 'id'),
  budget: 'Anggaran {amount}',
  fee: 'Honor {amount}',
  wishes: (p: MessageParams) => plural(n(p), { other: '{count} keinginan' }, 'id'),
  streak: (p: MessageParams) => plural(n(p), { other: '{count} hari berturut-turut' }, 'id'),
  noStreak: 'Belum ada rentetan: selesaikan proyek hari ini untuk memulainya.',
  start: 'Mulai proyek hari ini',
  playAgain: 'Main lagi',
  doneToday: 'Selesai hari ini: skor {score}. Klien baru datang besok.',
  notReady: 'Proyek hari ini belum siap.',
  close: 'Tutup proyek harian',
  fold: 'Ciutkan proyek harian',
  show: 'Tampilkan proyek harian',
  // A daily brief played again (practice: never paid, never counted)
  practiceHint: 'Jika dimainkan lagi, ini hanya latihan: tidak dibayar dan tidak dihitung.',
  practiceCard: 'Latihan: rumah ini tidak dibayar dan tidak dihitung dalam karier Anda.',
  practiceNotPaid: 'Latihan, tidak dibayar',
  practiceDone: 'Latihan selesai: tidak ada yang dibayar atau dihitung.',
  // panels/daily-result-card.tsx
  resultTitle: 'Hasil proyek harian',
  stars: (p: MessageParams) => plural(n(p), { other: '{count} dari 3 bintang' }, 'id'),
  score: 'Skor',
  leftover: 'Sisa uang',
  topReason: 'Alasan utama',
  thumbnailAlt: 'Rumah yang Anda bangun',
  beatIt: 'Anda mengalahkan skor target: {score}.',
  missedIt: 'Belum berhasil: skor targetnya {score}.',
  share: 'Bagikan hasil',
  continue: 'Lanjutkan',
  shareText: 'Proyek harian {date}: {stars} dari 3 bintang, skor {score}, sisa {leftover}. Bisakah Anda mengalahkannya?',
  sent: 'Hasil terkirim.',
  copied: 'Tautan ke hasil Anda disalin.',
  tooLarge: 'Rumah ini terlalu besar untuk sebuah tautan, jadi hasilnya tidak dapat dibagikan.',
  // panels/daily-score-to-beat.tsx
  toBeat: 'Skor target',
  toBeatLine: 'Skor {score} · sisa {leftover}',
  toBeatBar: 'Target: skor {score} · sisa {leftover}',
  toBeatToday: 'Proyek harian hari ini: bisakah Anda mengalahkannya?',
  toBeatOther: 'Proyek harian {date}',
};
