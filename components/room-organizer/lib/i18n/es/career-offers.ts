import type { Translation } from '../core';
import type { careerOffers as en } from '../en/career-offers';

export const careerOffers: Translation<typeof en> = {
  offersTitle: 'Clientes que buscan arquitecto',
  offersIntro:
    'Elige un cliente. Sus fondos pagan la obra, con el presupuesto estricto activado; tus honorarios crecen cuanto más contento esté el día de la mudanza.',
  level: 'Nivel {level}',
  funds: 'Fondos {amount}',
  fee: 'Honorarios de hasta {amount}',
  wishes: 'Deseos',
  residents: 'Residentes',
  take: 'Aceptar este encargo',
  takeFor: 'Aceptar el encargo de {names}',
  close: 'Cerrar',
  otherClients: 'Otros clientes',
  replaceTitle: '¿Empezar el encargo de {names}?',
  fundsNote: ' Los fondos del cliente, {funds}, pasan a ser el presupuesto de la casa, con el presupuesto estricto activado.',
  started: 'Encargo empezado: {names}. Deshacer recupera la casa que tenías.',
  entry: 'Encargos de clientes…',
  entryHelp: 'Un hogar con fondos y deseos te pide que construyas su casa.',
  cardLabel: 'Encargo de {names}',
  fold: 'Plegar el encargo',
  show: 'Mostrar el encargo',
  wishesMet: '{met} de {total} deseos cumplidos',
  wishMet: ' (cumplido)',
  wishNotYet: ' (todavía no)',
  fundsLeft: 'Quedan {amount} de {funds}',
  handOver: 'Entregar la casa',
  handOverLater: 'La entrega llega con el día de la mudanza',
  outsideTerms: 'Fuera de las condiciones del cliente: {terms}.',
  termsFewerStoreys: 'el encargo pide {count} plantas y la casa tiene menos',
};
