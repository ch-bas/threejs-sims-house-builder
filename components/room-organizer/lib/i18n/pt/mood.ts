import { plural, type MessageParams, type Translation } from '../core';
import type { mood as en } from '../en/mood';

export const mood: Translation<typeof en> = {
  title: 'Aconchego',
  help: 'Como cada cômodo se sente: luminárias de luz quente, plantas, coisas macias, luz natural e cores que combinam somam; bagunça e cores que destoam tiram.',
  badge: '{feel} {hearts}',
  badgeSpoken: '{feel} ({hearts})',
  heartsOf: '{count} de {total} corações',
  feelBare: 'Vazio',
  feelHomely: 'Caseiro',
  feelCosy: 'Aconchegante',
  line: '{badge}: {reasons}',
  reasonUp: '{what} (+{points})',
  reasonDown: '{what} (−{points})',
  warmLamps: (p: MessageParams) => plural(Number(p.count), { one: '{count} luminária de luz quente', other: '{count} luminárias de luz quente' }, 'pt'),
  fire: 'uma lareira ou velas',
  plants: (p: MessageParams) => plural(Number(p.count), { one: '{count} planta', other: '{count} plantas' }, 'pt'),
  soft: 'algo macio para sentar ou dormir',
  rug: 'um tapete',
  curtains: 'cortinas',
  window: 'luz natural de uma janela',
  harmony: 'cores que combinam',
  clash: 'cores que destoam',
  clutter: (p: MessageParams) => plural(Number(p.count), { one: 'abarrotado: {count} peça', other: 'abarrotado: {count} peças' }, 'pt'),
  nothingYet: 'nada soma ainda',
};
