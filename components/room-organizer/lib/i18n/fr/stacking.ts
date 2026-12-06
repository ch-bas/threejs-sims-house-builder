import type { Translation } from '../core';
import type { stacking as en } from '../en/stacking';

export const stacking: Translation<typeof en> = {
  restsOn: 'Posé sur : {surface}',
  restsOnShelf: 'Posé sur : {surface}, étagère {number}',
  putOnFloor: 'Poser au sol',
  floorHint: 'Maintenez Alt pendant le glissement, ou appuyez longuement avant de glisser, pour le garder au sol.',
  surfaceHint: 'Faites-le glisser sur une table, un plan de travail, une étagère ou un rebord de fenêtre pour l’y poser.',
};
