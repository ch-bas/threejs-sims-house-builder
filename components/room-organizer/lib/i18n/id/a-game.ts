import type { Translation } from '../core';
import type { aGame as en } from '../en/a-game';

export const aGame: Translation<typeof en> = {
  achievementUnlocked: 'Pencapaian terbuka',
  challengeComplete: 'Tantangan selesai',
  queuedMore: ' · {count} lagi',
  dismiss: 'Tutup',
  achievementsTitle: '🏆 Pencapaian',
  achievementsUnlocked: 'Pencapaian terbuka',
  challenges: 'Tantangan',
  challengesCompleted: 'Tantangan selesai',
  progressOf: '{done} dari {total}',
  unlocked: 'Terbuka',
  locked: 'Terkunci',
  foldChecklist: 'Ciutkan daftar periksa',
  showChecklist: 'Tampilkan daftar periksa',
  goalsMet: '{met} dari {total} sasaran tercapai',
  challengeDone: 'Selesai!',
  goalsOf: 'Sasaran {name}',
  goalMet: ' (tercapai)',
  goalNotYet: ' (belum)',
  outsideTerms: 'Di luar ketentuan tantangan: {terms}. Lencana tidak diberikan sampai ketentuannya dipatuhi.',
  stepsProgress: '{count} dari {total} selesai',
  dismissGettingStarted: 'Tutup panduan memulai',
  gettingStarted: 'Memulai',
  allDone: 'Semua selesai. Selamat menikmati rumah Anda!',
  stepDone: ' (selesai)',
};
