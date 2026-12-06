import type { Translation } from '../core';
import type { catalogueThree as en } from '../en/catalogue-three';

export const catalogueThree: Translation<typeof en> = {
  favourites: 'Favoritos',
  recent: 'Recientes',
  addFavourite: 'Añadir «{item}» a favoritos',
  removeFavourite: 'Quitar «{item}» de favoritos',
  favouritesEmpty: 'Marca un objeto del catálogo con la estrella para guardarlo aquí.',
  recentEmpty: 'Aquí aparecen los últimos objetos que colocas.',
  showFavourites: 'Mostrar tus objetos favoritos',
  showRecent: 'Mostrar los últimos objetos colocados',
  pickColour: 'Tomar un color de la casa',
  stopPicking: 'Dejar de tomar un color',
  pickingColour: 'Haz clic en una pared, un suelo o un objeto para tomar su color, o pulsa Esc para parar.',
  pickingColourTouch: 'Toca una pared, un suelo o un objeto para tomar su color, o vuelve a tocar la pipeta para parar.',
  colourTaken: 'Color tomado: {colour}',
  nothingToSample: 'Ahí no hay ningún color que tomar.',
};
