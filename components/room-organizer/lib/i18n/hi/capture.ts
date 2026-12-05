import type { Translation } from '../core';
import type { capture as en } from '../en/capture';

export const capture: Translation<typeof en> = {
  record: 'रिकॉर्ड करें',
  clips: 'वीडियो क्लिप',
  orbit: 'चक्कर',
  orbitNote: 'घर के चारों ओर पूरा एक चक्कर, {seconds} सेकंड',
  timelapse: 'सुबह से रात तक',
  timelapseNote: 'दिन बीतता है और लैंप जल उठते हैं, {seconds} सेकंड',
  path: 'कमरों के बीच से',
  pathNote: 'आँखों की ऊँचाई पर एक कमरे से दूसरे कमरे तक सैर',
  noRoute: 'इस मंज़िल पर घूमने के लिए कोई कमरा नहीं है',
  clipNote: 'क्लिप सिर्फ़ दृश्य रिकॉर्ड करती है, कैमरा अपने आप चलता है। Esc से रोकें।',
  recording: 'रिकॉर्ड हो रहा है… {percent}%',
  clipReady: 'आपकी क्लिप तैयार है।',
  saveVideo: 'वीडियो सहेजें',
  clipFailed: 'क्लिप रिकॉर्ड नहीं हो सकी।',
  noRecording: 'यह ब्राउज़र वीडियो रिकॉर्ड नहीं कर सकता।',
  stopWalking: 'क्लिप रिकॉर्ड करने के लिए चलना बंद करें',
  panorama: 'यहाँ से 360°',
  panoramaProgress: '360° बनाया जा रहा है… {percent}%',
  panoramaSaved: '360° सहेजा गया और एल्बम में रखा गया।',
  panoramaDownloaded: '360° सहेजा गया; एल्बम ने इसे नहीं रखा।',
  panoramaFailed: '360° नहीं बनाया जा सका।',
};
