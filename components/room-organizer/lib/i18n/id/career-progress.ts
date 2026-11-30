/** The architect career's progress (#1025, #1026): the career panel, locked catalogue tiles and storeys, the career save's notices. */
import { type MessageParams, plural, type Translation } from '../core';
import type { careerProgress as en } from '../en/career-progress';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);
const signed = (p: MessageParams): string => {
  const delta = n(p, 'delta');
  return delta < 0 ? `−${Math.abs(delta)}` : `+${delta}`;
};

export const careerProgress: Translation<typeof en> = {
  // Unlocks (#1026)
  itemLocked: 'Terbuka pada arsitek level {level}. Selesaikan proyek untuk mendapatkan reputasi.',
  lockedBadge: 'Lv {level}',
  floorsLocked: 'Lebih banyak lantai pada arsitek level {level}.',
  // The career save (#1025)
  alreadyHandedOver: 'Rumah ini sudah diserahkan: rumah ini ada di riwayat karier Anda.',
  notWhileTouring: 'Karier Anda tidak disimpan selama Anda melihat-lihat rumah yang dibagikan.',
  newerCareer: 'Karier Anda disimpan oleh versi aplikasi yang lebih baru, jadi versi ini tidak akan mengubahnya. Muat ulang untuk memperbarui.',
  noRoom: 'Karier Anda tidak dapat disimpan: penyimpanan browser ini penuh. Hapus tata letak tersimpan atau titik pemulihan lama, lalu coba lagi.',
  invalidCareer: 'Penyerahan ini tidak dapat dicatat: hasilnya tidak sesuai. Tidak ada yang dibayar atau disimpan.',
  storageBlocked: 'Karier Anda tidak dapat disimpan: browser ini memblokir penyimpanan untuk situs ini.',
  backupHoldsCareer: (p: MessageParams) =>
    plural(n(p), { other: 'karier arsitek Anda ({count} rumah selesai)' }, 'id'),
  restoredCareer: (p: MessageParams) =>
    plural(n(p), { other: '{count} rumah selesai untuk karier Anda' }, 'id'),
  failedCareer: 'karier Anda',
  // The career panel
  title: 'Karier arsitek',
  level: 'Level {level}',
  earnings: 'Penghasilan',
  reputation: 'Reputasi',
  towardsNext: 'Kemajuan ke level berikutnya',
  progressText: '{into} dari {span} reputasi menuju level {level}',
  topLevel: 'Level tertinggi tercapai',
  nextOpens: 'Level {level} membuka: {list}',
  lotStarter: 'lahan pemula',
  lotNarrow: 'lahan deret sempit',
  lotCorner: 'lahan sudut',
  lotSloped: 'lahan miring',
  lotWideGarden: 'lahan dengan taman luas',
  unlockTier2: 'lebih banyak isi katalog',
  unlockTier3: 'barang premium',
  unlockFloors: (p: MessageParams) => plural(n(p), { other: 'hingga {count} lantai' }, 'id'),
  unlockWishes: (p: MessageParams) => plural(n(p), { other: 'klien dengan {count} keinginan' }, 'id'),
  levelReached: 'Arsitek level {level}! Baru: {list}.',
  history: 'Rumah yang selesai',
  historyEmpty: 'Belum ada rumah yang diserahkan. Setiap rumah membayar honornya dan membangun reputasi Anda.',
  starsLabel: (p: MessageParams) => plural(n(p), { other: '{count} dari 3 bintang' }, 'id'),
  paid: 'Dibayar {amount}',
  reputationChange: (p: MessageParams) => `${signed(p)} reputasi`,
  dailyTag: 'Proyek harian',
  quickTag: 'Pekerjaan singkat',
  commissionFallback: 'Proyek',
  houseGone: 'Rumah tersimpannya telah dihapus.',
  noNewTab: 'Browser tidak membuka tab baru. Izinkan pop-up untuk situs ini dan coba lagi.',
  tooBigToView: 'Rumah ini terlalu besar untuk dibuka sebagai tautan.',
  view: 'Lihat',
  viewHint: 'Buka dalam mode hanya-baca di tab baru',
  viewNamed: 'Lihat “{name}”',
  copy: 'Buka salinan',
  copyHint: 'Simpan salinan ke pustaka Anda dan buka untuk terus membangun',
  copyNamed: 'Buka salinan “{name}”',
  copyQuestion: 'Buka salinan “{name}”?',
  copyName: '{name} (salinan)',
  openedCopy: 'Salinan “{name}” dibuka. Urungkan akan mengembalikan rumah Anda sebelumnya.',
};
