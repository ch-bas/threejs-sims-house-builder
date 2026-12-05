import type { MessageParams, Translation } from '../core';
import type { editor as en } from '../en/editor';

/** “सोफ़ा” or “3 सामान”: the target of an undo label ("सामान" has one form for every count). */
const what = (p: MessageParams): string => (p.item !== undefined ? `“${p.item}”` : `${p.count} सामान`);
/** The storey, when the house has several. */
const on = (p: MessageParams): string => (p.floor !== undefined ? ` (${p.floor})` : '');
const SIDES: Readonly<Record<string, string>> = { north: 'उत्तरी', east: 'पूर्वी', south: 'दक्षिणी', west: 'पश्चिमी' };
/** "पूर्वी दीवार", "कटे कोने की पूर्वी दीवार" (a wall of the cut corner). */
const wall = (p: MessageParams): string =>
  `${p.inner ? 'कटे कोने की ' : ''}${SIDES[String(p.side)] ?? String(p.side)} दीवार`;

export const editor: Translation<typeof en> = {
  // lib/editor-notices.ts
  lockedNoteTouch: 'अपनी जगह लॉक है। खिसकाने या घुमाने के लिए अनलॉक पर टैप करें।',
  lockedNotePointer: 'अपनी जगह लॉक है। खिसकाने या घुमाने के लिए U या अनलॉक दबाएँ।',
  lockedOneTouch: '{item} लॉक है। खिसकाने या घुमाने के लिए अनलॉक पर टैप करें।',
  lockedOnePointer: '{item} लॉक है। खिसकाने या घुमाने के लिए U या अनलॉक दबाएँ।',
  lockedManyTouch: 'ये {count} सामान लॉक हैं। इन्हें खिसकाने या घुमाने के लिए अनलॉक पर टैप करें।',
  lockedManyPointer: 'ये {count} सामान लॉक हैं। इन्हें खिसकाने या घुमाने के लिए U या अनलॉक दबाएँ।',
  removedOne: '{item} हटाया गया',
  removedMany: '{count} सामान हटाए गए',
  removedOneFrom: '{floor} से {item} हटाया गया',
  removedManyFrom: '{floor} से {count} सामान हटाए गए',
  removedUnnamed: 'सामान',
  wallGoneWithOne: 'दीवार और उस पर लगा {item} हटाए गए',
  wallGoneWithMany: 'दीवार और उस पर लगे {count} सामान हटाए गए',
  wallsGoneWithOne: 'दीवारें और उन पर लगा {item} हटाए गए',
  wallsGoneWithMany: 'दीवारें और उन पर लगे {count} सामान हटाए गए',
  undoStale: 'तब से घर बदल चुका है। पीछे जाने के लिए टूलबार में पूर्ववत करें (Ctrl+Z) का उपयोग करें।',
  undoButton: 'पूर्ववत करें',

  // lib/history-label.ts: the phrase after "पूर्ववत करें: "
  stepMove: (p) => `${what(p)} को खिसकाना${on(p)}`,
  stepTurn: (p) => `${what(p)} को घुमाना${on(p)}`,
  stepResize: (p) => `${what(p)} का आकार बदलना${on(p)}`,
  stepRecolour: (p) => `${what(p)} का रंग बदलना${on(p)}`,
  stepLock: (p) => `${what(p)} को लॉक करना${on(p)}`,
  stepUnlock: (p) => `${what(p)} को अनलॉक करना${on(p)}`,
  stepGroup: (p) => `${what(p)} का समूह बनाना${on(p)}`,
  stepUngroup: (p) => `${what(p)} का समूह तोड़ना${on(p)}`,
  stepEdit: (p) => `${what(p)} में बदलाव${on(p)}`,
  stepAdd: (p) => `${what(p)} जोड़ना${on(p)}`,
  stepRemove: (p) => `${what(p)} हटाना${on(p)}`,
  stepWalls: (p) => `दीवारें बदलना${on(p)}`,
  stepWallShown: (p) => `दीवार दिखाना या छिपाना${on(p)}`,
  stepZones: (p) => `ज़ोन बदलना${on(p)}`,
  stepDimension: (p) => `नाप पिन करना या हटाना${on(p)}`,
  stepStoreyHeight: (p) => `मंज़िल की ऊँचाई बदलना${on(p)}`,
  stepFinish: (p) => `फ़िनिश बदलना${on(p)}`,
  stepFloorEdit: (p) => `मंज़िल में बदलाव${on(p)}`,
  stepReorderFloors: 'मंज़िलों का क्रम बदलना',
  stepAddFloor: 'मंज़िल “{name}” जोड़ना',
  stepRemoveFloor: 'मंज़िल “{name}” हटाना',
  stepChangeFloors: 'मंज़िलें बदलना',
  stepRenameFloor: 'मंज़िल “{name}” का नाम बदलना',
  stepLoad: '“{name}” लोड करना',
  stepHouseShape: 'घर की आकृति बदलना',
  stepSeveralFloors: 'कई मंज़िलें बदलना',
  stepRenameHouse: 'घर का नाम बदलना',
  stepResizeHouse: 'घर का आकार बदलना',
  stepRoof: 'छत बदलना',
  stepGrounds: 'बगीचे की सतहें बदलना',
  stepHouse: 'घर बदलना',

  // lib/announce.ts
  placeInPorch: 'पोर्च में',
  placeInWall: (p) => `${wall(p)} में`,
  placeThroughWall: (p) => `${wall(p)} के आर-पार`,
  placeFromWall: (p) => `${wall(p)} से ${p.distance} दूर`,
  placeGarden: 'बगीचे में',
  placeOutside: 'बाहर',
  placeGardenFromWall: (p) => `बगीचे में, ${wall(p)} से ${p.distance} दूर`,
  placeOutsideFromWall: (p) => `बाहर, ${wall(p)} से ${p.distance} दूर`,
  placeTurned: '{degrees}° घुमाया गया',
  groupTurned: (p) =>
    `${p.count} सामान ${p.degrees}° घुमाया गया${Number(p.locked) > 0 ? `; लॉक किया गया ${p.locked} सामान अपनी जगह रहा` : ''}।`,
  lockedOne: '{item} लॉक किया गया।',
  unlockedOne: '{item} अनलॉक किया गया।',
  lockedMany: '{count} सामान लॉक किए गए।',
  unlockedMany: '{count} सामान अनलॉक किए गए।',
  undone: 'पूर्ववत किया गया।',
  redone: 'फिर से किया गया।',
  undoneStep: 'पूर्ववत किया गया: {label}।',
  redoneStep: 'फिर से किया गया: {label}।',
  // lib/item-cycle.ts
  selectedOf: '{item} चुना गया, {count} में से {index}।',
  selectedOfLocked: '{item} चुना गया, {count} में से {index}। लॉक है।',

  // three/roof.ts and lib/dormers.ts
  roofNone: 'छत नहीं',
  roofFlat: 'सपाट',
  roofGable: 'दो ढलान वाली',
  roofHipped: 'चार ढलान वाली',
  dormerRibbon: 'पट्टीनुमा खिड़की',
  dormerCasements: 'दो पल्लों वाली खिड़कियाँ',
  dormerFrench: 'फ़्रेंच दरवाज़े + बगल की खिड़कियाँ',
  dormerJuliet: 'फ़्रेंच दरवाज़े + छोटी बालकनी',
  // lib/modes.ts
  toolStructure: 'दरवाज़े-खिड़कियाँ',
  toolWalls: 'दीवारें',
  toolSeating: 'बैठने की जगह',
  toolTables: 'मेज़ें',
  toolBedroom: 'शयनकक्ष',
  toolStorage: 'भंडारण',
  toolKitchen: 'रसोई',
  toolBathroom: 'बाथरूम',
  toolDecor: 'सजावट',
  toolElectronics: 'इलेक्ट्रॉनिक्स',
  toolSecurity: 'सुरक्षा',
  toolOutdoor: 'बाहर',
  toolPeople: 'लोग',
  toolsFurniture: 'फ़र्नीचर',
  toolsBuild: 'निर्माण उपकरण',

  // lib/cctv-models.ts
  cctvDome: 'वाइड-एंगल डोम',
  cctvBullet: 'लंबी दूरी का बुलेट कैमरा',
  cctvPtz: 'पैन-टिल्ट-ज़ूम डोम',
  cctvIndoor: 'छोटा इनडोर कैमरा',
  cctvBattery: 'वायरलेस स्पॉटलाइट कैमरा',
  cctvExample: 'जैसे {brand} {model}',

  // lib/message-lists.ts and lib/announce.ts: joints and ends
  listSeparator: ', ',
  listSemicolon: '; ',
  clauseSeparator: ', ',
  sentenceSeparator: ' ',
  sentenceEnd: '{text}।',
  placeWithCollision: '{where} {collision}',
};
