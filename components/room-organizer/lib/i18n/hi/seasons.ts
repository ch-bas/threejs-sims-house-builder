import type { Translation } from '../core';
import type { seasons as en } from '../en/seasons';

export const seasons: Translation<typeof en> = {
  spring: "वसंत",
  summer: "गर्मी",
  autumn: "पतझड़",
  winter: "सर्दी",
  fromSite: "मौसम: {season} (स्थल की तारीख)",
  fromToday: "मौसम: {season} (इस डिवाइस पर आज की तारीख; स्थल तय करने से यह बदल जाता है)",
  none: "कोई मौसम नहीं: हमेशा गर्मी। स्थल तय करें, या मौसम को आज की तारीख के अनुसार चलने दें।",
  followToday: "मौसम आज की तारीख के अनुसार चलें",
  tenantGarden: "बगीचा",
  choreWater: "बगीचे को पानी दे रहे हैं",
  choreHarvest: "सब्ज़ियाँ तोड़ रहे हैं",
  choreCook: "फ़सल पका रहे हैं",
  choreSnowman: "स्नोमैन बना रहे हैं",
};
