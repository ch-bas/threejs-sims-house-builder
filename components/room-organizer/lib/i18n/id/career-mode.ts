import { type MessageParams, plural, type Translation } from '../core';
import type { careerMode as en } from '../en/career-mode';

/** Game or Home builder (#1036), the player set of tools (#1028) and the language entries. */
export const careerMode: Translation<typeof en> = {
  /** The start chooser's first question. */
  modeQuestion: 'Bagaimana Anda ingin memulai?',
  playGame: 'Mainkan permainan',
  playGameBlurb: 'Klien, hari pindahan, penghasilan, dan fitur yang terbuka',
  buildHome: 'Bangun rumah saja',
  buildHomeBlurb: 'Pembangun bebas, dengan semua alat dan barang terbuka',
  back: 'Kembali',
  /** The house menu in the top-left badge. */
  menuButton: 'Menu rumah: bahasa dan mode',
  menuTitle: 'Menu rumah',
  modeHeading: 'Mode',
  modeGame: 'Permainan',
  modeGameHint: 'Klien dan hari pindahan; alat perencanaan disembunyikan',
  modeHome: 'Pembangun rumah',
  modeHomeHint: 'Pembangun bebas dengan semua alat',
  allTools: 'Tampilkan semua alat',
  allToolsHint: 'Ekspor denah, ukuran, kamera, Wi-Fi, dan penjiplakan denah juga dalam permainan',
  /** After a switch: each mode keeps its own house. */
  switchedToGame: 'Mode permainan. Rumah Anda disimpan sampai Anda beralih kembali.',
  switchedToHome: 'Pembangun rumah. Permainan Anda disimpan sampai Anda beralih kembali.',
  switchNoRoom: 'Tidak ada ruang di browser ini untuk menyimpan rumah ini, jadi mode tetap seperti semula. Kosongkan ruang di Kelola → Penyimpanan.',
  switchWhileOpening: 'Rumah Anda masih dibuka. Coba lagi sebentar lagi.',
  otherHouseKeptAside: 'Rumah dari mode lain tidak dapat dibaca, jadi rumah itu disimpan sebagai salinan yang dipulihkan.',
  /** A tab whose house belongs to the other mode, after another tab switched. */
  staleNote: 'Tab lain berganti mode. Muat rumah dari tab itu (Diubah di tab lain → Muat) atau muat ulang halaman ini.',
  switchOtherTab: 'Tab lain berganti mode, jadi rumah ini tidak dialihkan. Muat rumah dari tab itu atau muat ulang halaman ini terlebih dahulu.',
  switchNewer: 'Versi aplikasi yang lebih baru menyimpan rumah ini, jadi mode tetap seperti semula.',
  /** The save indicator and Keep a copy when another tab switched modes. */
  otherModeLabel: 'Tidak disimpan: tab lain berganti mode',
  otherModeDetail: 'Tab lain kini menampilkan rumah dari mode lain. Muat rumah itu atau muat ulang halaman ini; rumah ini disimpan sampai saat itu.',
  copyNotSavedOtherMode: 'Tidak ada yang disimpan: tab lain berganti mode. Muat ulang halaman ini dan coba lagi.',
  /** A backup restore: the other mode’s houses put back. */
  countModeHouses: (p: MessageParams) => plural(Number(p.count ?? 0), { other: 'rumah dari mode lain' }, 'id'),
  restoredHomeToLibrary: 'Rumah mode Pembangun rumah Anda dari cadangan ditambahkan ke Tata letak tersimpan sebagai “{name}”.',
  restoredGameToLibrary: 'Rumah mode Permainan Anda dari cadangan ditambahkan ke Tata letak tersimpan sebagai “{name}”.',
};
