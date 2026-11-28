import type { Translation } from '../core';
import type { panelsB as en } from '../en/panels-b';

export const panelsB: Translation<typeof en> = {
  runRoundLotTaken: '„{item}“ zaten arsanın kenarında duruyor. Arsanın çevresine yeni bir sıra çekmek için önce onu kaldır.',
  runRoundLotBlocked: '„{item}“, arsanın çevresindeki sıranın geçeceği kenarda duruyor. Önce onu taşı ya da kaldır.',
  runBlocked: 'Sıra „{item}“ ile çakışırdı. Onun dışından çiz.',
  fileInPhotoMode: 'Önce fotoğraf modundan çık, sonra dosyayı yeniden dene.',
};
