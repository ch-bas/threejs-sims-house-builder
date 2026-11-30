import type { Translation } from '../core';
import type { careerOffers as en } from '../en/career-offers';
/** The commission offers and the commission card (#1022). */
export const careerOffers: Translation<typeof en> = {
  offersTitle: 'Klien yang mencari arsitek',
  offersIntro: 'Pilih klien. Dana mereka membiayai pembangunan, dengan anggaran ketat aktif; honor Anda bertambah sesuai kepuasan mereka pada hari pindahan.',
  level: 'Level {level}',
  funds: 'Dana {amount}',
  fee: 'Honor hingga {amount}',
  wishes: 'Keinginan',
  residents: 'Penghuni',
  take: 'Ambil proyek ini',
  takeFor: 'Ambil proyek untuk {names}',
  close: 'Tutup',
  otherClients: 'Klien lain',
  replaceTitle: 'Mulai proyek untuk {names}?',
  fundsNote: ' Dana klien sebesar {funds} menjadi anggaran rumah, dengan anggaran ketat aktif.',
  started: 'Proyek dimulai: {names}. Urungkan akan mengembalikan rumah Anda sebelumnya.',
  entry: 'Proyek klien…',
  entryHelp: 'Sebuah rumah tangga dengan dana dan keinginan meminta Anda membangun rumah mereka.',
  // The card.
  cardLabel: 'Proyek untuk {names}',
  fold: 'Ciutkan proyek',
  show: 'Tampilkan proyek',
  wishesMet: '{met} dari {total} keinginan terpenuhi',
  wishMet: ' (terpenuhi)',
  wishNotYet: ' (belum)',
  fundsLeft: 'Sisa {amount} dari {funds}',
  handOver: 'Serahkan rumah',
  handOverLater: 'Penyerahan rumah dilakukan pada hari pindahan',
  outsideTerms: 'Di luar ketentuan klien: {terms}.',
  /** One of the terms, after "Di luar ketentuan klien:". */
  termsFewerStoreys: 'permintaan klien {count} lantai, tetapi rumah ini memiliki lebih sedikit',
};
