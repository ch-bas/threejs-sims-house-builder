import { plural, type MessageParams, type Translation } from '../core';
import type { mood as en } from '../en/mood';

export const mood: Translation<typeof en> = {
  title: 'Calidez',
  help: 'Cómo se siente cada habitación: lámparas de luz cálida, plantas, cosas mullidas, luz natural y colores que combinan suman; el desorden y los colores que chocan restan.',
  badge: '{feel} {hearts}',
  badgeSpoken: '{feel} ({hearts})',
  heartsOf: '{count} de {total} corazones',
  feelBare: 'Desangelada',
  feelHomely: 'Hogareña',
  feelCosy: 'Acogedora',
  line: '{badge}: {reasons}',
  reasonUp: '{what} (+{points})',
  reasonDown: '{what} (−{points})',
  warmLamps: (p: MessageParams) => plural(Number(p.count), { one: '{count} lámpara de luz cálida', other: '{count} lámparas de luz cálida' }, 'es'),
  fire: 'un fuego o velas',
  plants: (p: MessageParams) => plural(Number(p.count), { one: '{count} planta', other: '{count} plantas' }, 'es'),
  soft: 'algo mullido para sentarse o dormir',
  rug: 'una alfombra',
  curtains: 'cortinas',
  window: 'luz natural por una ventana',
  harmony: 'colores que combinan',
  clash: 'colores que chocan',
  clutter: (p: MessageParams) => plural(Number(p.count), { one: 'abarrotada: {count} pieza', other: 'abarrotada: {count} piezas' }, 'es'),
  nothingYet: 'todavía nada suma',
};
