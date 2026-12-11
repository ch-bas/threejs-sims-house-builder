import type { Translation } from '../core';
import type { qr as en } from '../en/qr';

export const qr: Translation<typeof en> = {
  button: 'Kode QR',
  buttonHint: 'Tampilkan kode QR dari tautan rumah ini untuk membukanya di ponsel',
  arButton: 'AR di ponsel Anda',
  arButtonHint: 'Komputer ini tidak dapat menampilkan AR: pindai kode untuk membuka rumah di ponsel Anda, siap untuk AR',
  shareTitle: 'Bagikan dengan kode QR',
  arTitle: 'Lihat di AR pada ponsel Anda',
  shareHint: 'Pindai kode dengan kamera ponsel untuk membuka rumah ini.',
  arHint: 'Pindai kode dengan kamera ponsel Anda. Rumah terbuka di sana dengan “Lihat di AR” siap dimulai.',
  preparing: 'Membuat kode…',
  codeLabel: 'Kode QR dari tautan ke rumah ini',
  linkLabel: 'Tautan ke rumah ini',
  copyLink: 'Salin tautan',
  linkCopied: 'Tautan disalin',
  planLeftOut: 'Gambar denah tidak ada di tautan.',
  tooLong: 'Tautan rumah ini panjangnya {length} karakter, terlalu panjang untuk kode QR (paling banyak {max}). Bagikan tautan atau file rumah sebagai gantinya.',
  tooLargeForLink: 'Rumah ini terlalu besar untuk tautan, jadi juga tidak dapat menjadi kode QR. Bagikan file rumah sebagai gantinya.',
  failed: 'Kode tidak dapat dibuat.',
  notLoaded: 'Pembuat kode QR tidak dapat dimuat. Periksa koneksi Anda dan coba lagi.',
  noArHere: 'Browser ini tidak dapat memulai AR. Buka tautan di iPhone, iPad, atau ponsel Android yang mendukung AR.',
};
