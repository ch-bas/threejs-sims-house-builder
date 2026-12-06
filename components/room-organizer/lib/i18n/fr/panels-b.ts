import type { Translation } from '../core';
import type { panelsB as en } from '../en/panels-b';

export const panelsB: Translation<typeof en> = {
  runRoundLotTaken: '« {item} » se trouve déjà en bordure du terrain. Retirez-le pour tracer une nouvelle rangée autour du terrain.',
  runRoundLotBlocked: '« {item} » se trouve en bordure du terrain, là où passerait la rangée. Déplacez-le ou retirez-le d’abord.',
  runBlocked: 'La rangée empiéterait sur « {item} ». Tracez-la à l’écart.',
  fileInPhotoMode: 'Quittez d’abord le mode photo, puis réessayez avec le fichier.',
};
