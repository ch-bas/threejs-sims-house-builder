import { type MessageParams, type Translation, plural } from '../core';
import type { notices as en } from '../en/notices';

export const notices: Translation<typeof en> = {
  // hooks/use-import-export.ts
  screenshotFailed: 'स्क्रीनशॉट एक्सपोर्ट नहीं हो सका — इमेज एन्कोड नहीं हो पाई।',
  glbFailed: 'GLB एक्सपोर्ट विफल रहा।',
  shareFileButton: 'फ़ाइल शेयर करें',
  downloadFileButton: 'फ़ाइल डाउनलोड करें',
  shareFileName: 'घर को फ़ाइल के रूप में शेयर करें',
  downloadFileName: 'घर को फ़ाइल के रूप में डाउनलोड करें',
  houseFileSent: 'घर की फ़ाइल भेज दी गई।',
  tooLargeShareFile: 'यह लेआउट शेयर लिंक में आने के लिए बहुत बड़ा है। इसके बजाय इसे फ़ाइल के रूप में शेयर करें।',
  tooLargeDownloadFile: 'यह लेआउट शेयर लिंक में आने के लिए बहुत बड़ा है। इसे फ़ाइल के रूप में डाउनलोड करें और वही भेजें।',
  linkSent: 'शेयर लिंक भेज दिया गया।',
  linkSentPlanLeftOut: 'शेयर लिंक भेज दिया गया। लिंक छोटा रखने के लिए फ़्लोर प्लान की इमेज छोड़ दी गई; फ़ाइल में वह रहती है।',
  linkCopied: 'शेयर लिंक क्लिपबोर्ड पर कॉपी हो गया।',
  linkCopiedPlanLeftOut: 'शेयर लिंक क्लिपबोर्ड पर कॉपी हो गया। लिंक छोटा रखने के लिए फ़्लोर प्लान की इमेज छोड़ दी गई; फ़ाइल में वह रहती है।',
  copyLink: 'यह शेयर लिंक कॉपी करें:',
  shareAction: 'शेयर करें',
  shareActionName: 'यह लिंक शेयर करें',
  importFailedBecause: 'इंपोर्ट विफल रहा: {reason}',
  importFailed: 'लेआउट इंपोर्ट नहीं हो सका। कृपया फ़ाइल का फ़ॉर्मैट जाँचें।',

  // lib/restore-point.ts (confirmReplace)
  replaceTitle: 'अपने मौजूदा घर की जगह {incoming} रखें?',
  templateLabel: '{name} टेम्पलेट',
  sellBackNote: ' सख़्त बजट चालू होने पर फ़र्नीचर {rate}% पर वापस बिकता है।',
  sellBackNoteOff:
    ' सख़्त बजट बंद है, फिर भी जो फ़र्नीचर उसके बंद होते समय मौजूद था वह {rate}% पर वापस बिकता है, और यह रक़म बजट के फिर चालू होने के लिए दर्ज रहती है।',
  replaceTitleNamed: 'अपने मौजूदा घर की जगह “{name}” रखें?',
  replaceTitleNamedFrom: 'अपने मौजूदा घर की जगह {time} का “{name}” रखें?',
  replaceTitleRestorePoint: 'अपने मौजूदा घर की जगह {time} का पुनर्स्थापना बिंदु रखें?',
  replaceTitleRecovered: 'अपने मौजूदा घर की जगह बचाई गई कॉपी रखें?',
  replaceTitleImported: 'अपने मौजूदा घर की जगह इंपोर्ट किया गया “{name}” रखें?',
  replaceTitleTemplate: 'अपने मौजूदा घर की जगह {template} टेम्पलेट रखें?',
  replaceTitleChallenge: 'अपने मौजूदा घर की जगह {challenge} चुनौती शुरू करें?',
  replaceBody: 'पूर्ववत करने पर यह वापस आ जाता है, और यह प्रबंधन → सहेजे गए लेआउट → इतिहास में रखा रहता है।{note}',
  replaceBodyOpening: 'आपका सहेजा गया घर अभी खुल रहा है। यह प्रबंधन → सहेजे गए लेआउट → इतिहास में रखा रहता है।{note}',
  replaceConfirm: 'बदलें',

  // hooks/use-load-template.ts, hooks/use-start-challenge.ts
  templateSoldBack: 'जिस फ़र्नीचर की जगह यह आया, वह {rate}% पर वापस बिका: {amount} बट्टे खाते में गया।',
  templateBookedLater: 'जिस फ़र्नीचर की जगह यह आया, वह {rate}% पर वापस बिका: {amount} सख़्त बजट के फिर चालू होने के लिए दर्ज है।',
  challengeFundsNote: ' चुनौती अपनी धनराशि, {funds}, सख़्त बजट चालू करके लाती है; इस घर की धनराशि इस घर के साथ लौट आती है।',

  // hooks/use-house-loading.ts
  sharedHouseName: 'शेयर किया गया घर',
  keptTourCopy: '“{name}” की एक कॉपी रख ली गई: अब यह यहीं सहेजी जाती है।',
  keptTourCopyAside:
    '“{name}” की एक कॉपी रख ली गई: अब यह यहीं सहेजी जाती है। आपका पिछला घर बचाई गई कॉपी के रूप में प्रबंधन → सहेजे गए लेआउट → इतिहास में रखा है।',

  // hooks/use-layout-persistence.ts
  openingHouseKept: 'आपका सहेजा गया घर अभी खुल ही रहा था, इसलिए उसकी एक कॉपी प्रबंधन → सहेजे गए लेआउट → इतिहास में रखी गई है।',
  editsWhileOpening: 'आपका सहेजा गया घर खुल गया, इसलिए लोड होते समय किए गए बदलाव नहीं रखे गए।',
  noRoomToKeepYours:
    'पहले आपके अपने घर की कॉपी रखने की जगह नहीं है, इसलिए कुछ नहीं बदला गया। प्रबंधन → स्टोरेज में जगह खाली करें (अपना घर बनाएँ से आपका घर खुलता है), फिर लिंक दोबारा खोलें।',
  copyNotSavedQuota: 'स्टोरेज भरा है: कॉपी सहेजी नहीं जा सकी, इसलिए कुछ नहीं बदला गया। प्रबंधन → स्टोरेज में जगह खाली करें, फिर लिंक दोबारा खोलें।',
  copyNotSavedBlocked: 'यह ब्राउज़र साइट स्टोरेज रोकता है, इसलिए यहाँ कॉपी नहीं रखी जा सकती। कुछ नहीं बदला गया।',
  copyNotSavedUnknown: 'कॉपी सहेजी नहीं जा सकी, इसलिए कुछ नहीं बदला गया। थोड़ी देर में फिर से कोशिश करें।',
  copyNotSavedNewer:
    'एडिटर के नए संस्करण ने आपका घर सहेजा था, इसलिए इस कॉपी ने उसकी जगह नहीं ली। पूछे जाने पर (या सहेजने की स्थिति के नीचे) फिर भी यहाँ सहेजें चुनें, फिर कॉपी दोबारा रखें।',
  savedHouseUnreadable: 'आपका सहेजा गया घर खोला नहीं जा सका, इसलिए उसकी एक कॉपी प्रबंधन → सहेजे गए लेआउट → इतिहास में रखी गई।',
  openedWithoutPlan: 'घर अपने फ़्लोर प्लान के बिना खुला। {reason}',
  sharedHouseCrashed: 'शेयर किए गए घर में त्रुटि आई और वह दिखाया नहीं जा सका, इसलिए आपका अपना घर खुला है।',
  sharedLinkTooLarge: 'यह शेयर किया गया लिंक किसी भी घर से कहीं ज़्यादा बड़ा है, इसलिए इसे नहीं खोला गया। आपका अपना घर जैसा था वैसा है।',
  shareFailedOwnUnchanged: '{reason} आपका अपना घर जैसा था वैसा है।',

  // hooks/use-update-prompt.ts
  updateNewer: 'नया संस्करण तैयार है',
  updateStale: 'यह टैब पुराने संस्करण पर है',
  updateReload: 'फिर से लोड करें',
  updateActionName: 'नया संस्करण खोलने के लिए फिर से लोड करें',
  updateNotSaved: 'आपका सबसे नया बदलाव अभी सहेजा नहीं गया है, इसलिए पेज फिर से लोड नहीं हुआ। सहेजने की स्थिति देखें, फिर दोबारा कोशिश करें।',
  updateNewerSaved:
    'किसी दूसरे टैब ने आपके घर का नया संस्करण सहेजा है, इसलिए पेज फिर से लोड नहीं हुआ। फिर भी यहाँ सहेजें चुनें, या पहले उस टैब को फिर से लोड करें।',
  updateStuck: 'नया संस्करण शुरू नहीं हुआ, इसलिए कुछ नहीं बदला गया। थोड़ी देर में फिर से लोड करें दोबारा आज़माएँ।',
  updateNotNow: 'पहले जो कर रहे हैं उसे पूरा करें, फिर अपडेट के लिए पेज फिर से लोड करें।',

  // hooks/use-usdz-export.ts
  arMakerNotLoaded: 'AR मॉडल बनाने वाला टूल लोड नहीं हो सका। अपना कनेक्शन जाँचें और फिर से कोशिश करें।',
  arModelFailed: 'इस घर का AR मॉडल नहीं बन सका।',

  // hooks/use-photo-mode.ts
  photoFailed: 'फ़ोटो सहेजी नहीं जा सकी — इमेज एन्कोड नहीं हो पाई।',
  albumFullTitle: 'एल्बम हर घर की {cap} फ़ोटो रखता है',
  albumFullBody: (p: MessageParams): string =>
    plural(Number(p.count), {
      one: 'इसे रखने पर सबसे पुरानी फ़ोटो हट जाएगी।',
      other: 'इसे रखने पर {count} सबसे पुरानी फ़ोटो हट जाएँगी।',
    }),
  albumFullConfirm: 'रखें और हटाएँ',
  albumFullKeepsFirst: 'पहले / बाद की तुलना के लिए घर की पहली फ़ोटो हमेशा रहती है।',

  // hooks/use-selection-actions.ts
  setStorageFull: 'सेट सहेजा नहीं जा सका — ब्राउज़र का स्टोरेज भरा है।',
  setSaved: '“{name}” फ़र्नीचर सेट में सहेजा गया।',

  // hooks/use-room-transfer.ts
  roomCopied: '{name} कॉपी हुआ: कमरा चिपकाएँ से इसे किसी भी मंज़िल पर रखा जा सकता है।',

  // hooks/use-backup-reminder.ts
  backupFailed: 'बैकअप फ़ाइल लिखी नहीं जा सकी। कुछ भी बैकअप के रूप में दर्ज नहीं हुआ।',
  backupLeftOut: (p: MessageParams): string =>
    plural(Number(p.count), {
      one: '{count} सहेजा गया लेआउट पढ़ा नहीं जा सका और बैकअप में नहीं है। वह इसी ब्राउज़र में रहता है।',
      other: '{count} सहेजे गए लेआउट पढ़े नहीं जा सके और बैकअप में नहीं हैं। वे इसी ब्राउज़र में रहते हैं।',
    }),
  backUp: 'बैकअप लें',
  backUpName: 'सभी घरों का बैकअप एक फ़ाइल में लें',

  // hooks/use-file-drop.ts
  fileStillOpening: 'एक फ़ाइल अभी खुल रही है।',
  fileUnreadable: 'वह फ़ाइल पढ़ी नहीं जा सकी।',

  // hooks/use-three-scene.ts
  engineFailed: '3D इंजन लोड नहीं हो सका।',
  noWebgl: 'आपके परिवेश में WebGL समर्थित नहीं है। कृपया हार्डवेयर एक्सेलरेशन चालू करें या कोई दूसरा ब्राउज़र इस्तेमाल करें।',
  rendererFailed: 'WebGL रेंडरर शुरू नहीं हो सका।',

  // hooks/use-item-placement.ts, lib/surprise.ts
  overBudgetPurchase: '{price} की यह ख़रीद आपको {budget} के बजट से ऊपर ले जाती है। फिर भी रखें?',
  overBudgetRun: 'इन {count} चीज़ों की क़ीमत {price} है और ये आपको {budget} के बजट से ऊपर ले जाती हैं। फिर भी बिछाएँ?',
  placeAnyway: 'फिर भी रखें',
  layAnyway: 'फिर भी बिछाएँ',
  surpriseReplaceTitle: 'इस मंज़िल के फ़र्नीचर की जगह कोई सरप्राइज़ लेआउट रखें?',
  surpriseReplaceBody: 'दीवारें, सीढ़ियाँ और बगीचा वैसे ही रहते हैं। पूर्ववत करने पर फ़र्नीचर वापस आ जाता है।',
  surpriseMe: 'सरप्राइज़ दें',
  overBudgetSurprise: '{price} का यह सरप्राइज़ आपको {budget} के बजट से ऊपर ले जाता है। फिर भी रखें?',
  surpriseHouseChanged: 'आपसे पूछे जाने के दौरान घर बदल गया, इसलिए कुछ नहीं बदला गया। सरप्राइज़ दें फिर से आज़माएँ।',

  // lib/saved-by.ts
  newerSaveTitle: 'यह घर पिछली बार संस्करण {stamp} ने सहेजा था, जो इस संस्करण ({current}) से नया है।',
  newerSaveBody: 'यहाँ सहेजने से वे जानकारियाँ छूट सकती हैं जिन्हें सिर्फ़ नया संस्करण जानता है।',
  newerSaveBodyReload:
    'यहाँ सहेजने से वे जानकारियाँ छूट सकती हैं जिन्हें सिर्फ़ नया संस्करण जानता है। नया संस्करण तैयार है: पेज फिर से लोड करने पर वह खुलेगा।',
  saveHereAnyway: 'फिर भी यहाँ सहेजें',
  notNow: 'अभी नहीं',
  newerLibraryNote:
    'इसे इस संस्करण ({current}) से नए संस्करण ({savedBy}) ने सहेजा था, इसलिए वे जानकारियाँ ग़ायब हो सकती हैं जिन्हें सिर्फ़ वही संस्करण जानता है।',
};
