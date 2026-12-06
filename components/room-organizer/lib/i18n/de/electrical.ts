import type { Translation } from '../core';
import type { electrical as en } from '../en/electrical';

export const electrical: Translation<typeof en> = {
  viewLabel: 'Elektroplan',
  viewHint: 'Steckdosen, Schalter und Brennstellen im Grundriss, mit Legende',
  legendTitle: 'Elektro',
  legendSocket: 'Steckdose',
  legendDoubleSocket: 'Doppelsteckdose',
  legendSwitch: 'Lichtschalter',
  legendLight: 'Brennstelle',
  legendLink: 'Schalter zu Leuchte',
  linksTitle: 'Schaltet diese Leuchten',
  linksNone: 'Auf dieser Etage gibt es noch keine Leuchten.',
  linksHint: 'Beim Erkunden schaltet dieser Schalter die angehakten Leuchten ein und aus.',
  lampNumbered: '{name} {number}',
  switchOffLights: 'Licht ausschalten',
  switchOnLights: 'Licht einschalten',
};
