import { plural, type MessageParams, type Translation } from '../core';
import type { aCatalogue as en } from '../en/a-catalogue';

const count = (p: MessageParams): number => Number(p.count);

export const aCatalogue: Translation<typeof en> = {
  securityCameras: 'सुरक्षा कैमरे',
  catalogue: 'कैटलॉग',
  catalogueSelection: 'कैटलॉग से चुनें',
  all: 'सभी',
  previous: 'पिछला',
  next: 'अगला',
  showCatalogue: 'कैटलॉग दिखाएँ',
  hideCatalogue: 'कैटलॉग छिपाएँ',
  overBudget: 'बजट से ज़्यादा',
  stripTileHint:
    '{item} — {price}। उठाने के लिए क्लिक करें और रखने के लिए फिर से क्लिक करें, इसे दृश्य पर खींचें, या कीबोर्ड से रखने और जगह तय करने के लिए Enter दबाएँ।',
  panelTileHint:
    '{item} — उठाने के लिए क्लिक करें और रखने के लिए फिर से क्लिक करें, इसे दृश्य पर खींचें, या कीबोर्ड से रखने और जगह तय करने के लिए Enter दबाएँ',
  modelCount: (p) => plural(count(p), { one: '{count} मॉडल', other: '{count} मॉडल' }),
  cameraTypeHint: '{type} कैमरा — {blurb} ({models})',
  typeCamera: '{type} कैमरा',
  example: ' · जैसे {model}',
  dropsOnWall: 'सबसे पास की दीवार पर लगता है · सटीक मॉडल उसके पैनल में बदलें',
  cctvDome: 'डोम',
  cctvBullet: 'बुलेट',
  cctvPTZ: 'PTZ',
  cctvIndoor: 'इनडोर',
  cctvBattery: 'बैटरी',
  itemCount: '{count} सामान',
  searchFurniture: 'फ़र्नीचर खोजें',
  searchPlaceholder: 'फ़र्नीचर खोजें…',
  noMatch: 'इस फ़िल्टर से कोई सामान मेल नहीं खाता।',
  tryBroader: 'कोई बड़ी श्रेणी चुनें या खोज साफ़ करें।',
  panelHint: 'उठाने के लिए क्लिक करें, फिर रखने के लिए क्लिक करें · दृश्य पर खींचें · कीबोर्ड से रखने के लिए Enter',
  dragToLay: (p) => `${String(p.surface)} बिछाने के लिए घर के बाहर खींचें`,
  dragToLayEsc: (p) => `${String(p.surface)} बिछाने के लिए घर के बाहर खींचें · रोकने के लिए Esc`,
  stopLaying: 'बगीचे की सतहें बिछाना बंद करें',
  done: 'हो गया',
  gardenSurfaces: 'बगीचे की सतहें',
  layGround: 'बगीचे की सतह बिछाएँ',
  dragRectangle: '2D नक्शे पर घर के बाहर एक आयत खींचें।',
  groundsFull: 'एक प्लॉट पर ज़्यादा से ज़्यादा {max} बगीचे की सतहें हो सकती हैं।',
  groundsIntro: 'घर के आसपास प्लॉट पर आँगन, बजरी का रास्ता, डेक या लॉन बिछाएँ।',
  groundsOnLot: 'प्लॉट पर बगीचे की सतहें',
  groundKind: '{label}: प्रकार',
  groundNotShown: ' · नहीं दिख रहा: {reason}',
  removeGround: '{label} हटाएँ',
};
