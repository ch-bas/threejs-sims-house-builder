/** My furniture (#1110). */
import { type MessageParams, type Translation, plural } from '../core';
import type { furniture as en } from '../en/furniture';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const furniture: Translation<typeof en> = {
  title: "Perabot Saya",
  intro: "Tambahkan perabot yang sudah Anda miliki dengan ukuran aslinya. Perabot yang disimpan ditempatkan seperti barang lainnya.",
  empty: "Belum ada perabot.",
  newPiece: "Perabot baru",
  closeForm: "Tutup formulir",
  name: "Nama",
  shape: "Bentuk",
  shapeBox: "Kotak",
  shapeLShape: "Bentuk L",
  shapeCylinder: "Silinder",
  width: "Lebar",
  depth: "Kedalaman",
  height: "Tinggi",
  colour: "Warna",
  category: "Kategori",
  price: "Harga",
  sizeHint: "Ketik meter atau kaki dan inci, misalnya 2,1 m atau 6' 11\".",
  save: "Simpan ke Perabot Saya",
  placeHint: "{name} — klik untuk mengambilnya dan klik lagi untuk menempatkannya, atau tekan Enter untuk menempatkan dan memosisikannya dengan keyboard",
  deleteNamed: "Hapus {name}",
  deleteTitle: "Hapus “{name}”?",
  deleteBody: "Perabot ini keluar dari Perabot Saya. Yang sudah ditempatkan tetap ada di rumah.",
  delete: "Hapus",
  saved: "“{name}” disimpan ke Perabot Saya.",
  noName: "Beri nama perabot ini.",
  badWidth: "Ketik lebar antara {min} dan {max}.",
  badDepth: "Ketik kedalaman antara {min} dan {max}.",
  badHeight: "Ketik tinggi antara {min} dan {max}.",
  badPrice: "Ketik harga antara {min} dan {max}.",
  full: "Perabot Saya penuh: hapus satu perabot terlebih dahulu.",
  notSaved: "Tidak ada ruang lagi di penyimpanan browser ini untuk perabot ini.",
  pieceLine: "{shape} · {size} × {height} · {price}",
  countPieces: (p) => plural(n(p), { other: "{count} perabot dari Perabot Saya" }),
  skippedPieces: (p) => plural(n(p), { other: "{count} perabot dari Perabot Saya: daftar penuh" }),
  failedPieces: "Perabot Saya",
  notInGame: 'Perabot Anda sendiri tidak dapat ditempatkan dalam Mode permainan.',
};
