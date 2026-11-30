import type { Translation } from '../core';
import type { careerQuick as en } from '../en/career-quick';
/** The quick first job (#1029): its start and its hint chain. */
export const careerQuick: Translation<typeof en> = {
  replaceTitle: 'Mulai pekerjaan singkat sebagai ganti rumah ini?',
  hintsLabel: 'Pekerjaan singkat',
  houseName: 'Pekerjaan singkat',
  /** n, total: the hint's place in the chain. */
  step: 'Langkah {n} dari {total}',
  hintFurnish: 'Dua keinginan klien Anda ada di kartunya. Tambahkan yang mereka minta dari katalog.',
  hintHandOver: 'Setelah kedua keinginan dicentang, tekan Serahkan rumah di kartu.',
  hideHints: 'Sembunyikan petunjuk',
};
