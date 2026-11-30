import type { Translation } from '../core';
import type { careerOffers as en } from '../en/career-offers';
/** The commission offers and the commission card (#1022). */
// Placeholder: the English text until it is translated.
export const careerOffers: Translation<typeof en> = {
  offersTitle: 'Clients looking for an architect',
  offersIntro: 'Pick a client. Their funds pay for the build, with the hard budget on; your fee grows with how happy they are on move-in day.',
  level: 'Level {level}',
  funds: 'Funds {amount}',
  fee: 'Fee up to {amount}',
  wishes: 'Wishes',
  residents: 'Residents',
  take: 'Take this commission',
  takeFor: 'Take the commission for {names}',
  close: 'Close',
  otherClients: 'Other clients',
  replaceTitle: 'Start the commission for {names}?',
  fundsNote: " The client's funds of {funds} become the house's budget, with the hard budget on.",
  started: 'Commission started: {names}. Undo brings back the house you had.',
  entry: "Clients' commissions…",
  entryHelp: 'A household with funds and wishes asks you to build their house.',
  // The card.
  cardLabel: 'Commission for {names}',
  fold: 'Fold the commission',
  show: 'Show the commission',
  wishesMet: '{met} of {total} wishes met',
  wishMet: ' (met)',
  wishNotYet: ' (not yet)',
  fundsLeft: '{amount} left of {funds}',
  handOver: 'Hand over the house',
  handOverLater: 'Handing over comes with the move-in day',
  outsideTerms: "Outside the client's terms: {terms}.",
  /** One of the terms, after "Outside the client's terms:". */
  termsFewerStoreys: 'the brief asks for {count} storeys and the house has fewer',
};
