import type { Translation } from '../core';
import type { wiring as en } from '../en/wiring';

export const wiring: Translation<typeof en> = {
  layPaving: 'Faites glisser hors de la maison pour poser un dallage',
  layGravel: 'Faites glisser hors de la maison pour étaler du gravier',
  layDeck: 'Faites glisser hors de la maison pour poser une terrasse en bois',
  layLawn: 'Faites glisser hors de la maison pour créer une pelouse',
  escToStop: 'Échap pour arrêter',
  itemLocked: 'Verrouillé',
};
