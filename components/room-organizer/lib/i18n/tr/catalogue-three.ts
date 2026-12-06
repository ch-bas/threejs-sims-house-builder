import type { Translation } from '../core';
import type { catalogueThree as en } from '../en/catalogue-three';

export const catalogueThree: Translation<typeof en> = {
  favourites: 'Favoriler',
  recent: 'Son kullanılanlar',
  addFavourite: '“{item}” eşyasını favorilere ekleyin',
  removeFavourite: '“{item}” eşyasını favorilerden çıkarın',
  favouritesEmpty: 'Burada tutmak için katalogdaki bir eşyayı yıldızlayın.',
  recentEmpty: 'Son yerleştirdiğiniz eşyalar burada görünür.',
  showFavourites: 'Favori eşyalarınızı gösterin',
  showRecent: 'Son yerleştirdiğiniz eşyaları gösterin',
  pickColour: 'Evden bir renk alın',
  stopPicking: 'Renk almayı durdurun',
  pickingColour: 'Rengini almak için bir duvara, zemine veya eşyaya tıklayın; durdurmak için Esc tuşuna basın.',
  pickingColourTouch: 'Rengini almak için bir duvara, zemine veya eşyaya dokunun; durdurmak için pipete yeniden dokunun.',
  colourTaken: 'Alınan renk: {colour}',
  nothingToSample: 'Orada alınacak bir renk yok.',
};
