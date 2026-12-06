import type { Translation } from '../core';
import type { stacking as en } from '../en/stacking';

export const stacking: Translation<typeof en> = {
  restsOn: 'Steht auf: {surface}',
  restsOnShelf: 'Steht auf: {surface}, Fach {number}',
  putOnFloor: 'Auf den Boden stellen',
  floorHint: 'Halte beim Ziehen Alt gedrückt oder drücke vor dem Ziehen lange darauf, damit es auf dem Boden bleibt.',
  surfaceHint: 'Zieh es auf einen Tisch, eine Arbeitsplatte, ein Regal oder eine Fensterbank, um es dort abzustellen.',
};
