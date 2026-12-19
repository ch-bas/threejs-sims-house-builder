<p align="center"><a href="README.md">English</a> · <a href="README.de.md">Deutsch</a> · <a href="README.tr.md">Türkçe</a> · <a href="README.fr.md">Français</a> · <a href="README.zh-Hans.md">中文</a> · <a href="README.ja.md">日本語</a> · <b>Bahasa Indonesia</b> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.hi.md">हिन्दी</a></p>

<!-- readme:title -->
# Pembuat Rumah Three.js

[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://ch-bas.github.io/threejs-sims-house-builder/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](tsconfig.json)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)

<!-- readme:note -->
> Ini adalah terjemahan dari [README bahasa Inggris](README.md). Jika keduanya berbeda, yang berlaku adalah README bahasa Inggris.

<!-- readme:intro -->
Pembuat rumah sumber terbuka yang ringan dan sepenuhnya berjalan di browser. Tata lahan, dirikan dinding, tambahkan lantai, tangga, dan atap, isi setiap ruangan dengan perabot, lalu jelajahi rumah dari sudut pandang orang pertama atau ekspor denahnya untuk dicetak dan untuk CAD. Mainkan mode permainan: bangun rumah bagi klien yang pindah ke sana lalu menilainya, atau bangun saja rumah Anda sendiri.

Tanpa backend dan tanpa akun: rumah Anda disimpan di browser, dan Anda membagikannya cukup dengan mengirim tautan. Aplikasi ini tersedia dalam sepuluh bahasa, termasuk bahasa Indonesia.

**[Buka aplikasi](https://ch-bas.github.io/threejs-sims-house-builder/)**

![Editor dalam 3D: rumah dua lantai berperabot saat matahari terbenam dengan dinding terpotong, serta taman dengan teras, dek, kolam taman, dan kolam renang](docs/images/editor-3d.png)

| | |
|---|---|
| ![Rumah pada malam hari dengan lampu menyala dan penghuni berjalan melewati dapur dan ruang keluarga](docs/images/night.png) | ![Menjelajahi rumah dari sudut pandang orang pertama, melintasi ruang keluarga menuju pintu taman](docs/images/explore.png) |
| ![Denah 2D lantai dasar dengan ruangan, ayunan pintu, tangga, perabot, dan permukaan taman](docs/images/plan-2d.png) | ![Rumah yang sama di ponsel, dengan dok sentuh dan bilah katalog](docs/images/phone.png) |

<!-- readme:features -->
## Fitur

- **Permainan atau pembangun rumah**: bangun rumah untuk klien yang pindah ke sana, menjalani satu hari, lalu memberi nilai, atau cukup bangun rumah Anda sendiri.
- **Bangunan sungguhan**: hingga empat lantai, tangga, denah persegi panjang atau bentuk L, serta atap datar, pelana, atau perisai.
- **Perabot**: katalog besar berisi perabot dan dekorasi, perabot buatan Anda sendiri, tema, dan templat ruangan.
- **3D dan 2D**: sunting dalam 3D atau di denah 2D, dengan jepret, pilih beberapa sekaligus, dan semua langkah dapat diurungkan.
- **Jelajahi**: telusuri rumah dari sudut pandang orang pertama sementara penghuninya memasak, makan, tidur, dan keluar ke taman.
- **Cahaya dan cuaca**: waktu dalam sehari dengan bayangan matahari, langit malam dan lampu, hujan dan salju.
- **Simpan dan bagikan**: simpan otomatis, pustaka rumah, tautan berbagi, titik pemulihan, dan cadangan.
- **Ekspor**: gambar PNG, model 3D GLB, denah SVG dan DXF, cetak sesuai skala, dan AR di ponsel.

<!-- readme:run -->
## Cara menjalankan

Anda memerlukan Node.js 22.22.2 atau yang lebih baru di Node 22, 24.15 atau yang lebih baru di Node 24, atau Node 26 dan yang lebih baru.

```bash
npm install
npm run dev
```

Build produksi berupa folder berisi file statis di `out/`:

```bash
npm run build
npm start
```

<!-- readme:docs -->
## Dokumentasi

Panduan pengguna ada di [wiki](https://github.com/ch-bas/threejs-sims-house-builder/wiki) (dalam bahasa Inggris). Apa saja yang ditambahkan setiap rilis tercatat di [log perubahan](CHANGELOG.md). Kontributor dapat menemukan susunan modul di [docs/architecture.md](docs/architecture.md) dan selebihnya di [CONTRIBUTING.md](CONTRIBUTING.md).

<!-- readme:privacy -->
## Privasi

Situs publik menghitung kunjungan secara anonim dengan [GoatCounter](https://www.goatcounter.com/): tanpa cookie, tanpa apa pun yang dapat mengenali Anda, dan tidak pernah menyertakan rumah Anda atau tautan berbaginya. Untuk menonaktifkannya, hapus centang **Penghitungan penggunaan anonim** di **Penyimpanan & cadangan**.

<!-- readme:license -->
## Lisensi

[MIT](LICENSE). Lisensi pihak ketiga tercantum di [third-party-licenses.txt](https://ch-bas.github.io/threejs-sims-house-builder/third-party-licenses.txt).

Orang: avatar Microsoft Rocketbox (Lisensi MIT, Copyright (c) 2020 Microsoft), dikonversi dengan [rocketbox-threejs](https://github.com/ch-bas/rocketbox-threejs). Proyek ini tidak berafiliasi dengan Microsoft.
