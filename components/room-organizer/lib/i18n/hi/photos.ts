import type { Translation } from '../core';
import type { photos as en } from '../en/photos';

export const photos: Translation<typeof en> = {
  title: "आपकी फ़ोटो",
  choose: "मेरी फ़ोटो लगाएँ…",
  change: "फ़ोटो बदलें…",
  remove: "फ़ोटो हटाएँ",
  floorImage: "फ़र्श की तस्वीर",
  wallImage: "दीवार की तस्वीर",
  chooseImage: "मेरी तस्वीर लगाएँ…",
  changeImage: "तस्वीर बदलें…",
  removeImage: "तस्वीर हटाएँ",
  tileWidth: "टाइल की चौड़ाई",
  tileHeight: "टाइल की ऊँचाई",
  tileHint: "एक टाइल का असली आकार, जैसे {example}।",
  tileRange: "टाइल की हर भुजा {min} से {max} के बीच होती है।",
  working: "तस्वीर पढ़ी जा रही है…",
  notImage: "यह फ़ाइल तस्वीर नहीं है।",
  unreadable: "यह तस्वीर पढ़ी नहीं जा सकी।",
  sessionOnly: "यह ब्राउज़र तस्वीर नहीं रख सका, इसलिए यह पेज बंद होने तक ही दिखेगी।",
  shareNote: "शेयर किए गए लिंक में आपकी तस्वीरें नहीं जातीं: वहाँ उनके रंग दिखते हैं।",
};
