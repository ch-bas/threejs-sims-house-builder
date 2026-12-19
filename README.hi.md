<p align="center"><a href="README.md">English</a> · <a href="README.de.md">Deutsch</a> · <a href="README.tr.md">Türkçe</a> · <a href="README.fr.md">Français</a> · <a href="README.zh-Hans.md">中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.id.md">Bahasa Indonesia</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <b>हिन्दी</b></p>

<!-- readme:title -->
# Three.js घर निर्माता

[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://ch-bas.github.io/threejs-sims-house-builder/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](tsconfig.json)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)

<!-- readme:note -->
> यह [अंग्रेज़ी README](README.md) का अनुवाद है। अगर दोनों में कोई अंतर हो, तो अंग्रेज़ी README ही मान्य होगा।

<!-- readme:intro -->
एक हल्का, ओपन-सोर्स घर निर्माता जो पूरी तरह ब्राउज़र में चलता है। प्लॉट तय करें, दीवारें खड़ी करें, मंज़िलें, सीढ़ियाँ और छत जोड़ें, हर कमरे को सजाएँ, फिर अपनी नज़र से उसमें घूमें या नक्शे को प्रिंट और CAD के लिए एक्सपोर्ट करें। इसे गेम की तरह खेलें, जिसमें आप ग्राहकों के लिए घर बनाते हैं और वे उनमें आकर रहते हैं और रेटिंग देते हैं, या बस अपना घर बनाएँ।

न कोई सर्वर, न कोई खाता: आपका घर आपके ब्राउज़र में सहेजा जाता है, और उसे शेयर करने के लिए बस एक लिंक भेजें। ऐप दस भाषाओं में उपलब्ध है, जिनमें हिन्दी भी शामिल है।

**[ऐप खोलें](https://ch-bas.github.io/threejs-sims-house-builder/)**

![3D में एडिटर: सुनहरी शाम में सजा हुआ दो मंज़िला घर, दीवारें कटी हुई, और आँगन, डेक, तालाब और पूल वाला बगीचा](docs/images/editor-3d.png)

| | |
|---|---|
| ![रात में घर, लैंप जले हुए और निवासी रसोई और बैठक से गुज़रते हुए](docs/images/night.png) | ![अपनी नज़र से घर में घूमते हुए, बैठक से होकर बगीचे के दरवाज़ों तक](docs/images/explore.png) |
| ![भूतल का 2D नक्शा: कमरे, दरवाज़ों के खुलने की दिशा, सीढ़ियाँ, फ़र्नीचर और बगीचे की सतहें](docs/images/plan-2d.png) | ![वही घर फ़ोन पर, टच डॉक और कैटलॉग की पट्टी के साथ](docs/images/phone.png) |

<!-- readme:features -->
## सुविधाएँ

- **गेम या घर निर्माता**: ग्राहकों के लिए घर बनाएँ जो उनमें आकर एक दिन बिताते हैं और रेटिंग देते हैं, या बस अपना घर बनाएँ।
- **असली इमारत**: चार मंज़िलों तक, सीढ़ियाँ, आयताकार या L आकार का नक्शा, और सपाट, दो ढलान वाली या चार ढलान वाली छत।
- **कमरे सजाएँ**: फ़र्नीचर और सजावट का बड़ा कैटलॉग, आपका अपना फ़र्नीचर, थीम और कमरों के टेम्पलेट।
- **3D और 2D**: 3D में या 2D नक्शे पर बदलाव करें; स्नैपिंग, कई चीज़ें एक साथ चुनना, और हर बदलाव पूर्ववत किया जा सकता है।
- **घूमें**: अपनी नज़र से घर में चलें-फिरें, और इस बीच निवासी खाना बनाते, खाते, सोते और बगीचे में जाते हैं।
- **रोशनी और मौसम**: दिन का समय और धूप की छाया, रात का आसमान और लैंप, बारिश और बर्फ़।
- **सहेजना और शेयर करना**: ऑटोसेव, घरों की लाइब्रेरी, शेयर लिंक, पुनर्स्थापना बिंदु और बैकअप।
- **एक्सपोर्ट**: PNG तस्वीरें, GLB मॉडल, SVG और DXF नक्शे, पैमाने के अनुसार प्रिंट, और फ़ोन पर AR।

<!-- readme:run -->
## चलाएँ

आपको Node 22 पर Node.js 22.22.2 या उससे नया, Node 24 पर 24.15 या उससे नया, या Node 26 या उससे नया संस्करण चाहिए।

```bash
npm install
npm run dev
```

प्रोडक्शन बिल्ड `out/` में स्टैटिक फ़ाइलों का एक फ़ोल्डर होता है:

```bash
npm run build
npm start
```

<!-- readme:docs -->
## दस्तावेज़

यूज़र गाइड [विकी](https://github.com/ch-bas/threejs-sims-house-builder/wiki) में है (अंग्रेज़ी में)। हर रिलीज़ में क्या जुड़ा, यह [चेंजलॉग](CHANGELOG.md) में है। योगदान करने वालों को मॉड्यूल की संरचना [docs/architecture.md](docs/architecture.md) में और बाकी सब [CONTRIBUTING.md](CONTRIBUTING.md) में मिलेगा।

<!-- readme:privacy -->
## निजता

लाइव साइट [GoatCounter](https://www.goatcounter.com/) से विज़िट गुमनाम रूप से गिनती है: कोई कुकी नहीं, आपको पहचानने वाली कोई चीज़ नहीं, और न ही कभी आपका घर या शेयर लिंक। इसे बंद करने के लिए **स्टोरेज और बैकअप** में **गुमनाम उपयोग गिनती** से निशान हटाएँ।

<!-- readme:license -->
## लाइसेंस

[MIT](LICENSE)। तीसरे पक्ष के लाइसेंस [third-party-licenses.txt](https://ch-bas.github.io/threejs-sims-house-builder/third-party-licenses.txt) में दिए गए हैं।

लोग: Microsoft Rocketbox के अवतार (MIT लाइसेंस, Copyright (c) 2020 Microsoft), [rocketbox-threejs](https://github.com/ch-bas/rocketbox-threejs) से रूपांतरित किए गए। यह परियोजना Microsoft से संबद्ध नहीं है।
