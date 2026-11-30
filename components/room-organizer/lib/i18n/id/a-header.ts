import { type MessageParams, type Translation, plural } from '../core';
import type { aHeader as en } from '../en/a-header';

/** Indonesian has one form: "1 barang", "3 barang". */
const items = (p: MessageParams): string => plural(Number(p.count), { other: '{count} barang' }, 'id');

export const aHeader: Translation<typeof en> = {
  floor: 'Lantai',
  floors: 'Lantai',
  itemCount: (p) => items(p),
  floorHint: (p) => `${p.name} · ${items(p)}`,
  addAFloor: 'Tambah lantai',
  maxFloors: 'Maksimum {max} lantai',
  addFloor: 'Tambah lantai',
  all: 'Semua',
  showAllPill: 'Tampilkan semua lantai sekaligus (lantai bawah tampil tembus pandang)',
  showAllPill2D: 'Tampilkan semua lantai sekaligus (lantai bawah tampil tembus pandang) — kembali ke tampilan 3D',
  allFloors: 'Semua lantai',
  showAllSwitcher:
    'Tampilkan semua lantai sekaligus (lantai lain tampil tembus pandang, atau padat jika semua dinding naik)',
  showAllSwitcher2D:
    'Tampilkan semua lantai sekaligus (lantai lain tampil tembus pandang, atau padat jika semua dinding naik) — kembali ke tampilan 3D',
  duplicateFloor: 'Duplikat lantai aktif',
  clone: 'Duplikat',
  addEmptyFloor: 'Tambah lantai kosong baru',
  floorName: 'Nama lantai',
  renameFloor: 'Ganti nama {name}',
  rename: 'Ganti nama',
  removeFloorQuestion: (p) => `Hapus “${p.name}” beserta ${items(p)} di dalamnya?`,
  undoBringsFloorBack: 'Urungkan mengembalikan lantai ini.{note}',
  removeFloor: 'Hapus lantai',
  removeNamed: 'Hapus {name}',
  moveNamedUp: 'Pindahkan {name} ke atas',
  moveUp: 'Pindah ke atas',
  moveNamedDown: 'Pindahkan {name} ke bawah',
  moveDown: 'Pindah ke bawah',
  floorsFooterTouch:
    'Ketuk ✎ untuk mengganti nama lantai. Setiap lantai menumpuk tinggi lantainya di atas lantai di bawahnya — {height} sampai ke lisplang.',
  floorsFooter:
    'Klik dua kali nama untuk menggantinya. Setiap lantai menumpuk tinggi lantainya di atas lantai di bawahnya — {height} sampai ke lisplang.',
  items: 'Barang',
  room: 'Ruang',
  cost: 'Biaya',
  shareLink: 'Bagikan tautan ke rumah ini',
  shareLinkHint: 'Bagikan tautan ke rumah ini: tautan dibuka sebagai tur',
  changedElsewhere: 'Diubah di tab lain',
  loadOtherHint: 'Muat versi dari tab lain (Ctrl+Z mengurungkannya)',
  load: 'Muat',
  keepThisHint: 'Pertahankan versi tab ini',
  dismiss: 'Tutup',
  quotaLabel: 'Penyimpanan penuh — perubahan tidak disimpan',
  quotaDetail:
    'Penyimpanan browser penuh. Hapus gambar denah, hapus tata letak tersimpan, atau hapus salinan yang dipulihkan di Kelola → Tata Letak Tersimpan → Riwayat — atau simpan pekerjaan Anda dengan Kelola → Ekspor / bagikan → JSON.',
  blockedLabel: 'Penyimpanan diblokir di browser ini — ekspor JSON untuk menyimpan pekerjaan Anda',
  blockedDetail:
    'Browser ini memblokir penyimpanan situs (mode privat, cookie diblokir, atau pengaturan privasi), jadi tidak ada yang dapat disimpan di sini. Kelola → Ekspor / bagikan → JSON mengunduh rumah Anda.',
  unknownLabel: 'Gagal menyimpan — ekspor JSON untuk menyimpan pekerjaan Anda',
  unknownDetail: 'Browser menolak menyimpan rumah. Kelola → Ekspor / bagikan → JSON menyimpan pekerjaan Anda.',
  newerLabel: 'Tidak disimpan — versi yang lebih baru menyimpan rumah ini',
  newerDetail:
    'Versi editor yang lebih baru terakhir menyimpan rumah ini. Menyimpan di sini dapat menghilangkan detail yang hanya dikenal versi itu, jadi versi ini menunggu Anda: Tetap simpan di sini terus menyimpan di versi ini, dan Kelola → Ekspor / bagikan → JSON menyimpan apa yang tampil di layar dalam kedua kasus.',
  autoSaveOn: 'Simpan otomatis aktif',
  saving: 'Menyimpan…',
  savedAgo: 'Disimpan {age}',
  hide: 'Sembunyikan',
  whatToDo: 'Yang harus dilakukan',
  saveHereAnyway: 'Tetap simpan di sini',
  floorGround: 'Lantai Dasar',
  floorUpper: (p) => `Lantai ${Number(p.number)}`,
  houseDefault: 'Rumah Saya',
  houseUntitled: 'Tanpa Nama',
};
