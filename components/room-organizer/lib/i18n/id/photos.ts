import type { Translation } from '../core';
import type { photos as en } from '../en/photos';

export const photos: Translation<typeof en> = {
  title: "Fotomu",
  choose: "Pakai fotoku…",
  change: "Ganti foto…",
  remove: "Hapus foto",
  floorImage: "Gambar lantai",
  wallImage: "Gambar dinding",
  chooseImage: "Pakai gambarku…",
  changeImage: "Ganti gambar…",
  removeImage: "Hapus gambar",
  tileWidth: "Lebar ubin",
  tileHeight: "Tinggi ubin",
  tileHint: "Ukuran asli satu ubin, misalnya {example}.",
  tileRange: "Sisi satu ubin antara {min} dan {max}.",
  working: "Membaca gambar…",
  notImage: "File itu bukan gambar.",
  unreadable: "Gambar itu tidak bisa dibaca.",
  sessionOnly: "Browser ini tidak bisa menyimpan gambar, jadi gambar hanya tampil sampai halaman ditutup.",
  shareNote: "Tautan yang dibagikan tidak membawa gambarmu: di sana warnanya yang tampil.",
};
