import type { Translation } from '../core';
import type { halfWalls as en } from '../en/half-walls';

export const halfWalls: Translation<typeof en> = {
  title: 'Wandhöhe',
  full: 'Voll',
  half: 'Halb',
  top: 'Oberkante',
  itemTooTall: '„{item}“ an dieser Wand passt nicht unter diese Höhe. Verschieb es zuerst.',
  openingTooTall: '„{item}“ würde über die halbe Wand ragen, in der es sitzt.',
  decorAbove: 'Es würde über die halbe Wand ragen, an der es hängt.',
};
