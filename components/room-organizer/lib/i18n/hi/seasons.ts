import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "वसंत",
  summer: "गर्मी",
  autumn: "पतझड़",
  winter: "सर्दी",
  fromSite: "मौसम: {season} (घर की तारीख)",
  fromToday: "मौसम: {season} (आज की तारीख)",
  choreWater: "बगीचे को पानी दे रहे हैं",
  choreHarvest: "सब्ज़ियाँ तोड़ रहे हैं",
  choreCook: "फ़सल पका रहे हैं",
  choreSnowman: "स्नोमैन बना रहे हैं",
};
