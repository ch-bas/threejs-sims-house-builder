import type { Translation } from '../core';
import type { electrical as en } from '../en/electrical';

export const electrical: Translation<typeof en> = {
  viewLabel: 'Planta elétrica',
  viewHint: 'Tomadas, interruptores e pontos de luz na planta, com legenda',
  legendTitle: 'Elétrica',
  legendSocket: 'Tomada',
  legendDoubleSocket: 'Tomada dupla',
  legendSwitch: 'Interruptor de luz',
  legendLight: 'Ponto de luz',
  legendLink: 'Interruptor para luz',
  linksTitle: 'Controla estas luzes',
  linksNone: 'Ainda não há luzes neste andar.',
  linksHint: 'Em Explorar, este interruptor acende e apaga as luzes marcadas.',
  lampNumbered: '{name} {number}',
  switchOffLights: 'Apagar as luzes',
  switchOnLights: 'Acender as luzes',
};
