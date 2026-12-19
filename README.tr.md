<p align="center"><a href="README.md">English</a> · <a href="README.de.md">Deutsch</a> · <b>Türkçe</b> · <a href="README.fr.md">Français</a> · <a href="README.zh-Hans.md">中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.id.md">Bahasa Indonesia</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.hi.md">हिन्दी</a></p>

<!-- readme:title -->
# Three.js Ev İnşa Aracı

[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://ch-bas.github.io/threejs-sims-house-builder/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](tsconfig.json)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)

<!-- readme:note -->
> Bu metin [İngilizce README](README.md) dosyasının çevirisidir. İkisi arasında fark olduğunda İngilizce README geçerlidir.

<!-- readme:intro -->
Tamamen tarayıcıda çalışan, hafif ve açık kaynaklı bir ev inşa aracı. Arsanızı düzenleyin, duvarları örün, katlar, merdivenler ve çatı ekleyin, her odayı döşeyin; sonra evin içinde birinci şahıs gözüyle dolaşın ya da planı baskı ve CAD için dışa aktarın. İsterseniz oyun olarak oynayın ve taşınıp evlerini puanlayan müşteriler için evler inşa edin, isterseniz yalnızca kendi evinizi kurun.

Sunucu yok, hesap yok: eviniz tarayıcınızda kaydedilir, paylaşmak için bir bağlantı göndermeniz yeterli. Uygulama, Türkçe de dahil on dilde kullanılabilir.

**[Uygulamayı açın](https://ch-bas.github.io/threejs-sims-house-builder/)**

![3D düzenleyici: altın saatte, duvarları kesit görünümünde, döşenmiş iki katlı bir ev ve taş döşemeli, ahşap teraslı, gölet ve havuzlu bir bahçe](docs/images/editor-3d.png)

| | |
|---|---|
| ![Gece, lambaları yanan ev; sakinler mutfakta ve oturma odasında dolaşıyor](docs/images/night.png) | ![Evin içinde birinci şahıs gözüyle oturma odasını geçip bahçe kapılarına doğru yürüyüş](docs/images/explore.png) |
| ![Zemin katın 2D planı: odalar, kapı açılma yönleri, merdivenler, mobilyalar ve bahçe yüzeyleri](docs/images/plan-2d.png) | ![Aynı ev telefonda, dokunmatik araç çubuğu ve katalog şeridiyle](docs/images/phone.png) |

<!-- readme:features -->
## Özellikler

- **Oyun ya da ev inşası**: Taşınıp bir gün yaşayan ve evlerini puanlayan müşteriler için evler inşa edin ya da yalnızca kendi evinizi kurun.
- **Gerçek bir bina**: en fazla dört kat, merdivenler, dikdörtgen ya da L biçimli bir plan ve düz, beşik ya da kırma çatı.
- **Döşeme**: geniş bir mobilya ve dekorasyon kataloğu, kendi mobilyalarınız, temalar ve oda şablonları.
- **3D ve 2D**: 3D'de ya da 2D planda düzenleyin; hizalama, çoklu seçim ve her adımı geri alma imkânıyla.
- **Keşfet**: Sakinler yemek pişirip yerken, uyurken ve bahçeye çıkarken evin içinde birinci şahıs gözüyle dolaşın.
- **Işık ve hava**: güneş gölgeleriyle günün saati, gece gökyüzü ve lambalar, yağmur ve kar.
- **Kaydetme ve paylaşma**: otomatik kayıt, kayıtlı düzenler, paylaşım bağlantıları, geri yükleme noktaları ve yedekler.
- **Dışa aktarma**: PNG görselleri, GLB modelleri, SVG ve DXF planları, ölçekli baskı ve telefonlarda AR.

<!-- readme:run -->
## Çalıştırma

Node 22'de Node.js 22.22.2 ya da daha yeni, Node 24'te 24.15 ya da daha yeni veya Node 26 ve üzeri bir sürüm gerekir.

```bash
npm install
npm run dev
```

Üretim derlemesi, `out/` klasöründeki statik dosyalardan oluşur:

```bash
npm run build
npm start
```

<!-- readme:docs -->
## Belgeler

Kullanım kılavuzu [wiki](https://github.com/ch-bas/threejs-sims-house-builder/wiki) sayfalarındadır (İngilizce). Her sürümün getirdikleri [değişiklik günlüğünde](CHANGELOG.md) yer alır. Katkıda bulunmak isteyenler modül yapısını [docs/architecture.md](docs/architecture.md) dosyasında, geri kalanını da [CONTRIBUTING.md](CONTRIBUTING.md) dosyasında bulabilir.

<!-- readme:privacy -->
## Gizlilik

Canlı site, ziyaretleri [GoatCounter](https://www.goatcounter.com/) ile anonim olarak sayar: çerez yok, sizi tanıyan hiçbir şey yok; eviniz ya da paylaşım bağlantınız asla gönderilmez. Kapatmak için **Depolama ve yedek** bölümünde **Anonim kullanım sayımı** seçeneğinin işaretini kaldırın.

<!-- readme:license -->
## Lisans

[MIT](LICENSE). Üçüncü taraf lisansları [third-party-licenses.txt](https://ch-bas.github.io/threejs-sims-house-builder/third-party-licenses.txt) dosyasında listelenir.

İnsanlar: Microsoft Rocketbox avatarları (MIT Lisansı, Copyright (c) 2020 Microsoft), [rocketbox-threejs](https://github.com/ch-bas/rocketbox-threejs) ile dönüştürüldü. Bu projenin Microsoft ile bir bağlantısı yoktur.
