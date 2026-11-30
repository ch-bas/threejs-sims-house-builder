import type { Translation } from '../core';
import type { careerQuick as en } from '../en/career-quick';

/** The quick first job (#1029): its start and its hint chain. */
export const careerQuick: Translation<typeof en> = {
  replaceTitle: 'Começar o trabalho rápido no lugar desta casa?',
  hintsLabel: 'Trabalho rápido',
  houseName: 'Trabalho rápido',
  /** n, total: the hint's place in the chain. */
  step: 'Passo {n} de {total}',
  hintFurnish: 'Os dois desejos do seu cliente estão no cartão. Adicione do catálogo o que ele pede.',
  hintHandOver: 'Quando os dois desejos estiverem marcados, toque em Entregar a casa no cartão.',
  hideHints: 'Ocultar dicas',
};
