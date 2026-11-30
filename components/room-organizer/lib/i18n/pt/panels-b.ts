import type { Translation } from '../core';
import type { panelsB as en } from '../en/panels-b';

export const panelsB: Translation<typeof en> = {
  runRoundLotTaken: 'Já existe “{item}” na borda do terreno. Remova-o para traçar uma nova fileira ao redor do terreno.',
  runRoundLotBlocked: '“{item}” está na borda do terreno, onde passaria a fileira ao redor do terreno. Mova-o ou remova-o primeiro.',
  runBlocked: 'A fileira ficaria sobre “{item}”. Desenhe-a longe dele.',
  fileInPhotoMode: 'Saia do modo foto primeiro e depois tente o arquivo de novo.',
};
