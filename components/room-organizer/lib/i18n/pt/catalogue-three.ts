import type { Translation } from '../core';
import type { catalogueThree as en } from '../en/catalogue-three';

export const catalogueThree: Translation<typeof en> = {
  favourites: 'Favoritos',
  recent: 'Recentes',
  addFavourite: 'Adicionar “{item}” aos favoritos',
  removeFavourite: 'Remover “{item}” dos favoritos',
  favouritesEmpty: 'Marque um item do catálogo com a estrela para mantê-lo aqui.',
  recentEmpty: 'Os últimos itens que você posicionar aparecem aqui.',
  showFavourites: 'Mostrar seus itens favoritos',
  showRecent: 'Mostrar os últimos itens posicionados',
  pickColour: 'Pegar uma cor da casa',
  stopPicking: 'Parar de pegar uma cor',
  pickingColour: 'Clique em uma parede, um piso ou um item para pegar a cor dele, ou pressione Esc para parar.',
  pickingColourTouch: 'Toque em uma parede, um piso ou um item para pegar a cor dele, ou toque na pipeta de novo para parar.',
  colourTaken: 'Cor capturada: {colour}',
  nothingToSample: 'Não há cor para pegar ali.',
};
