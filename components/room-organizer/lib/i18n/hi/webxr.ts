import type { Translation } from '../core';
import type { webxr as en } from '../en/webxr';

export const webxr: Translation<typeof en> = {
  viewItem: "यह आइटम AR में (1:1)",
  viewItemHint: "चुना गया आइटम असली आकार में, यह देखने के लिए कि वह आपके कमरे में समाता है या नहीं",
  searching: "मेज़ या फ़र्श ढूँढने के लिए अपना फ़ोन धीरे-धीरे घुमाएँ।",
  tapToPlace: "छल्ले पर रखने के लिए टैप करें।",
  placed: "इसे खिसकाने के लिए किसी दूसरी जगह टैप करें।",
  startFailed: "AR शुरू नहीं हो सका। फिर से कोशिश करें, और पूछे जाने पर कैमरे की अनुमति दें।",
  itemFailed: "इस आइटम का AR मॉडल नहीं बन सका।",
};
