import type { Translation } from '../core';
import type { plan as en } from '../en/plan';

export const plan: Translation<typeof en> = {
  nameThisRoom: 'इस कमरे को नाम दें',
  densityLegend: '{unit} घनत्व',
  openBelow: 'नीचे खुला',
  printScaleFits: '1:{denominator} ({paper} {orientation})',
  printScaleShrunk: 'स्केल के अनुसार नहीं — 1:{denominator} पर {paper} से बड़ा, समाने के लिए छोटा किया गया',
  orientationPortrait: 'पोर्ट्रेट',
  orientationLandscape: 'लैंडस्केप',
  popupBlockedPlan: 'पॉप-अप ब्लॉक हैं — नक्शा प्रिंट करने के लिए इस साइट के पॉप-अप चालू करें।',
  popupBlockedBlueprint: 'पॉप-अप ब्लॉक हैं — ब्लूप्रिंट प्रिंट करने के लिए इस साइट के पॉप-अप चालू करें।',
  printFailedPlan: 'नक्शा प्रिंट नहीं हो सका। कुछ टैब बंद करके फिर कोशिश करें।',
  printFailedBlueprint: 'ब्लूप्रिंट प्रिंट नहीं हो सका। कुछ टैब बंद करके फिर कोशिश करें।',
  printLoadFailedPlan: 'नक्शा प्रिंट करने के लिए ज़रूरी चीज़ें लोड नहीं हो सकीं। अपना कनेक्शन जाँचें और फिर कोशिश करें।',
  printLoadFailedBlueprint: 'ब्लूप्रिंट प्रिंट करने के लिए ज़रूरी चीज़ें लोड नहीं हो सकीं। अपना कनेक्शन जाँचें और फिर कोशिश करें।',
};
