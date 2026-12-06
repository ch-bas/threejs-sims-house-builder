import type { Translation } from '../core';
import type { catalogueThree as en } from '../en/catalogue-three';

export const catalogueThree: Translation<typeof en> = {
  favourites: 'पसंदीदा',
  recent: 'हाल के',
  addFavourite: '“{item}” को पसंदीदा में जोड़ें',
  removeFavourite: '“{item}” को पसंदीदा से हटाएँ',
  favouritesEmpty: 'किसी सामान को यहाँ रखने के लिए कैटलॉग में उस पर तारा लगाएँ।',
  recentEmpty: 'आपके हाल में रखे गए सामान यहाँ दिखते हैं।',
  showFavourites: 'अपने पसंदीदा सामान दिखाएँ',
  showRecent: 'हाल में रखे गए सामान दिखाएँ',
  pickColour: 'घर से कोई रंग चुनें',
  stopPicking: 'रंग चुनना बंद करें',
  pickingColour: 'किसी दीवार, फ़र्श या सामान का रंग लेने के लिए उस पर क्लिक करें, या रोकने के लिए Esc दबाएँ।',
  pickingColourTouch: 'किसी दीवार, फ़र्श या सामान का रंग लेने के लिए उस पर टैप करें, या रोकने के लिए पिपेट पर फिर से टैप करें।',
  colourTaken: 'रंग लिया गया: {colour}',
  nothingToSample: 'वहाँ लेने लायक कोई रंग नहीं है।',
};
