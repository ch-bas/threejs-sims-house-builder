import { fill, plural, type MessageParams, type Translation } from '../core';
import type { fixCareerA as en } from '../en/fix-career-a';

export const fixCareerA: Translation<typeof en> = {
  levelLost: 'De volta ao nível {level} de arquiteto. Volte ao nível {next} para desbloquear: {list}.',
  otherClientsPrice: 'Outros clientes ({amount})',
  otherClientsHelp: 'Um novo grupo de clientes é grátis; depois, cada um custa {amount} dos seus ganhos na carreira.',
  rerollTooPoor: 'Outros clientes custam {amount}, e os seus ganhos na carreira são {money}.',
  ateStandingPerDay: (p: MessageParams) =>
    fill(plural(Number(p.count), { one: '{count} refeição por dia comida em pé', other: '{count} refeições por dia comidas em pé' }, 'pt'), p),
  stairsForAvoiderPerDay: (p: MessageParams) =>
    fill(
      plural(
        Number(p.count),
        { one: '{resident} evita escadas, mas teve que usar a escada uma vez por dia', other: '{resident} evita escadas, mas teve que usar a escada {count} vezes por dia' },
        'pt'
      ),
      p
    ),
};
