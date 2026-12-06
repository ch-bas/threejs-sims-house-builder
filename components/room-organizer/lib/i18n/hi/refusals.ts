import type { MessageParams, Translation } from '../core';
import type { refusals as en } from '../en/refusals';

/** How the doors open: [one door, several doors]. */
const OPENS: Readonly<Record<string, readonly [string, string]>> = {
  swing: ['घूमकर खुलता है', 'घूमकर खुलते हैं'],
  slide: ['खिसककर खुलता है', 'खिसककर खुलते हैं'],
  fold: ['मुड़कर खुलता है', 'मुड़कर खुलते हैं'],
  lift: ['ऊपर उठकर खुलता है', 'ऊपर उठकर खुलते हैं'],
  mixed: ['खुलता है', 'खुलते हैं'],
};

function opens(how: MessageParams[string] | undefined, many: boolean): string {
  const forms = OPENS[String(how)] ?? OPENS.mixed!;
  return forms[many ? 1 : 0];
}

export const refusals: Translation<typeof en> = {
  collisionBounds: 'इसका कुछ हिस्सा कमरे से बाहर है।',
  collisionBuilding: 'बाहर का सामान घर के बाहर रखें।',
  collisionPorch: 'यह पोर्च में रखा है, जो घर के बाहर है।',
  collisionStairwell: 'यह सीढ़ियों की खुली जगह के ऊपर रखा है।',
  collisionPartition: 'यह एक भीतरी दीवार के अंदर है।',
  collisionItem: 'यह {item} से टकरा रहा है।',
  collisionAnotherItem: 'यह किसी दूसरे सामान से टकरा रहा है।',

  pocketInOuterWall: 'पॉकेट दरवाज़ा भीतरी दीवार के अंदर खिसकता है: इसे भीतरी दीवार में लगाएँ।',
  railPastEnd: 'बार्न दरवाज़े की रेल दीवार के सिरे से आगे निकल जाएगी।',
  pocketPastEnd: 'पॉकेट दरवाज़े का खाँचा दीवार के सिरे से आगे निकल जाएगा।',
  railAcrossPorch: 'बार्न दरवाज़े की रेल पोर्च के आर-पार जाएगी।',
  pocketAcrossPorch: 'पॉकेट दरवाज़े का खाँचा पोर्च के आर-पार जाएगा।',
  railAcrossItem: 'बार्न दरवाज़े की रेल {item} के आर-पार जाएगी।',
  pocketAcrossItem: 'पॉकेट दरवाज़े का खाँचा {item} के आर-पार जाएगा।',
  railIntoWall: 'बार्न दरवाज़े की रेल किसी दीवार से टकराएगी।',
  pocketIntoWall: 'पॉकेट दरवाज़े का खाँचा किसी दीवार से टकराएगा।',
  itemInRail: 'बार्न दरवाज़े की रेल के रास्ते में {item} है।',
  itemInPocket: 'पॉकेट दरवाज़े के खाँचे के रास्ते में {item} है।',

  fundsPlainAmount: 'धनराशि में सिर्फ़ एक सादी रकम लिखें, जैसे {amount}',
  fundsUpTo: 'धनराशि ज़्यादा से ज़्यादा {amount} हो सकती है',
  fundsStartAt: 'धनराशि कम से कम {amount} होनी चाहिए',
  floorCloneOverBudget: '{floor} की कॉपी बनाने पर {amount} का फ़र्नीचर खरीदा जाएगा। {reason}',
  templateOverBudget: 'बजट से ज़्यादा: {template} की कीमत {price} है, और यह घर वापस बिकने के बाद {left} शेष रहेगा',
  overBudget: 'बजट से ज़्यादा: {left} शेष',

  doorSwingBlocked: (p: MessageParams) =>
    `दरवाज़ा जहाँ ${opens(p.how, false)}, वहाँ ${String(p.names)} ${Number(p.count) === 1 ? 'है' : 'हैं'}।`,
  itemInDoorSwing: (p: MessageParams) =>
    `यह सामान वहाँ ${p.hung ? 'टँगा' : 'रखा'} है जहाँ ${String(p.names)} ${opens(p.how, Number(p.count) > 1)}।`,

  dormersOnL: 'डॉर्मर सिर्फ़ आयताकार घर की छत पर लगते हैं। कोना काटने से पहले डॉर्मर हटाएँ।',
  dormersNeedRectangle: 'डॉर्मर सिर्फ़ आयताकार घर की छत पर लगते हैं: डॉर्मर जोड़ने के लिए कटा हुआ कोना भरें।',
  cutoutThroughEntrance: 'वह कोना अंदर धँसे प्रवेश-द्वार को काट देगा। पहले प्रवेश-द्वार खिसकाएँ।',
  stairsInCorner: 'उस कोने में {item} है। पहले उसे खिसकाएँ।',
  noClearSpot: '{item} के लिए कोई खाली जगह नहीं बची है। जगह बनाएँ या पहले उसे हटाएँ।',
  wouldLandOn: '{item} और {other} एक-दूसरे पर आ जाएँगे। पहले इनमें से एक को खिसकाएँ।',
  lockedWouldMove: '{item} लॉक है और उसे खिसकाना पड़ेगा। पहले उसे अनलॉक करें।',
  cutoutWings: 'कोना काटने के बाद घर की हर भुजा कम से कम {length} की रहनी चाहिए।',
  resizeWings: 'कटे कोने के बगल में घर की हर भुजा कम से कम {length} की रहनी चाहिए।',

  groundNoteTooSmall: 'इसका बहुत कम हिस्सा खाली बचा है',
  groundNoteOnHouse: 'घर इसे ढक रहा है',
  groundNoteOnSteps: 'पोर्च की सीढ़ियाँ इसे ढक रही हैं',
  groundNoteByNeighbour: 'वहाँ पड़ोस का घर है',
  groundNoteOffLot: 'यह प्लॉट से बाहर जाता है, जो घर के चारों ओर {margin} m तक है',
  groundNoteOnPavement: 'यह फ़ुटपाथ पर है',
  groundNoteOnSurface: 'वहाँ बगीचे की कोई दूसरी सतह है',
  groundTooSmall: 'बगीचे की सतह के लिए बहुत छोटा: हर दिशा में कम से कम 30 cm खींचें।',
  groundOnHouse: 'बगीचे की सतहें घर के चारों ओर प्लॉट पर बिछती हैं, घर पर नहीं।',
  groundOnSteps: 'वहाँ पोर्च की सीढ़ियाँ हैं: सतह उनके बगल में बिछाएँ।',
  groundByNeighbour: 'वहाँ पड़ोस का घर है।',
  groundOffLot: 'बगीचे की सतहें प्लॉट पर, घर से {margin} m के अंदर ही रहती हैं।',
  groundOnPavement: 'फ़ुटपाथ सामने की दीवार तक आता है: सामने कोई बगीचा नहीं है जहाँ इसे बिछाया जा सके।',
  groundOnSurface: 'यह बगीचे की किसी दूसरी सतह पर आ रही है।',
  groundTooMany: 'एक प्लॉट पर ज़्यादा से ज़्यादा {max} बगीचे की सतहें हो सकती हैं: पहले एक हटाएँ।',

  stampWallsThere: 'वे दीवारें पहले से वहाँ हैं।',
  stampAcrossPorch: 'कमरा पोर्च के आर-पार नहीं जा सकता: पोर्च घर के बाहर है।',
  stampAcrossCorner: 'कमरा कटे कोने के आर-पार नहीं जा सकता: वह घर के बाहर है।',
  floorWallsFull: 'इस मंज़िल पर जितनी दीवारें हो सकती हैं, उतनी पहले से हैं।',

  noRoomHere: 'वहाँ कोई बंद कमरा नहीं है।',
  roomWithHoles: 'जिस कमरे के अंदर सीढ़ियों की खुली जगह या कोई दूसरा कमरा हो, उसे अभी खिसकाया नहीं जा सकता।',
  roomAgainstPorch: 'पोर्च या सीढ़ियों की खुली जगह से सटा कमरा अपनी जगह पर ही रहता है।',
  stairsStayWithRoom: '{item} को कमरे के साथ नहीं खिसकाया जा सकता: सीढ़ियों को अलग से खिसकाएँ।',
  lockedInRoom: '{item} लॉक है: कमरा खिसकाने के लिए इसे अनलॉक करें।',
  roomWontFit: 'वहाँ कमरा घर के अंदर नहीं समाएगा।',
  roomOnPorch: 'कमरा पोर्च पर या सीढ़ियों की खुली जगह के ऊपर नहीं हो सकता।',
  roomOnZone: 'कमरा {zone} पर आ जाएगा।',
  copyOnItself: 'कॉपी उसी कमरे पर आ जाएगी।',
  wallThroughRoom: 'वहाँ कोई दूसरी दीवार कमरे के बीच से गुज़रेगी।',
  storeyWallsFull: 'इस मंज़िल पर जितनी दीवारें हो सकती हैं, उतनी पहले से हैं।',
  storeyItemsFull: 'इस मंज़िल पर जितना सामान हो सकता है, उतना पहले से है।',
  storeyZonesFull: 'इस मंज़िल पर जितने ज़ोन हो सकते हैं, उतने पहले से हैं।',
  itemLeavesWall: 'वहाँ {item} के लिए उसकी दीवार नहीं रहेगी।',
  itemInOuterWall: 'वहाँ {item} की जगह किसी बाहरी दीवार के अंदर होगी।',
  itemOutsideHouse: 'वहाँ {item} की जगह घर के बाहर होगी।',
  zoneWontFit: '{zone} वहाँ ज़ोन के रूप में नहीं समाएगा।',
  itemWouldOverlap: 'वहाँ {item} की किसी चीज़ से टक्कर होगी।',
  decorOverOpening: '{decor} की जगह {opening} के ऊपर होगी।',
  noFreeSpot: 'यहाँ या इसके बगल में कॉपी के लिए कोई खाली जगह नहीं है।',
  noFreeSpotBecause: 'यहाँ या इसके बगल में कॉपी के लिए कोई खाली जगह नहीं है। {reason}',

  openingOnWallAxis: '{item} की दिशा उसकी दीवार के साथ तय है: इसे सिर्फ़ पलटा जा सकता है।',
  wallItemWontFit: 'उस दीवार पर अब {item} के लिए जगह नहीं होगी: पहले इसे खिसकाएँ।',
  wallBothWontFit: 'उस दीवार पर अब {first} और {second} दोनों के लिए जगह नहीं होगी: पहले एक को खिसकाएँ।',
  wallDecorOverOpening: '{decor} की जगह {opening} के ऊपर होगी: पहले एक को खिसकाएँ।',
  porchWallMoves: 'पोर्च की पिछली दीवार प्रवेश-द्वार के साथ खिसकती है।',
  wallTooShort: 'इससे एक दीवार खड़ी रहने के लिए बहुत छोटी रह जाएगी।',
  wallThroughPorch: 'दीवार पोर्च के बीच से नहीं जा सकती: पोर्च घर के बाहर है।',
  wallThroughCorner: 'दीवार कटे कोने के बीच से नहीं जा सकती: वह घर के बाहर है।',
  wallOnWall: 'इससे एक दीवार दूसरी दीवार के ऊपर आ जाएगी।',
  wallPastOutside: 'यहाँ से {length} की दीवार बाहरी दीवार के पार चली जाती है।',
  porchWallGoes: 'पोर्च की पिछली दीवार प्रवेश-द्वार के साथ ही जाती है: इसके बजाय प्रवेश-द्वार हटाएँ।',

  entranceTooNarrow: 'अंदर धँसा प्रवेश-द्वार इस सामने की दीवार पर नहीं समाता — घर को चौड़ा करें।',
  entranceTooShallow: 'अंदर धँसा प्रवेश-द्वार इस घर में नहीं समाता — घर को गहरा करें।',
  entranceNoStreetStorey: 'सड़क के स्तर पर कोई मंज़िल नहीं है — सड़क नीची करें या उसके ऊपर एक मंज़िल जोड़ें।',
  entranceTooLow: 'सड़क के स्तर वाली मंज़िल पोर्च के लिए बहुत नीची है।',
  entranceCutoutClash: 'अंदर धँसा प्रवेश-द्वार घर के कटे कोने से टकराता है — इसे दीवार के साथ खिसकाएँ।',

  gardenOnGround: 'बगीचे का सामान भूतल पर रखा जाता है',
  closeDialogFirst: 'पहले खुला डायलॉग बंद करें, फिर फ़ाइल दोबारा आज़माएँ।',
  backupTooLarge: 'यह बैकअप यहाँ खोलने के लिए बहुत बड़ा है ({size} MB; {limit} MB तक के बैकअप खुलते हैं)।',
  dropOneFile: 'एक बार में एक ही फ़ाइल छोड़ें।',
  openOneFile: 'एक बार में एक ही फ़ाइल खोलें।',
  dropNotHouseFile: '“{file}” घर की फ़ाइल नहीं है। .json घर या बैकअप छोड़ें।',
  openNotHouseFile: '“{file}” घर की फ़ाइल नहीं है। .json घर या बैकअप खोलें।',
  notWhileExploring: 'घूमते समय नहीं — घर बदलने के लिए डिज़ाइन या सजाएँ पर जाएँ',
  notWhileTouring: 'शेयर किया गया घर — इसे बदलने के लिए एक कॉपी रखें',

  zoneOnPorch: 'पोर्च घर के बाहर है, इसलिए वह ज़ोन नहीं बन सकता।',
  zoneInCorner: 'वह कोना घर के बाहर है, इसलिए वह ज़ोन नहीं बन सकता।',

  dimensionsFull: 'एक मंज़िल पर ज़्यादा से ज़्यादा {max} पिन किए गए माप रह सकते हैं: पहले एक को अनपिन करें।',
  dimensionCantPin: 'यह माप पिन नहीं किया जा सकता।',
  dimensionPinned: 'नक्शे पर {length} पिन किया गया',
  dimensionUnpinned: 'माप अनपिन किया गया।',

  runLabel: '{length} · {count} × {item}',
  runBlocked: 'रास्ते में {item} है',
};
