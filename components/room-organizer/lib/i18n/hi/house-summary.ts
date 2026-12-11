import type { Translation } from '../core';
import type { houseSummary as en } from '../en/house-summary';

export const houseSummary: Translation<typeof en> = {
  menuEntry: "घर का सारांश",
  menuEntryHint: "पूरा घर टेक्स्ट के रूप में, स्क्रीन रीडर के लिए: मंज़िलें, कमरे, दरवाज़े, खिड़कियाँ और फ़र्नीचर",
  title: "घर का सारांश",
  intro: "“{house}” टेक्स्ट के रूप में: हर मंज़िल, उसके कमरे, उनके दरवाज़े और खिड़कियाँ, और उनमें रखा फ़र्नीचर।",
  untitled: "बिना नाम का घर",
  overview: "एक नज़र में",
  footprint: "घर का क्षेत्र",
  footprintL: "L आकार का, {area} ({size} के भीतर)",
  storeys: "मंज़िलें",
  rooms: "कमरे",
  doors: "दरवाज़े",
  windows: "खिड़कियाँ",
  furniture: "फ़र्नीचर",
  size: "आकार",
  roomNumber: "कमरा {number}",
  sizeAndArea: "{size}, {area}",
  itemCount: "{item} × {count}",
  noFurniture: "कोई फ़र्नीचर नहीं।",
  elsewhere: "इस मंज़िल पर कहीं और",
  outside: "बाहर",
  emptyStorey: "इस मंज़िल पर अभी कुछ नहीं है।",
  noRooms: "इस मंज़िल पर कोई कमरा नहीं मिला।",
};
