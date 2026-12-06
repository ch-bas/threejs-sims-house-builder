import type { Translation } from '../core';
import type { electrical as en } from '../en/electrical';

export const electrical: Translation<typeof en> = {
  viewLabel: 'Plano eléctrico',
  viewHint: 'Enchufes, interruptores y puntos de luz en el plano, con leyenda',
  legendTitle: 'Electricidad',
  legendSocket: 'Toma de corriente',
  legendDoubleSocket: 'Toma doble',
  legendSwitch: 'Interruptor de luz',
  legendLight: 'Punto de luz',
  legendLink: 'Interruptor a luz',
  linksTitle: 'Controla estas luces',
  linksNone: 'Aún no hay luces en esta planta.',
  linksHint: 'En Explorar, este interruptor enciende y apaga las luces marcadas.',
  lampNumbered: '{name} {number}',
  switchOffLights: 'Apagar las luces',
  switchOnLights: 'Encender las luces',
};
