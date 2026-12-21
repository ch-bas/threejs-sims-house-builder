<p align="center"><b>English</b> · <a href="README.de.md">Deutsch</a> · <a href="README.tr.md">Türkçe</a> · <a href="README.fr.md">Français</a> · <a href="README.zh-Hans.md">中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.id.md">Bahasa Indonesia</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.hi.md">हिन्दी</a></p>

# Three.js House Builder

[![Live Demo](https://img.shields.io/badge/demo-live-brightgreen)](https://ch-bas.github.io/threejs-sims-house-builder/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](tsconfig.json)
[![Next.js](https://img.shields.io/badge/Next.js-15-black)](https://nextjs.org)

A lightweight, open-source house builder that runs entirely in the
browser. Lay out a lot, raise walls, add floors, stairs and a roof, furnish
every room, then walk through it in first person or export the plan for print
and CAD. Play it as a game, building homes for clients who move in and rate
them, or just build your own. The app speaks ten languages.

Built with Next.js 15, React 18, raw Three.js and Tailwind CSS. No backend and
no account: your house is saved in your browser, and you share it by sending a
link.

**[Open the app](https://ch-bas.github.io/threejs-sims-house-builder/)**

![The editor in 3D: a furnished two-storey house at golden hour with the walls cut away, and a garden with a patio, deck, pond and pool](docs/images/editor-3d.png)

| | |
|---|---|
| ![The house at night with the lamps lit and residents walking through the kitchen and living room](docs/images/night.png) | ![Walking through the house in first person, across the living room to the garden doors](docs/images/explore.png) |
| ![The 2D plan of the ground floor with rooms, door swings, stairs, furniture and garden surfaces](docs/images/plan-2d.png) | ![The same house on a phone, with the touch dock and the catalogue strip](docs/images/phone.png) |

## Features

- **Game or Home builder**: choose at the start and switch in the house
  menu; each mode keeps its own house.
- **Architect career**: clients bring commissions with a budget, a lot and
  wishes; on move-in day the household lives a day in the house and rates it
  from one to three stars. Fees and reputation open new lots, catalogue pieces
  and storeys, and a daily brief gives everyone the same client each day.
- **Ten languages**: English, German, Turkish, French, Simplified Chinese,
  Japanese, Indonesian, Spanish, Brazilian Portuguese and Hindi, with each
  language's number, date and money formats.
- **A real building**: up to four floors, each with its own height, straight,
  winder, L- and U-shaped stairs with a landing that cut their own stairwells,
  a rectangular or L-shaped plan, and a flat, gable or hipped roof with
  dormers.
- **Walls and openings**: exterior and drawn interior walls (including half
  walls), doors and windows that cut through them, per-wall paint and
  procedural floor and wall patterns.
- **181 furniture items** in 12 categories, plus your own 3D models (GLB),
  ready-made and your own furniture sets, themes, room templates and a budget
  you can make strict.
- **Editing in 3D and on the 2D plan**: drag with snapping, multi-select,
  groups, align and distribute, copy and paste, locks, text notes on the plan,
  and undo/redo for everything. Trace each storey over its own floor plan
  image.
- **A street around the house**: a sloped site, party-wall neighbours, a
  seeded row of houses and a recessed entrance.
- **Walkthrough**: walk the house in first person, up the stairs and out onto
  the street, with a thumb stick on touch screens. Animated people and walkers
  share the house: they cook, eat at the table, sleep and step out into the
  garden.
- **Light and weather**: a continuous time of day with sun shadows, a night sky
  and lamps, plus rain and snow. Wi-Fi and CCTV coverage overlays.
- **Saving and sharing**: autosave, a saved-house library, share links and QR
  codes (for sharing or opening straight in AR on a phone), automatic restore
  points, and backups that can add to or replace what the browser holds.
- **Garden**: patios, gravel, decks and lawns, fences round the whole lot,
  pools, ponds and planting.
- **Export**: JSON, inventory CSV, a room-by-room materials estimate and
  shopping list, PNG, GLB, USDZ, SVG and DXF plans, print to scale, and View
  in AR on iPhone, iPad and Android (WebXR).
- **Phones and tablets**: a docked touch HUD and a bottom-sheet item editor.

## Documentation

The [wiki](https://github.com/ch-bas/threejs-sims-house-builder/wiki) is the
user guide:
[Getting started](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Getting-started),
[Building the house](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Building-the-house),
[Furnishing](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Furnishing),
[Floors and stairs](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Floors-and-stairs),
[The 2D plan](https://github.com/ch-bas/threejs-sims-house-builder/wiki/The-2D-plan),
[Walkthrough](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Walkthrough),
[Phones and tablets](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Phones-and-tablets),
[Saving, sharing and history](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Saving-sharing-and-history),
[Export and print](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Export-and-print),
[Keyboard shortcuts](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Keyboard-shortcuts) and
[FAQ and troubleshooting](https://github.com/ch-bas/threejs-sims-house-builder/wiki/FAQ-and-troubleshooting).

For contributors, the wiki explains the
[Architecture](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Architecture),
[Rendering](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Rendering),
[Data safety](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Data-safety),
[Development and testing](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Development-and-testing) and
[Releasing](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Releasing).
Two references live in the repo because they change with the code:

- [docs/architecture.md](docs/architecture.md): the module layout, file by file.
- [docs/design-notes.md](docs/design-notes.md): why things are built the way
  they are, and the known limitations.

What each release added is in the [changelog](CHANGELOG.md).

## Run it

You need Node.js 22.22.2 or newer on Node 22, 24.15 or newer on Node 24, or Node 26 and later (see `.nvmrc`).

```bash
npm install
npm run dev          # http://localhost:3000, or 3001 when 3000 is taken
```

The app is a static export (`output: 'export'`), so a production build is a
folder of plain files in `out/`. `next start` can't serve it; use any static
file server:

```bash
npm run build
npm start # serves out/ at http://localhost:3000
```

`GITHUB_PAGES=true npm run build` builds for the GitHub Pages base path
(`/threejs-sims-house-builder/`) instead, which a server at the root can't
serve.

## Contributing

```bash
npm run typecheck                  # tsc --noEmit
npm run lint -- --max-warnings=0   # ESLint, as CI runs it
npm run test                       # the Vitest unit suite
```

CI runs all three on every pull request, and `main` only takes changes through
a pull request that passes them. To add a furniture item, add its catalogue
entry in `components/room-organizer/lib/constants.ts` and a mesh builder in
`components/room-organizer/three/builders/`, registered in
`three/furniture-builders.ts`. [CONTRIBUTING.md](CONTRIBUTING.md) has the rest.

## Module layout

Moved to [docs/architecture.md](docs/architecture.md).

## Design notes

Moved to [docs/design-notes.md](docs/design-notes.md).

## Privacy

The live site counts visits anonymously with [GoatCounter](https://www.goatcounter.com/),
sent by the app itself: no third-party script, no cookies set or sent, and
nothing stored to recognise you.

- **Counted:** one page view per visit, as `/` or, for a share link, `/tour`;
  the referring site (its domain only, never the page); the screen width; and a few
  actions at most once per visit each: EXPLORE started, a photo taken, AR
  opened or a USDZ saved, a backup saved, a share link made, a template
  loaded.
- **Never counted:** your house, its name or contents, the page address or the
  share link itself (a share link carries the whole house), local development,
  automated browsers, browsers that send Do Not Track or Global Privacy
  Control, and anything while offline (nothing is queued or retried).
- **To turn it off:** untick **Anonymous usage count** in Storage & backup. The
  choice is kept on this device and stops the count at once.

## License

[MIT](LICENSE)

People: Microsoft Rocketbox avatars (MIT License, Copyright (c) 2020 Microsoft), converted with [rocketbox-threejs](https://github.com/ch-bas/rocketbox-threejs). This project is not affiliated with Microsoft.

### Third-party assets

The deployed site lists, with their licence texts, the production
dependency tree, the packages Next.js bundles into the browser from its own
copies (its React build and the libraries in its polyfills), and the assets
below, in
[`third-party-licenses.txt`](https://ch-bas.github.io/threejs-sims-house-builder/third-party-licenses.txt),
written at build time by `scripts/third-party-notices.mjs`.

- `components/room-organizer/assets/people-rb.glb` and `people-rb-more.glb` —
  the people, eight avatars (Female_Adult_01, Male_Adult_01, Female_Adult_11, Male_Adult_04, Business_Female_01, Male_Adult_03, Business_Female_02 and Male_Adult_09) and their animations from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox),
  MIT License, Copyright (c) 2020 Microsoft
  ([notice](scripts/licenses/microsoft-rocketbox.txt)). Details in
  [`assets/README.md`](components/room-organizer/assets/README.md).
- `app/fonts/` — the [Sora](https://github.com/sora-xor/sora-font) and
  [Nunito](https://github.com/googlefonts/nunito) typefaces, SIL Open Font
  License 1.1 ([Sora](app/fonts/Sora-OFL.txt), [Nunito](app/fonts/Nunito-OFL.txt)).
  They are committed, so the build needs no network.
