import type { Translation } from '../core';
import type { careerOffers as en } from '../en/career-offers';

/** The commission offers and the commission card (#1022). */
export const careerOffers: Translation<typeof en> = {
  offersTitle: 'Clientes procurando um arquiteto',
  offersIntro:
    'Escolha um cliente. Os fundos dele pagam a obra, com o orçamento rígido ativado; seus honorários crescem conforme a satisfação dos moradores no dia da mudança.',
  level: 'Nível {level}',
  funds: 'Fundos {amount}',
  fee: 'Honorários de até {amount}',
  wishes: 'Desejos',
  residents: 'Moradores',
  take: 'Aceitar esta encomenda',
  takeFor: 'Aceitar a encomenda de {names}',
  close: 'Fechar',
  otherClients: 'Outros clientes',
  replaceTitle: 'Começar a encomenda de {names}?',
  fundsNote: ' Os fundos do cliente, {funds}, passam a ser o orçamento da casa, com o orçamento rígido ativado.',
  started: 'Encomenda iniciada: {names}. Desfazer traz de volta a casa que você tinha.',
  entry: 'Encomendas de clientes…',
  entryHelp: 'Moradores com fundos e desejos pedem que você construa a casa deles.',
  // The card.
  cardLabel: 'Encomenda de {names}',
  fold: 'Recolher a encomenda',
  show: 'Mostrar a encomenda',
  wishesMet: '{met} de {total} desejos atendidos',
  wishMet: ' (atendido)',
  wishNotYet: ' (ainda não)',
  fundsLeft: '{amount} restantes de {funds}',
  handOver: 'Entregar a casa',
  handOverLater: 'A entrega vem com o dia da mudança',
  outsideTerms: 'Fora das condições do cliente: {terms}.',
  /** One of the terms, after "Fora das condições do cliente:". */
  termsFewerStoreys: 'a encomenda pede {count} andares e a casa tem menos',
};
