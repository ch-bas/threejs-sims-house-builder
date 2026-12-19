<p align="center"><a href="README.md">English</a> · <b>Deutsch</b> · <a href="README.tr.md">Türkçe</a> · <a href="README.fr.md">Français</a> · <a href="README.zh-Hans.md">中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.id.md">Bahasa Indonesia</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.hi.md">हिन्दी</a></p>

<!-- readme:title -->
# Three.js Hausplaner

[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://ch-bas.github.io/threejs-sims-house-builder/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](tsconfig.json)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)

<!-- readme:note -->
> Dies ist eine Übersetzung des [englischen README](README.md). Weichen die beiden voneinander ab, gilt das englische README.

<!-- readme:intro -->
Ein schlanker Open-Source-Hausplaner, der komplett im Browser läuft. Steck ein Grundstück ab, zieh Wände hoch, füge Etagen, Treppen und ein Dach hinzu, richte jeden Raum ein und geh dann in der Ich-Perspektive hindurch oder exportiere den Grundriss für Druck und CAD. Nutz es als Spiel und bau Häuser für Kundschaft, die einzieht und sie bewertet, oder bau einfach dein eigenes.

Kein Server und kein Konto: Dein Haus wird in deinem Browser gespeichert, und du teilst es, indem du einen Link verschickst. Die App spricht zehn Sprachen, darunter Deutsch.

**[App öffnen](https://ch-bas.github.io/threejs-sims-house-builder/)**

![Der Editor in 3D: ein eingerichtetes Haus mit zwei Etagen in der goldenen Stunde, die Wände aufgeschnitten, dazu ein Garten mit Terrasse, Holzdeck, Teich und Pool](docs/images/editor-3d.png)

| | |
|---|---|
| ![Das Haus bei Nacht mit brennenden Lampen und Bewohnern, die durch Küche und Wohnzimmer gehen](docs/images/night.png) | ![Rundgang in der Ich-Perspektive: durchs Wohnzimmer zu den Gartentüren](docs/images/explore.png) |
| ![Der 2D-Grundriss des Erdgeschosses mit Räumen, Türaufschlägen, Treppe, Möbeln und Gartenflächen](docs/images/plan-2d.png) | ![Dasselbe Haus auf einem Smartphone, mit Touch-Leiste und Katalogleiste](docs/images/phone.png) |

<!-- readme:features -->
## Funktionen

- **Spiel oder Hausplaner**: Bau Häuser für Kundschaft, die einzieht, einen Tag darin lebt und sie bewertet, oder bau einfach dein eigenes.
- **Ein echtes Gebäude**: bis zu vier Etagen, Treppen, ein rechteckiger oder L-förmiger Grundriss und ein Flach-, Sattel- oder Walmdach.
- **Einrichten**: ein großer Katalog mit Möbeln und Deko, eigene Möbel, Themen und Raumvorlagen.
- **3D und 2D**: Bearbeite in 3D oder auf dem 2D-Grundriss, mit Einrasten und Mehrfachauswahl, und alles lässt sich rückgängig machen.
- **Rundgang**: Geh in der Ich-Perspektive durchs Haus, während die Bewohner kochen, essen, schlafen und in den Garten hinausgehen.
- **Licht und Wetter**: Tageszeit mit Sonnenschatten, Nachthimmel und Lampen, Regen und Schnee.
- **Speichern und Teilen**: Autospeichern, eine Bibliothek für deine Häuser, Links zum Teilen, Wiederherstellungspunkte und Sicherungen.
- **Export**: PNG-Bilder, GLB-Modelle, Grundrisse als SVG und DXF, maßstabsgetreuer Druck und AR auf Smartphones.

<!-- readme:run -->
## Selbst starten

Du brauchst Node.js 22.22.2 oder neuer auf Node 22, 24.15 oder neuer auf Node 24 oder Node 26 und neuer.

```bash
npm install
npm run dev
```

Ein Produktions-Build ist ein Ordner mit statischen Dateien in `out/`:

```bash
npm run build
npm start
```

<!-- readme:docs -->
## Dokumentation

Die Anleitung steht im [Wiki](https://github.com/ch-bas/threejs-sims-house-builder/wiki) (auf Englisch). Was jede Version neu gebracht hat, steht im [Changelog](CHANGELOG.md). Wer mitentwickeln möchte, findet den Aufbau der Module in [docs/architecture.md](docs/architecture.md) und alles Weitere in [CONTRIBUTING.md](CONTRIBUTING.md).

<!-- readme:privacy -->
## Datenschutz

Die Live-Seite zählt Besuche anonym mit [GoatCounter](https://www.goatcounter.com/): keine Cookies, nichts, woran man dich wiedererkennt, und niemals dein Haus oder deinen Link zum Teilen. Zum Abschalten entferne unter **Speicher & Sicherung** das Häkchen bei **Anonyme Nutzungszählung**.

<!-- readme:license -->
## Lizenz

[MIT](LICENSE). Die Lizenzen von Drittanbietern sind in [third-party-licenses.txt](https://ch-bas.github.io/threejs-sims-house-builder/third-party-licenses.txt) aufgeführt.

Personen: Avatare aus Microsoft Rocketbox (MIT-Lizenz, Copyright (c) 2020 Microsoft), konvertiert mit [rocketbox-threejs](https://github.com/ch-bas/rocketbox-threejs). Dieses Projekt steht in keiner Verbindung zu Microsoft.
