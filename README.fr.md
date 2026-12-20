<p align="center"><a href="README.md">English</a> · <a href="README.de.md">Deutsch</a> · <a href="README.tr.md">Türkçe</a> · <b>Français</b> · <a href="README.zh-Hans.md">中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.id.md">Bahasa Indonesia</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.hi.md">हिन्दी</a></p>

<!-- readme:title -->
# Constructeur de maison Three.js

[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://ch-bas.github.io/threejs-sims-house-builder/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](tsconfig.json)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)

<!-- readme:note -->
> Ceci est une traduction du [README anglais](README.md). En cas de divergence, c’est le README anglais qui fait foi.

<!-- readme:intro -->
Un constructeur de maison léger et open source, qui fonctionne entièrement dans le navigateur. Tracez un terrain, montez les murs, ajoutez des étages, un escalier et un toit, meublez chaque pièce, puis parcourez la maison à la première personne ou exportez le plan pour l’impression et la CAO. Faites-en un jeu : construisez des maisons pour des clients qui s’y installent et leur donnent une note, ou construisez simplement la vôtre.

Pas de serveur, pas de compte : votre maison est enregistrée dans votre navigateur, et vous la partagez en envoyant un lien. L’application parle dix langues, dont celle-ci.

**[Ouvrir l’application](https://ch-bas.github.io/threejs-sims-house-builder/)**

![L’éditeur en 3D : une maison meublée de deux niveaux à l’heure dorée, en vue en coupe, et un jardin avec dallage, terrasse en bois, bassin et piscine](docs/images/editor-3d.png)

| | |
|---|---|
| ![La maison la nuit, lampes allumées, avec des habitants qui traversent la cuisine et le salon](docs/images/night.png) | ![La visite de la maison à la première personne, à travers le salon jusqu’aux portes du jardin](docs/images/explore.png) |
| ![Le plan 2D du rez-de-chaussée avec les pièces, le débattement des portes, l’escalier, les meubles et les surfaces du jardin](docs/images/plan-2d.png) | ![La même maison sur un téléphone, avec la barre tactile et le bandeau du catalogue](docs/images/phone.png) |

<!-- readme:features -->
## Fonctionnalités

- **Jeu ou construction libre** : construisez des maisons pour des clients qui emménagent, y vivent une journée et les notent, ou construisez simplement la vôtre.
- **Un vrai bâtiment** : jusqu’à quatre étages, des escaliers, un plan rectangulaire ou en L, et un toit plat, à deux pans ou à quatre pans.
- **Aménagement** : un grand catalogue de meubles et de décoration, vos propres meubles, des thèmes et des modèles de pièces.
- **3D et 2D** : modifiez en 3D ou sur le plan 2D, avec aimantation et sélection multiple, et tout s’annule.
- **Visite** : parcourez la maison à la première personne pendant que ses habitants cuisinent, mangent, dorment et sortent au jardin.
- **Lumière et météo** : l’heure de la journée avec les ombres du soleil, un ciel nocturne et des lampes, la pluie et la neige.
- **Enregistrement et partage** : enregistrement automatique, bibliothèque de maisons, liens de partage, points de restauration et sauvegardes.
- **Export** : images PNG, modèles GLB, plans SVG et DXF, impression à l’échelle et RA sur téléphone.

<!-- readme:run -->
## Lancer le projet

Il vous faut Node.js 22.22.2 ou une version plus récente sur Node 22, 24.15 ou plus récent sur Node 24, ou Node 26 et au-delà.

```bash
npm install
npm run dev
```

Le build de production est un dossier de fichiers statiques, dans `out/` :

```bash
npm run build
npm start
```

<!-- readme:docs -->
## Documentation

Le guide d’utilisation se trouve dans le [wiki](https://github.com/ch-bas/threejs-sims-house-builder/wiki) (en anglais). Les nouveautés de chaque version sont dans le [journal des modifications](CHANGELOG.md). Les contributeurs trouveront l’organisation des modules dans [docs/architecture.md](docs/architecture.md) et tout le reste dans [CONTRIBUTING.md](CONTRIBUTING.md).

<!-- readme:privacy -->
## Confidentialité

Le site en ligne compte les visites de façon anonyme avec [GoatCounter](https://www.goatcounter.com/) : aucun cookie, rien qui vous identifie, et jamais votre maison ni le lien de partage. Pour désactiver ce comptage, décochez **Comptage d’usage anonyme** dans **Stockage et sauvegarde**.

<!-- readme:license -->
## Licence

[MIT](LICENSE). Les licences des composants tiers sont listées dans [third-party-licenses.txt](https://ch-bas.github.io/threejs-sims-house-builder/third-party-licenses.txt).

Personnages : avatars Microsoft Rocketbox (licence MIT, Copyright (c) 2020 Microsoft), convertis avec [rocketbox-threejs](https://github.com/ch-bas/rocketbox-threejs). Ce projet n’est pas affilié à Microsoft.
