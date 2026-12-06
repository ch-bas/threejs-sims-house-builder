/** My furniture (#1110). */
import { type MessageParams, type Translation, plural } from '../core';
import type { furniture as en } from '../en/furniture';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const furniture: Translation<typeof en> = {
  title: "मेरा फ़र्नीचर",
  intro: "जो फ़र्नीचर आपके पास पहले से है, उसे उसके असली नाप में जोड़ें। सहेजा गया फ़र्नीचर किसी भी सामान की तरह रखा जाता है।",
  empty: "अभी कोई फ़र्नीचर नहीं है।",
  newPiece: "नया फ़र्नीचर",
  closeForm: "फ़ॉर्म बंद करें",
  name: "नाम",
  shape: "आकार",
  shapeBox: "डिब्बा",
  shapeLShape: "L आकार",
  shapeCylinder: "बेलन",
  width: "चौड़ाई",
  depth: "गहराई",
  height: "ऊँचाई",
  colour: "रंग",
  category: "श्रेणी",
  price: "कीमत",
  sizeHint: "मीटर या फ़ुट और इंच लिखें, जैसे 2.1 m या 6' 11\"।",
  save: "मेरे फ़र्नीचर में सहेजें",
  placeHint: "{name} — उठाने के लिए क्लिक करें और रखने के लिए फिर क्लिक करें, या कीबोर्ड से रखने और जगह बदलने के लिए Enter दबाएँ",
  deleteNamed: "{name} हटाएँ",
  deleteTitle: "“{name}” हटाएँ?",
  deleteBody: "यह मेरे फ़र्नीचर से हट जाएगा। पहले से रखा गया फ़र्नीचर घर में ही रहेगा।",
  delete: "हटाएँ",
  saved: "“{name}” मेरे फ़र्नीचर में सहेजा गया।",
  noName: "फ़र्नीचर को कोई नाम दें।",
  badWidth: "{min} और {max} के बीच चौड़ाई लिखें।",
  badDepth: "{min} और {max} के बीच गहराई लिखें।",
  badHeight: "{min} और {max} के बीच ऊँचाई लिखें।",
  badPrice: "{min} और {max} के बीच कीमत लिखें।",
  full: "मेरा फ़र्नीचर भर गया है: पहले कोई फ़र्नीचर हटाएँ।",
  notSaved: "इस ब्राउज़र के स्टोरेज में इस फ़र्नीचर के लिए जगह नहीं बची है।",
  pieceLine: "{shape} · {size} × {height} · {price}",
  countPieces: (p) => plural(n(p), { one: "मेरे फ़र्नीचर का {count} सामान", other: "मेरे फ़र्नीचर के {count} सामान" }),
  skippedPieces: (p) => plural(n(p), { one: "मेरे फ़र्नीचर का {count} सामान: सूची भरी है", other: "मेरे फ़र्नीचर के {count} सामान: सूची भरी है" }),
  failedPieces: "मेरा फ़र्नीचर",
  notInGame: 'गेम मोड में आपका अपना फ़र्नीचर नहीं रखा जा सकता।',
};
