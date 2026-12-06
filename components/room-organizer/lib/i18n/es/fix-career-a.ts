import { fill, plural, type MessageParams, type Translation } from '../core';
import type { fixCareerA as en } from '../en/fix-career-a';

export const fixCareerA: Translation<typeof en> = {
  levelLost: 'De vuelta al nivel de arquitecto {level}. Vuelve al nivel {next} para desbloquear: {list}.',
  otherClientsPrice: 'Otros clientes ({amount})',
  otherClientsHelp: 'Un nuevo grupo de clientes es gratis; después, cada uno cuesta {amount} de tus ganancias de la carrera.',
  rerollTooPoor: 'Otros clientes cuestan {amount} y tus ganancias de la carrera son {money}.',
  ateStandingPerDay: (p: MessageParams) => fill(plural(Number(p.count), { one: '{count} comida al día de pie', other: '{count} comidas al día de pie' }, 'es'), p),
  stairsForAvoiderPerDay: (p: MessageParams) =>
    fill(
      plural(
        Number(p.count),
        { one: '{resident} tuvo que usar la escalera una vez al día, aunque prefiere evitarla', other: '{resident} tuvo que usar la escalera {count} veces al día, aunque prefiere evitarla' },
        'es'
      ),
      p
    ),
};
