import type { Translation } from '../core';
import type { catalogueThree as en } from '../en/catalogue-three';

export const catalogueThree: Translation<typeof en> = {
  favourites: 'Favoriten',
  recent: 'Zuletzt',
  addFavourite: '„{item}“ zu den Favoriten hinzufügen',
  removeFavourite: '„{item}“ aus den Favoriten entfernen',
  favouritesEmpty: 'Markiere ein Objekt im Katalog mit dem Stern, um es hier zu behalten.',
  recentEmpty: 'Hier erscheinen die Objekte, die du zuletzt platziert hast.',
  showFavourites: 'Deine Lieblingsobjekte zeigen',
  showRecent: 'Die zuletzt platzierten Objekte zeigen',
  pickColour: 'Farbe aus dem Haus aufnehmen',
  stopPicking: 'Farbaufnahme beenden',
  pickingColour: 'Klicke auf eine Wand, einen Boden oder ein Objekt, um seine Farbe zu übernehmen, oder drücke Esc zum Beenden.',
  pickingColourTouch: 'Tippe auf eine Wand, einen Boden oder ein Objekt, um seine Farbe zu übernehmen, oder tippe zum Beenden erneut auf die Pipette.',
  colourTaken: 'Farbe übernommen: {colour}',
  nothingToSample: 'Dort gibt es keine Farbe aufzunehmen.',
};
