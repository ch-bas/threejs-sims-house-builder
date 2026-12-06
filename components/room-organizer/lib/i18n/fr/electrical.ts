import type { Translation } from '../core';
import type { electrical as en } from '../en/electrical';

export const electrical: Translation<typeof en> = {
  viewLabel: 'Plan électrique',
  viewHint: 'Prises, interrupteurs et points lumineux sur le plan, avec une légende',
  legendTitle: 'Électricité',
  legendSocket: 'Prise de courant',
  legendDoubleSocket: 'Prise double',
  legendSwitch: 'Interrupteur',
  legendLight: 'Point lumineux',
  legendLink: 'Interrupteur vers luminaire',
  linksTitle: 'Commande ces luminaires',
  linksNone: 'Aucun luminaire à cet étage pour l’instant.',
  linksHint: 'En mode Explorer, cet interrupteur allume et éteint les luminaires cochés.',
  lampNumbered: '{name} {number}',
  switchOffLights: 'Éteindre les lumières',
  switchOnLights: 'Allumer les lumières',
};
