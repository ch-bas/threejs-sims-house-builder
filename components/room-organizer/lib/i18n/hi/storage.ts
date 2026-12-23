import { type MessageParams, type Translation, plural } from '../core';
import type { storage as en } from '../en/storage';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

const savedLayouts = (count: number): string => plural(count, { one: '{count} सहेजा गया लेआउट', other: '{count} सहेजे गए लेआउट' });
const restorePoints = (count: number): string => plural(count, { one: '{count} पुनर्स्थापना बिंदु', other: '{count} पुनर्स्थापना बिंदु' });
const keptVersions = (count: number): string => plural(count, { one: '{count} रखा गया संस्करण', other: '{count} रखे गए संस्करण' });
const recoveryCopies = (count: number): string => plural(count, { one: '{count} रिकवरी कॉपी', other: '{count} रिकवरी कॉपियाँ' });
const receivedHouses = (count: number): string => plural(count, { one: '{count} मिला हुआ घर', other: '{count} मिले हुए घर' });
const customSets = (count: number): string => plural(count, { one: '{count} कस्टम सेट', other: '{count} कस्टम सेट' });

export const storage: Translation<typeof en> = {
  // lib/backup-file.ts
  countSavedLayouts: (p) => savedLayouts(n(p)),
  countRestorePoints: (p) => restorePoints(n(p)),
  countKeptVersions: (p) => keptVersions(n(p)),
  countRecoveryCopies: (p) => recoveryCopies(n(p)),
  countReceivedHouses: (p) => receivedHouses(n(p)),
  countCustomSets: (p) => customSets(n(p)),
  countSettings: (p) => plural(n(p), { one: '{count} सेटिंग', other: '{count} सेटिंग' }),
  contentsHouse: 'एक घर',
  contentsOnlySettings: 'केवल सेटिंग',
  contentsUnreadable: (p) =>
    `${String(p.held)}; ${plural(n(p), { one: '{count} हिस्सा पढ़ा नहीं जा सकता', other: '{count} हिस्से पढ़े नहीं जा सकते' })}`,
  restoreTitle: '“{file}” से पुनर्स्थापित करें?',
  restoreBody:
    'इसमें शामिल है: {contents}। पुनर्स्थापना केवल वह जोड़ती है जो इस ब्राउज़र में नहीं है, और आपके घर, सेट या सेटिंग कभी नहीं बदलती या हटाती; खुला घर जैसा है वैसा ही रहता है। जगह बनाने के लिए पुराने पुनर्स्थापना बिंदु हटाए जा सकते हैं।',
  restoreConfirm: 'पुनर्स्थापित करें',

  // lib/backup.ts
  planImagesNotInBackup:
    'बैकअप डाउनलोड हो गया, लेकिन फ़्लोर-प्लान की एक छवि इस ब्राउज़र के स्टोरेज से पढ़ी नहीं जा सकी, इसलिए फ़ाइल में उसका नाम है पर छवि नहीं। पेज फिर से लोड करें और दोबारा बैकअप लें; तब तक यह बैकअप गिना नहीं जाएगा।',
  backupNotJson: 'यह फ़ाइल बैकअप नहीं है — यह JSON नहीं है।',
  backupNotOurs: 'यह फ़ाइल इस एडिटर से बना बैकअप नहीं है। एक घर खोलने के लिए लेआउट क्रियाओं में इंपोर्ट का उपयोग करें।',
  backupNewerVersion: 'यह बैकअप एडिटर के नए संस्करण से बना है। अपडेट करने के लिए पेज फिर से लोड करें, फिर दोबारा कोशिश करें।',
  failedReceivedHouses: 'मिले हुए घर',
  failedCustomSets: 'कस्टम सेट',
  failedSavedLayout: 'सहेजा गया लेआउट “{name}”',
  failedRecoveryCopy: 'एक रिकवरी कॉपी',
  failedSetting: 'एक सेटिंग',
  quotedName: '“{name}”',
  skippedReceived: (p) => `${receivedHouses(n(p))} (${String(p.names)}): बोर्ड भरा हुआ है`,
  skippedCustomSets: (p) => `${customSets(n(p))}: सेट भरे हुए हैं`,
  skippedCareer: 'आपका आर्किटेक्ट करियर: बदलने पर इस ब्राउज़र वाला ही रहता है',
  skippedModeHouse: 'दूसरे मोड का घर: बदलने पर इस ब्राउज़र वाला ही रहता है',
  skippedRestorePoints: (p) => `${restorePoints(n(p))}: आपके बिंदुओं के साथ जगह नहीं है`,
  skippedKeptVersions: (p) => `${keptVersions(n(p))}: आपके संस्करणों के साथ जगह नहीं है`,
  skippedRecoveryCopies: (p) => `${recoveryCopies(n(p))}: आपकी कॉपियों के साथ जगह नहीं है`,
  restoreAdded: 'जोड़ा गया: {list}।',
  restoreNothingNew: 'जोड़ने के लिए कुछ नया नहीं है — बैकअप की हर चीज़ इस ब्राउज़र में पहले से है।',
  restoreNothingAdded: 'कुछ भी नहीं जोड़ा गया।',
  restoreNotAdded: 'नहीं जोड़ा गया: {list}।',
  restoreDidntFit: 'ब्राउज़र स्टोरेज में जगह नहीं बनी: {list}।',
  restoreInvalid: (p) =>
    plural(n(p), {
      one: 'फ़ाइल का {count} हिस्सा पढ़ा नहीं जा सका और छोड़ दिया गया।',
      other: 'फ़ाइल के {count} हिस्से पढ़े नहीं जा सके और छोड़ दिए गए।',
    }),
  restoreDropped: (p) =>
    plural(n(p), {
      one: 'जगह बनाने के लिए {count} पुराना पुनर्स्थापना बिंदु हटाया गया; यहाँ और कुछ भी बदला या हटाया नहीं गया।',
      other: 'जगह बनाने के लिए {count} पुराने पुनर्स्थापना बिंदु हटाए गए; यहाँ और कुछ भी बदला या हटाया नहीं गया।',
    }),
  restoreNothingReplaced: 'यहाँ कुछ भी बदला या हटाया नहीं गया।',
  // lib/backup-file.ts: a Replace restore and its put-back (#707)
  planLibraryAdded: (p) => plural(n(p), { one: '{count} सहेजा गया लेआउट जोड़ा गया', other: '{count} सहेजे गए लेआउट जोड़े गए' }),
  planLibraryReplaced: (p) => plural(n(p), { one: '{count} सहेजा गया लेआउट बदला गया', other: '{count} सहेजे गए लेआउट बदले गए' }),
  planLibraryDeleted: (p) => plural(n(p), { one: '{count} सहेजा गया लेआउट हटाया गया', other: '{count} सहेजे गए लेआउट हटाए गए' }),
  planLibraryUnlisted: (p) =>
    plural(n(p), {
      one: 'सूची में न दिख सकने वाला {count} सहेजा गया लेआउट हटाया गया',
      other: 'सूची में न दिख सकने वाले {count} सहेजे गए लेआउट हटाए गए',
    }),
  planReceived: 'मिले हुए घर: {before} → {after}',
  planCustomSets: 'कस्टम सेट: {before} → {after}',
  planSettings: (p) => plural(n(p), { one: '{count} सेटिंग बदली गई', other: '{count} सेटिंग बदली गईं' }),
  planOnlyIndex: 'सहेजे गए लेआउट की सूची फिर से लिखी गई',
  replaceTitle: '“{file}” से बदलें?',
  replaceBody:
    'इस ब्राउज़र के सहेजे गए लेआउट, मिले हुए घर, कस्टम सेट और सेटिंग बैकअप जैसे हो जाएँगे: {changes}। खुला घर जैसा है वैसा ही रहेगा, और पुनर्स्थापना बिंदु, रखे गए संस्करण और रिकवरी कॉपियाँ बनी रहेंगी। जो कुछ भी बदला या हटाया जाएगा, उसकी सुरक्षा कॉपी पहले ली जाती है; स्टोरेज और बैकअप में ‘बदलाव पूर्ववत करें’ उसे वापस लाता है।',
  replaceConfirm: 'बदलें',
  replaceNothing: 'यह ब्राउज़र पहले से “{file}” जैसा है: बदलने के लिए कुछ नहीं है।',
  replaceDone: 'बदला गया: {changes}। स्टोरेज और बैकअप में ‘बदलाव पूर्ववत करें’ यहाँ पहले जो था उसे वापस लाता है।',
  replaceDoneNoUndo: 'बदला गया: {changes}।',
  replaceChanged: 'कुछ भी नहीं बदला गया: सवाल के बाद इस ब्राउज़र का स्टोरेज बदल गया। दोबारा कोशिश करें।',
  replaceNoVault:
    'कुछ भी नहीं बदला गया: यह ब्राउज़र पहले सुरक्षा कॉपी नहीं रख सका। इसके बजाय जो कमी है उसे जोड़ने के लिए पुनर्स्थापना का उपयोग करें।',
  replaceQuota:
    'कुछ भी नहीं बदला गया: बैकअप ब्राउज़र स्टोरेज में नहीं समाता, और बदलाव जगह बनाने के लिए कभी पुनर्स्थापना बिंदु नहीं हटाता। स्टोरेज और बैकअप में कुछ बिंदु हटाएँ, या जो कमी है उसे जोड़ने के लिए पुनर्स्थापना का उपयोग करें।',
  replaceAutosaveRoom: 'कुछ भी नहीं बदला गया: इससे ऑटोसेव के लिए जगह नहीं बचती, और जिस घर पर आप काम कर रहे हैं वह सहेजा जाना बंद हो जाता।',
  replaceBlocked: 'कुछ भी नहीं बदला गया: यह ब्राउज़र साइट स्टोरेज को रोक रहा है।',
  replaceUnknown: 'कुछ भी नहीं बदला गया: ब्राउज़र स्टोरेज ने लिखने से मना कर दिया।',
  replaceNotRestored:
    'ब्राउज़र स्टोरेज ने बीच में लिखने से मना कर दिया, और सब कुछ एक साथ वापस नहीं लाया जा सका। स्टोरेज और बैकअप में ‘बदलाव पूर्ववत करें’ यहाँ पहले जो था उसे वापस लाता है।',
  putBackTitle: '{age} किया गया बदलाव पूर्ववत करें?',
  putBackAgainTitle: '{age} की गई वापसी पूर्ववत करें?',
  putBackBody: 'यह ब्राउज़र पहले वाली स्थिति में लौट जाएगा: {changes}। अभी यहाँ जो है, उसकी सुरक्षा कॉपी पहले ली जाती है।',
  putBackConfirm: 'वापस लाएँ',
  putBackNothing: 'सुरक्षा कॉपी में जो है वही इस ब्राउज़र में पहले से है: वापस लाने के लिए कुछ नहीं है।',
  putBackDone: 'वापस लाया गया: {changes}।',
  putBackUnreadable: 'सुरक्षा कॉपी पढ़ी नहीं जा सकती, इसलिए कुछ भी वापस नहीं लाया गया।',

  // lib/backup-reminder.ts
  reminderNever: 'आपके घर केवल इस ब्राउज़र में हैं। ब्राउज़र अपना डेटा मिटा दे, तो बैकअप फ़ाइल में एक कॉपी बची रहती है।',
  reminderLast: 'आपका पिछला बैकअप {age} लिया गया था। अपने नए बदलाव बचाए रखने के लिए बैकअप लें।',
  reminderHomeScreen: 'होम स्क्रीन पर जोड़ने से आपके घर मिटाए जाने से बचे रहते हैं।',

  // lib/library.ts
  libraryRemedy: (p) => {
    const ways = [
      p.kept ? 'इतिहास में किसी रखे गए संस्करण को अनपिन करें' : null,
      p.layouts ? 'कुछ सहेजे गए लेआउट हटाएँ' : null,
      p.image ? 'फ़्लोर-प्लान की छवि हटाएँ' : null,
    ].filter((way): way is string => way !== null);
    const listed = ways.length > 1 ? `${ways.slice(0, -1).join(', ')} या ${ways[ways.length - 1]}` : ways[0];
    return listed ? `${listed}, फिर दोबारा कोशिश करें।` : 'स्टोरेज और बैकअप में कुछ जगह खाली करें और दोबारा कोशिश करें।';
  },
  librarySaveAutosaveRoom:
    'यह कॉपी सहेजी नहीं गई: इससे ऑटोसेव के लिए जगह नहीं बचती, और जिस घर पर आप काम कर रहे हैं वह सहेजा जाना बंद हो जाता। {remedy}',
  librarySaveQuota: 'लेआउट सहेजा नहीं जा सका — ब्राउज़र स्टोरेज भरा हुआ है। {remedy}',
  librarySaveBlocked: 'लेआउट सहेजा नहीं जा सका — यह ब्राउज़र साइट स्टोरेज को रोक रहा है।',
  librarySaveUnknown: 'लेआउट सहेजा नहीं जा सका — ब्राउज़र स्टोरेज ने मना कर दिया।',

  // lib/persistence.ts
  trimmedOverCap: (p) => {
    const items = n(p, 'items');
    const walls = n(p, 'walls');
    const zones = n(p, 'zones');
    const capped = [
      items > 0 ? plural(items, { one: '{count} सामान', other: '{count} सामान' }) : null,
      walls > 0 ? plural(walls, { one: '{count} दीवार', other: '{count} दीवारें' }) : null,
      zones > 0 ? plural(zones, { one: '{count} ज़ोन', other: '{count} ज़ोन' }) : null,
    ].filter((part): part is string => part !== null);
    const what = capped.length > 1 ? `${capped.slice(0, -1).join(', ')} और ${capped[capped.length - 1]}` : capped[0];
    return items + walls + zones === 1
      ? `इस घर में एक मंज़िल पर एडिटर की सीमा से ज़्यादा चीज़ें थीं, इसलिए यह छोड़ दिया गया: ${what}।`
      : `इस घर में एक मंज़िल पर एडिटर की सीमा से ज़्यादा चीज़ें थीं, इसलिए ये छोड़ दिए गए: ${what}।`;
  },
  trimmedPorchDoors: (p) =>
    n(p) === 1
      ? 'पोर्च का एक दूसरा दरवाज़ा छोड़ दिया गया।'
      : plural(n(p), {
          one: 'पोर्च का {count} अतिरिक्त दरवाज़ा छोड़ दिया गया।',
          other: 'पोर्च के {count} अतिरिक्त दरवाज़े छोड़ दिए गए।',
        }),
  trimmedWalls: (p) =>
    n(p) === 1
      ? 'बिना लंबाई वाली एक दीवार, या पोर्च की एक दूसरी पिछली दीवार, छोड़ दी गई।'
      : plural(n(p), {
          one: 'बिना लंबाई वाली या पोर्च की पिछली दीवार दोहराने वाली {count} दीवार छोड़ दी गई।',
          other: 'बिना लंबाई वाली या पोर्च की पिछली दीवार दोहराने वाली {count} दीवारें छोड़ दी गईं।',
        }),
  trimmedOriginalKept: 'मूल घर प्रबंधन → सहेजे गए लेआउट → इतिहास में रखा गया है।',
  keptVersionEvicted: 'आपका घर सहेजा जा सके, इसलिए एक रखा गया संस्करण, “{label}”, हटा दिया गया।',
  keptVersionsUnreadableEvicted: 'आपका घर सहेजा जा सके, इसलिए न पढ़े जा सकने वाले रखे गए संस्करण हटा दिए गए।',
  downloadWithoutPlanImage:
    'फ़ाइल में फ़्लोर-प्लान की छवि का नाम है, पर छवि नहीं: वह इस ब्राउज़र के स्टोरेज से पढ़ी नहीं जा सकी। घर अपने आप में पूरा है।',

  // lib/version-history.ts
  keepMissing: 'वह पुनर्स्थापना बिंदु अब नहीं है: जगह बनाने के लिए उसे हटा दिया गया।',
  keepUnreadable: 'वह पुनर्स्थापना बिंदु पढ़ा नहीं जा सकता, इसलिए उसे रखा नहीं जा सकता।',
  keepFull: '{limit} संस्करण पहले से रखे गए हैं। पहले किसी एक को रखना बंद करें।',
  keepTooBig: 'बाकी संस्करणों के साथ इस संस्करण को रखने की जगह नहीं है। पहले किसी एक को रखना बंद करें।',
  keepAutosaveRoom: 'यह संस्करण रखने से आपके घर को सहेजने की जगह नहीं बचेगी। पहले स्टोरेज और बैकअप में कुछ जगह खाली करें।',
  keepStorage: 'यह संस्करण रखा नहीं जा सका: ब्राउज़र का स्टोरेज भरा हुआ है या रुका हुआ है।',
  keepAlready: 'यह संस्करण पहले से रखा गया है।',

  // lib/storage-meter.ts
  tenantMain: 'खुला घर',
  tenantLibrary: 'सहेजे गए लेआउट',
  tenantRestorePoints: 'पुनर्स्थापना बिंदु',
  tenantKeptVersions: 'रखे गए संस्करण',
  tenantRecovery: 'रिकवरी कॉपियाँ',
  tenantPasteboard: 'मिले हुए घर',
  tenantCustomSets: 'कस्टम सेट',
  tenantSettings: 'सेटिंग',
  tenantOther: 'इस पते पर दूसरी साइटें',
  tenantAlbum: 'फ़ोटो एल्बम',
  albumPhotos: (p) => plural(n(p), { one: '{count} फ़ोटो', other: '{count} फ़ोटो' }),
  albumApart: 'ऊपर वाली जगह से अलग, इस ब्राउज़र के डेटाबेस में रखा गया। बैकअप में फ़ोटो शामिल नहीं होतीं।',
  sweptBlobs: (p) => plural(n(p), { one: 'डेटाबेस से हटाया गया: {count} अप्रयुक्त चित्र या मॉडल', other: 'डेटाबेस से हटाए गए: {count} अप्रयुक्त चित्र और मॉडल' }),

  // lib/plan-image-ref.ts
  planImageGone:
    'फ़्लोर-प्लान की छवि अब इस ब्राउज़र के स्टोरेज में नहीं है (हो सकता है ब्राउज़र ने उसे मिटा दिया हो)। वह छवि वाला बैकअप पुनर्स्थापित करें, या उसे फिर से अपलोड करें।',
  planImageUnreadable:
    'फ़्लोर-प्लान की छवि अभी इस ब्राउज़र के स्टोरेज से पढ़ी नहीं जा सकी। वह घर के साथ सहेजी रहती है: दोबारा कोशिश करने के लिए पेज फिर से लोड करें।',

  // lib/share.ts
  shareTooLarge: 'यह लिंक किसी भी घर से कहीं ज़्यादा बड़ा है, इसलिए इसे खोला नहीं गया।',
  shareNewerVersion: 'यह लिंक ऐप के नए संस्करण से बना है, इसलिए यहाँ नहीं खुल सकता। नया संस्करण पाने के लिए पेज फिर से लोड करें।',
  shareUnreadable: 'यह लिंक टूटा हुआ या अधूरा है — हो सकता है कॉपी करते समय यह कट गया हो।',

  // lib/file-io.ts
  exportWithoutPlanImage:
    'फ़ाइल फ़्लोर-प्लान की छवि के बिना सहेजी गई, क्योंकि वह इस ब्राउज़र के स्टोरेज से पढ़ी नहीं जा सकी। पेज फिर से लोड करें और दोबारा एक्सपोर्ट करें।',

  // lib/blueprint.ts
  blueprintFailed: 'ब्लूप्रिंट बनाया नहीं जा सका। कुछ टैब बंद करें और दोबारा कोशिश करें।',

  // lib/custom-sets.ts
  customSetDescription: (p) => `${plural(n(p), { one: '{count} सामान', other: '{count} सामान' })} · सहेजा गया सेट`,

  // lib/view-options.ts
  soundEnable: 'आवाज़ें चालू करें',
  soundAddAmbience: 'माहौल की आवाज़ें जोड़ें: ‘घूमें’ में बारिश, कदमों, पक्षियों और दरवाज़ों की आवाज़',
  soundMute: 'आवाज़ें और माहौल की आवाज़ें बंद करें',
  // lib/file-io.ts
  fileTooLarge: 'यह फ़ाइल {size} MB की है, जो किसी भी घर के लेआउट से कहीं बड़ी है (सीमा {limit} MB है), इसलिए इसे खोला नहीं गया।',
  fileNotLayout: 'अमान्य लेआउट फ़ाइल: संरचना अपेक्षित स्कीमा से मेल नहीं खाती।',
};
