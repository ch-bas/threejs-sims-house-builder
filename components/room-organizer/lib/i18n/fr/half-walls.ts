import type { Translation } from '../core';
import type { halfWalls as en } from '../en/half-walls';

export const halfWalls: Translation<typeof en> = {
  title: 'Hauteur du mur',
  full: 'Pleine',
  half: 'Mi-hauteur',
  top: 'Haut',
  itemTooTall: 'L’objet « {item} » de ce mur ne tiendrait pas sous cette hauteur. Déplacez-le d’abord.',
  openingTooTall: 'L’objet « {item} » dépasserait du muret où il est posé.',
  decorAbove: 'Il dépasserait du muret auquel il est accroché.',
};
