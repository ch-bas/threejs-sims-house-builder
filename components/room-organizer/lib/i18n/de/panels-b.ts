import type { Translation } from '../core';
import type { panelsB as en } from '../en/panels-b';

export const panelsB: Translation<typeof en> = {
  runRoundLotTaken: '„{item}“ steht schon am Rand des Grundstücks. Entferne es, um eine neue Reihe ums Grundstück zu ziehen.',
  runRoundLotBlocked: '„{item}“ steht am Rand des Grundstücks, wo die Reihe ums Grundstück verlaufen würde. Verschiebe oder entferne es zuerst.',
  runBlocked: 'Die Reihe würde in „{item}“ stehen. Zieh sie daran vorbei.',
  fileInPhotoMode: 'Verlasse zuerst den Fotomodus und versuch es dann noch einmal mit der Datei.',
};
