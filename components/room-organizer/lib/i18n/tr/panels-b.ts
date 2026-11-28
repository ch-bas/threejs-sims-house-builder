import type { Translation } from '../core';
import type { panelsB as en } from '../en/panels-b';

export const panelsB: Translation<typeof en> = {
  runRoundLotTaken: '“{item}” zaten arsanın kenarında duruyor. Arsanın çevresine yeni bir dizi çekmek için önce onu kaldırın.',
  runRoundLotBlocked: '“{item}”, arsanın çevresindeki dizinin geçeceği kenarda duruyor. Önce onu taşıyın ya da kaldırın.',
  runBlocked: 'Dizi “{item}” ile çakışır. Onun dışından çizin.',
  fileInPhotoMode: 'Önce fotoğraf modundan çıkın, sonra dosyayı tekrar deneyin.',
};
