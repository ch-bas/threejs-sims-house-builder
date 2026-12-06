import type { Translation } from '../core';
import type { catalogueThree as en } from '../en/catalogue-three';

export const catalogueThree: Translation<typeof en> = {
  favourites: 'Favoris',
  recent: 'Récents',
  addFavourite: 'Ajouter « {item} » aux favoris',
  removeFavourite: 'Retirer « {item} » des favoris',
  favouritesEmpty: 'Ajoutez une étoile à un objet du catalogue pour le garder ici.',
  recentEmpty: 'Les derniers objets que vous placez s’affichent ici.',
  showFavourites: 'Afficher vos objets favoris',
  showRecent: 'Afficher les derniers objets placés',
  pickColour: 'Prélever une couleur dans la maison',
  stopPicking: 'Arrêter de prélever une couleur',
  pickingColour: 'Cliquez sur un mur, un sol ou un objet pour prendre sa couleur, ou appuyez sur Échap pour arrêter.',
  pickingColourTouch: 'Touchez un mur, un sol ou un objet pour prendre sa couleur, ou touchez à nouveau la pipette pour arrêter.',
  colourTaken: 'Couleur prélevée : {colour}',
  nothingToSample: 'Il n’y a pas de couleur à prélever ici.',
};
