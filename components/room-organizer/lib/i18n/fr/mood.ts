import { plural, type MessageParams, type Translation } from '../core';
import type { mood as en } from '../en/mood';

export const mood: Translation<typeof en> = {
  title: 'Ambiance cosy',
  help: 'L’ambiance de chaque pièce : lampes à lumière chaude, plantes, éléments douillets, lumière du jour et couleurs assorties ajoutent ; l’encombrement et les couleurs qui jurent retirent.',
  badge: '{feel} {hearts}',
  badgeSpoken: '{feel} ({hearts})',
  heartsOf: '{count} cœurs sur {total}',
  feelBare: 'Nue',
  feelHomely: 'Accueillante',
  feelCosy: 'Cosy',
  line: '{badge} : {reasons}',
  reasonUp: '{what} (+{points})',
  reasonDown: '{what} (−{points})',
  warmLamps: (p: MessageParams) => plural(Number(p.count), { one: '{count} lampe à lumière chaude', other: '{count} lampes à lumière chaude' }, 'fr'),
  fire: 'un feu ou des bougies',
  plants: (p: MessageParams) => plural(Number(p.count), { one: '{count} plante', other: '{count} plantes' }, 'fr'),
  soft: 'un endroit douillet où s’asseoir ou dormir',
  rug: 'un tapis',
  curtains: 'des rideaux',
  window: 'la lumière du jour par une fenêtre',
  harmony: 'des couleurs assorties',
  clash: 'des couleurs qui jurent',
  clutter: (p: MessageParams) => plural(Number(p.count), { one: 'encombrée : {count} meuble', other: 'encombrée : {count} meubles' }, 'fr'),
  nothingYet: 'rien n’y contribue encore',
};
