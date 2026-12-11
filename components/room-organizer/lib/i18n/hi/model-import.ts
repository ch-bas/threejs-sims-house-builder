/** फ़र्नीचर के रूप में आयात किए गए 3D मॉडल (#1179)। */
import { type MessageParams, type Translation, plural } from '../core';
import type { modelImport as en } from '../en/model-import';

const n = (p: MessageParams, key = 'count'): number => Number(p[key] ?? 0);

export const modelImport: Translation<typeof en> = {
  importButton: "3D मॉडल आयात करें",
  reading: "मॉडल पढ़ा जा रहा है…",
  hint: "{size} MB तक की GLB फ़ाइल। यह मेरे फ़र्नीचर में जुड़ती है और किसी भी सामान की तरह रखी जाती है।",
  formTitle: "3D मॉडल से नया फ़र्नीचर",
  keepProportions: "अनुपात बनाए रखें",
  ownSize: "मॉडल का अपना नाप: {size} × {height}।",
  pieceShape: "3D मॉडल",
  notGlb: "यह फ़ाइल GLB मॉडल नहीं है। इसे बाइनरी glTF (.glb) के रूप में एक्सपोर्ट करें और फिर से कोशिश करें।",
  tooLarge: "यह मॉडल {size} MB से बड़ा है।",
  externalFiles: "इस मॉडल को साथ में दूसरी फ़ाइलें चाहिए। इसे ऐसी एक GLB के रूप में एक्सपोर्ट करें जिसमें सब कुछ हो।",
  unsupported: "यह मॉडल कुछ ऐसा इस्तेमाल करता है जिसे यह ऐप नहीं पढ़ सकता, जैसे कम्प्रेशन, रिग या WebP टेक्सचर।",
  tooManyTriangles: "इस मॉडल में {limit} से ज़्यादा त्रिभुज हैं। इसे सरल बनाएँ और फिर से कोशिश करें।",
  textureTooLarge: "मॉडल का एक टेक्सचर किसी एक ओर {size} पिक्सेल से बड़ा है।",
  tooManyTextures: "इस मॉडल में {limit} से ज़्यादा टेक्सचर हैं।",
  noGeometry: "इस मॉडल में बनाने के लिए कुछ नहीं है।",
  unreadable: "यह मॉडल पढ़ा नहीं जा सका।",
  notKept: "यह ब्राउज़र मॉडल नहीं रख सका।",
  sessionOnly: "“{name}” सहेजा गया, पर यह ब्राउज़र उसका मॉडल नहीं रख सका: फिर से लोड करने के बाद यह एक बॉक्स के रूप में दिखेगा।",
  missing: (p) =>
    plural(n(p), {
      one: "इस घर में {count} आयात किया गया 3D मॉडल है जो इस डिवाइस पर नहीं है: यह एक बॉक्स के रूप में दिखता है।",
      other: "इस घर में {count} आयात किए गए 3D मॉडल हैं जो इस डिवाइस पर नहीं हैं: ये बॉक्स के रूप में दिखते हैं।",
    }),
};
