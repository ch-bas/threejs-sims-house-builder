import type { Translation } from '../core';
import type { careerQuick as en } from '../en/career-quick';

export const careerQuick: Translation<typeof en> = {
  replaceTitle: 'Lancer la mission rapide à la place de cette maison ?',
  hintsLabel: 'Mission rapide',
  houseName: 'Mission rapide',
  step: 'Étape {n} sur {total}',
  hintFurnish: 'Les deux souhaits de votre client sont sur sa fiche. Ajoutez depuis le catalogue ce qu’il demande.',
  hintHandOver: 'Quand les deux souhaits sont cochés, appuyez sur « Remettre » sur la fiche.',
  hideHints: 'Masquer les conseils',
};
