import type { MessageParams, Translation } from '../core';
import type { aHeader as en } from '../en/a-header';

const count = (p: MessageParams): number => Number(p.count);
/** सामान stays the same in the plural. */
const items = (n: number): string => `${n} सामान`;
const UPPER = ['पहली मंज़िल', 'दूसरी मंज़िल', 'तीसरी मंज़िल', 'चौथी मंज़िल'];

export const aHeader: Translation<typeof en> = {
  floor: 'मंज़िल',
  floors: 'मंज़िलें',
  itemCount: (p) => items(count(p)),
  floorHint: (p) => `${p.name} · ${items(count(p))}`,
  addAFloor: 'मंज़िल जोड़ें',
  maxFloors: 'ज़्यादा से ज़्यादा {max} मंज़िलें',
  addFloor: 'मंज़िल जोड़ें',
  all: 'सभी',
  showAllPill: 'सभी मंज़िलें एक साथ दिखाएँ (नीचे की मंज़िलें पारदर्शी दिखती हैं)',
  showAllPill2D: 'सभी मंज़िलें एक साथ दिखाएँ (नीचे की मंज़िलें पारदर्शी दिखती हैं) — 3D दृश्य पर लौटें',
  allFloors: 'सभी मंज़िलें',
  showAllSwitcher: 'सभी मंज़िलें एक साथ दिखाएँ (बाकी मंज़िलें पारदर्शी दिखती हैं, या सभी दीवारें खड़ी होने पर ठोस)',
  showAllSwitcher2D:
    'सभी मंज़िलें एक साथ दिखाएँ (बाकी मंज़िलें पारदर्शी दिखती हैं, या सभी दीवारें खड़ी होने पर ठोस) — 3D दृश्य पर लौटें',
  duplicateFloor: 'चुनी हुई मंज़िल की कॉपी बनाएँ',
  clone: 'कॉपी',
  addEmptyFloor: 'नई खाली मंज़िल जोड़ें',
  floorName: 'मंज़िल का नाम',
  renameFloor: '{name} का नाम बदलें',
  rename: 'नाम बदलें',
  removeFloorQuestion: (p) => {
    const n = count(p);
    if (n === 0) return `“${p.name}” हटाएँ?`;
    return `“${p.name}” और उस पर रखा ${items(n)} हटाएँ?`;
  },
  undoBringsFloorBack: 'पूर्ववत करने पर मंज़िल वापस आ जाएगी।{note}',
  removeFloor: 'मंज़िल हटाएँ',
  removeNamed: '{name} हटाएँ',
  moveNamedUp: '{name} को ऊपर ले जाएँ',
  moveUp: 'ऊपर ले जाएँ',
  moveNamedDown: '{name} को नीचे ले जाएँ',
  moveDown: 'नीचे ले जाएँ',
  floorsFooterTouch:
    'मंज़िल का नाम बदलने के लिए ✎ पर टैप करें। हर मंज़िल अपनी ऊँचाई के साथ नीचे वाली मंज़िल के ऊपर बनती है — छज्जे तक {height}।',
  floorsFooter:
    'नाम बदलने के लिए उस पर डबल-क्लिक करें। हर मंज़िल अपनी ऊँचाई के साथ नीचे वाली मंज़िल के ऊपर बनती है — छज्जे तक {height}।',
  items: 'सामान',
  room: 'कमरा',
  cost: 'लागत',
  shareLink: 'इस घर का लिंक शेयर करें',
  shareLinkHint: 'इस घर का लिंक शेयर करें: यह एक टूर की तरह खुलता है',
  changedElsewhere: 'दूसरे टैब में बदला गया',
  loadOtherHint: 'दूसरे टैब वाला संस्करण लोड करें (Ctrl+Z इसे पूर्ववत करता है)',
  load: 'लोड करें',
  keepThisHint: 'इस टैब वाला संस्करण रखें',
  dismiss: 'अनदेखा करें',
  quotaLabel: 'स्टोरेज भर गया — बदलाव सहेजे नहीं गए',
  quotaDetail:
    'ब्राउज़र का स्टोरेज भर गया है। फ़्लोर-प्लान की तस्वीर हटाएँ, सहेजे गए लेआउट हटाएँ, या प्रबंधन → सहेजे गए लेआउट → इतिहास में वापस पाई गई कॉपियाँ हटाएँ — या प्रबंधन → एक्सपोर्ट / शेयर → JSON से अपना काम सुरक्षित रखें।',
  blockedLabel: 'इस ब्राउज़र में सहेजना बंद है — अपना काम रखने के लिए JSON एक्सपोर्ट करें',
  blockedDetail:
    'यह ब्राउज़र साइट स्टोरेज रोकता है (प्राइवेट मोड, ब्लॉक की गई कुकीज़ या कोई प्राइवेसी सेटिंग), इसलिए यहाँ कुछ भी सहेजा नहीं जा सकता। प्रबंधन → एक्सपोर्ट / शेयर → JSON आपका घर डाउनलोड करता है।',
  unknownLabel: 'सहेजा नहीं जा सका — अपना काम रखने के लिए JSON एक्सपोर्ट करें',
  unknownDetail: 'ब्राउज़र ने घर सहेजने से मना कर दिया। प्रबंधन → एक्सपोर्ट / शेयर → JSON से आपका काम सुरक्षित रहता है।',
  newerLabel: 'सहेजा नहीं गया — इस घर को एक नए संस्करण ने सहेजा था',
  newerDetail:
    'इस घर को आख़िरी बार एडिटर के एक नए संस्करण ने सहेजा था। यहाँ सहेजने पर वे जानकारियाँ छूट सकती हैं जिन्हें सिर्फ़ वही संस्करण जानता है, इसलिए यह संस्करण आपका इंतज़ार करता है: “फिर भी यहाँ सहेजें” इसी संस्करण में सहेजना जारी रखता है, और प्रबंधन → एक्सपोर्ट / शेयर → JSON हर हाल में स्क्रीन पर दिख रहा घर सुरक्षित रखता है।',
  autoSaveOn: 'ऑटो-सेव चालू',
  saving: 'सहेजा जा रहा है…',
  savedAgo: '{age} सहेजा गया',
  hide: 'छिपाएँ',
  whatToDo: 'क्या करें',
  saveHereAnyway: 'फिर भी यहाँ सहेजें',
  floorGround: 'भूतल',
  floorUpper: (p: MessageParams): string => UPPER[Number(p.level) - 1] ?? `${Number(p.level)}वीं मंज़िल`,
  houseDefault: 'मेरा घर',
  houseUntitled: 'बिना नाम',
};
