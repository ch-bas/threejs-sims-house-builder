import { plural, type MessageParams, type Translation } from '../core';
import type { delivery as en } from '../en/delivery';

export const delivery: Translation<typeof en> = {
  check: 'Periksa pengiriman',
  checkHint: 'Telusuri jalan masuk dari pintu depan, dan temukan pintu, lorong, atau tangga yang mungkin tidak bisa dilewati',
  fits: 'Kemungkinan muat: jalan masuk dari pintu depan tampak lapang.',
  fitsTight: ({ count }: MessageParams) =>
    plural(Number(count), { other: 'Kemungkinan muat, tetapi ada {count} titik sempit di jalan: ukur sebelum hari pengiriman.' }, 'id'),
  doorWidth: 'Periksa pintu ini: lebar bersihnya sekitar {have}, sedangkan "{item}" perlu minimal {need}.',
  doorHeight: 'Periksa pintu ini: tingginya sekitar {have}, sedangkan "{item}" perlu minimal {need}.',
  doorTurn: 'Periksa pintu ini: ruang di depannya hanya sekitar {have} untuk memutar "{item}".',
  passage: 'Periksa lorong ini: lebarnya sekitar {have}, sedangkan "{item}" perlu minimal {need}.',
  stairWidth: 'Periksa tangga: lebar di dalam pegangan sekitar {have}, sedangkan "{item}" perlu minimal {need}.',
  stairHeadroom: 'Periksa ruang kepala di atas tangga: sekitar {have}, sedangkan "{item}" perlu minimal {need}.',
  stairTurn: 'Periksa belokan tangga: kemungkinan terlalu sempit untuk "{item}".',
  noStairs: 'Tidak ada tangga ke {floor}, jadi "{item}" tidak bisa dibawa ke sana.',
  noWay: 'Tidak ada jalan dari pintu depan ke "{item}": sebuah dinding menutupnya.',
  noDoor: 'Rumah ini tidak punya pintu luar untuk memasukkan "{item}".',
  markedOn: 'Titik sempit ditandai merah pada denah {floor}.',
  caveat: 'Hanya panduan: ukur barang dan setiap pintu di jalan sebelum membeli.',
  showOn: 'Tampilkan di {floor}',
  loadFailed: 'Pemeriksaan pengiriman tidak dapat dimuat. Periksa koneksi Anda lalu coba lagi.',
};
