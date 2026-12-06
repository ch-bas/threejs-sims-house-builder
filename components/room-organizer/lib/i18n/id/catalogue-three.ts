import type { Translation } from '../core';
import type { catalogueThree as en } from '../en/catalogue-three';

export const catalogueThree: Translation<typeof en> = {
  favourites: 'Favorit',
  recent: 'Terbaru',
  addFavourite: 'Tambahkan “{item}” ke Favorit',
  removeFavourite: 'Hapus “{item}” dari Favorit',
  favouritesEmpty: 'Beri bintang pada barang di katalog untuk menyimpannya di sini.',
  recentEmpty: 'Barang yang terakhir Anda tempatkan muncul di sini.',
  showFavourites: 'Tampilkan barang favorit Anda',
  showRecent: 'Tampilkan barang yang terakhir Anda tempatkan',
  pickColour: 'Ambil warna dari rumah',
  stopPicking: 'Berhenti mengambil warna',
  pickingColour: 'Klik dinding, lantai, atau barang untuk mengambil warnanya, atau tekan Esc untuk berhenti.',
  pickingColourTouch: 'Ketuk dinding, lantai, atau barang untuk mengambil warnanya, atau ketuk pipet lagi untuk berhenti.',
  colourTaken: 'Warna diambil: {colour}',
  nothingToSample: 'Tidak ada warna yang bisa diambil di sana.',
};
