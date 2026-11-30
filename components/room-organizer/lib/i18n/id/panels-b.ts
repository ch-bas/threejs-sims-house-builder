import type { Translation } from '../core';
import type { panelsB as en } from '../en/panels-b';

export const panelsB: Translation<typeof en> = {
  runRoundLotTaken: '{item} sudah berdiri di tepi lahan. Hapus dulu untuk membuat deretan baru di sekeliling lahan.',
  runRoundLotBlocked: '{item} berdiri di tepi lahan, tempat deretan di sekeliling lahan akan dibuat. Pindahkan atau hapus dulu.',
  runBlocked: 'Deretan ini akan menabrak {item}. Gambar deretan agar tidak mengenainya.',
  fileInPhotoMode: 'Keluar dari mode foto dulu, lalu coba lagi berkasnya.',
};
