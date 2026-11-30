import type { Translation } from '../core';
import type { panelsB as en } from '../en/panels-b';

export const panelsB: Translation<typeof en> = {
  runRoundLotTaken: 'Ya hay «{item}» en el borde del terreno. Quítalo para trazar una nueva hilera alrededor del terreno.',
  runRoundLotBlocked: '«{item}» está en el borde del terreno, justo donde iría la hilera alrededor del terreno. Muévelo o quítalo primero.',
  runBlocked: 'La hilera invadiría «{item}». Trázala sin tocarlo.',
  fileInPhotoMode: 'Sal primero del modo foto y luego vuelve a probar con el archivo.',
};
