# Architecture: module layout

A file-by-file map of the code. The
[Architecture](https://github.com/ch-bas/threejs-sims-house-builder/wiki/Architecture)
wiki page explains the layers and how state flows; the reasoning behind
individual decisions is in [design-notes.md](design-notes.md).

Keep this list current: a new module gets a line here in the same pull
request. `lib/docs-drift.test.ts` fails when a source file under
`components/room-organizer/`, `app/` or `scripts/`, or a root `*.config.*`
file, is missing from it, or when the furniture count here or in the README
differs from the catalogue.

```
./                                       Root config
├── next.config.mjs                      Static export; the Pages basePath when GITHUB_PAGES=true; Next's own lint pass off (CI lints); the visit count's target host (#1037)
├── eslint.config.mjs                    Flat ESLint config: next/core-web-vitals plus the project rules, type-aware for TypeScript
├── vitest.config.mts                    Vitest: node environment by default (jsdom per file), the `@/` alias, JSX transform
└── tailwind.config.ts, postcss.config.mjs
                                         Tailwind theme and the PostCSS pipeline (Tailwind, autoprefixer)
app/                                     Next.js shell
├── chunk-recovery.ts                    The stale-chunk head script (#499): error listeners and the 20 s watchdog, which a page marked data-pc-no-watchdog (the 404 page) skips
├── layout.tsx                           Root layout: metadata (title, preview, theme colour), fonts, the stale-chunk head script (chunk-recovery.ts)
├── page.tsx                             Loads the editor (client only) and prefetches the 3D engine
├── globals.css                          Tailwind layers, the design tokens and the app-wide styles
├── ambient.d.ts                         Next's ambient types for a bare `tsc`, and global stylesheet imports
├── error.tsx, global-error.tsx          Error boundaries: reload first, then offer to move the saved house aside (the reset loads on click, #584)
├── not-found.tsx                        Branded 404 (out/404.html), with a link back to the builder
├── manifest.ts                          Web app manifest (static at build time); opens .json house files in the installed app (#934)
├── fonts/                               Sora and Nunito woff2 subsets with their OFL licences (the build needs no network, #560)
│   └── fonts.ts                         Loads them with next/font/local, one call per subset; the root's font CSS variables
└── icon.svg, favicon.ico, apple-icon.png, opengraph-image.png
                                         Icons and link-preview image, served by Next under the basePath; rasters from scripts/build-icons.mjs
public/                                  icon-192.png, icon-512.png: the manifest's install icons (scripts/build-icons.mjs), copied to the site root
docs/                                    This file, the design notes, and the README screenshot
└── changelog/<lang>.md                  What's new in other languages (#1047): each version's `### Added` bullets translated, CHANGELOG.md's format, one per English bullet in its order; a version not there shows English (de.md, tr.md, fr.md, zh.md, ja.md, id.md, es.md, pt.md, hi.md)
scripts/
├── add-preloads.d.mts                   Types for add-preloads.mjs, for the TypeScript test that imports it
├── add-preloads.mjs                     Post-build: preloads app/page.tsx's editor and engine chunks from out/index.html, read from the loadable manifest (#731)
├── add-csp.mjs                          Post-build: the Content-Security-Policy meta, hashing each page's inline scripts (#445); script files narrowed to the basePath (#579); the GoatCounter origin in connect-src when NEXT_PUBLIC_GOATCOUNTER is set (#1037)
├── add-csp.d.mts                        Types of add-csp.mjs's exports, for its test
├── build-sw.mjs                         Post-build: out/sw.js, the offline service worker: precaches the page, the shell and _next/static/ with a SHA-256 per file (the extra people and everyday clips only on first fetch, still checked, #1210), hashed files cache first, the page network first; answers 'is-mine'; counts only windows under its scope; NEXT_PUBLIC_SERVICE_WORKER=off writes a worker that removes itself (#933)
├── build-sw.d.mts                       Types of build-sw.mjs's exports, for its test
├── whats-new.mjs                        Build time (next.config.mjs): the What's new card's lines, the newest release's Added lines from CHANGELOG.md, five picked across the section, cut at a word; no changelog, no card (#931); the same picks from docs/changelog/<lang>.md per language (#1047)
├── whats-new.d.mts                      Types of whats-new.mjs's exports, for its test
├── release-notes.mjs                    CI release step: the version's CHANGELOG.md section as the GitHub release body (show-me comments dropped); fails when the version has no section
├── release-notes.d.mts                  Types of release-notes.mjs's export, for its test
├── third-party-notices.mjs              Post-build: out/third-party-licenses.txt, the licences of the shipped packages and assets (#569)
├── third-party-notices.d.mts            Types of third-party-notices.mjs's exports, for its test
├── licenses/                            Licence texts for third-party-notices.mjs: the libraries inside Next's polyfills chunk (core-js, whatwg-fetch, object-assign) and Microsoft Rocketbox (the people files)
├── check-bundle.mjs                     CI: gzip sizes of the export (first-load JS, largest chunk, CSS) against bundle-budget.json (#732)
├── check-bundle.d.mts                   Types for check-bundle.mjs, for its unit test
├── bundle-budget.json                   The gzip budgets check-bundle.mjs enforces; raised with `npm run check:bundle -- --update`
├── smoke-test.mjs                       CI: the export at its basePath in headless Chrome: errors, CSP, engine start, 404 page, chunk reload (#561), offline with and without people (#933, #1210)
├── build-icons.mjs                      Renders the app/ icon rasters and the preview image from SVG (Playwright, not part of the build)
├── build-person-portraits.mjs         Renders assets/person-portraits.webp, the eight people's portraits for the person picker (#1201), from the people files (Playwright, not part of the build)
├── build-people-rocketbox.mjs           Builds assets/people-rb.glb, people-rb-more.glb, people-rb-clips.glb, people-rb-work.glb, people-rb-children.glb and the eight people-rb-sharp-<body>.glb: the people, eight Microsoft Rocketbox avatars, five in work clothes (each rig's skeleton measured, #1207) and two children on rigs of their own (#1197), and the clips, one set per skeleton (the everyday ones in the third file), and each body's sharp level (#1208), from a rocketbox-threejs release (--release, --check) or a local out/ folder (#1213)
├── people-release.mjs                   The release checks of build-people-rocketbox.mjs: SHA-256, the named entries of a zip, the files a build takes from a release's index, downloads with a time limit, temporary folders that never outlive the build (#1213)
└── people-release.d.mts                 Types of people-release.mjs's exports, for its test
components/
├── ui/                                  shadcn-style primitives
└── room-organizer/
    ├── room-organizer.tsx               Orchestrator: wires the hooks into the contexts and composes the panels
    ├── scene-effects.tsx                Renders nothing: the scene effects and the storey camera target, subscribed to the whole view and the catalogue highlight so a clock tick re-renders it alone (#148)
    ├── eyedropper-layer.tsx             Renders nothing: while a colour picker's pipette is armed, takes the next press on the scene or the plan (#1116); its own chunk, mounted after the first frame
    ├── index.ts                         Barrel export
    ├── contexts/                        React Context (eliminates prop drilling)
    │   ├── room-editor-context.tsx      Layout, actions, history, collisions, engine state
    │   ├── editor-view-context.tsx      Carries the editor view store; useViewSettings / useEditorView selectors
    │   ├── held-editor-contexts.tsx     Re-provides editor + selection frozen while hidden (the closed drawer)
    │   ├── selection-context.tsx        Selected item(s), multi-select, selectOnly()
    │   └── index.ts                    Barrel
    ├── lib/                             Pure domain code, no React/Three
    │   ├── types.ts                     RoomLayout / FloorLayout / ViewSettings / etc.
    │   ├── constants.ts                 Catalog (181 items in 12 categories) with colour variants, templates, MAX_FLOORS
    │   ├── schema.ts                    Type guards, legacy migration, caps that repair (never refuse)
    │   ├── geometry.ts                  Collision (items, keep-out, partitions), bounds, snap, auto-organize
    │   ├── collision-reason.ts          The sentence for why an item shows red (rules live in geometry.ts)
    │   ├── cutout.ts                    The L-shaped footprint's rules: why a cut is refused, and bringing every storey inside it (#727)
    │   ├── cozy-prompts.ts              Cosy prompts (#1124): ten small decorating prompts as data, each with a ready shell (room, doors and windows, partitions; no budget, no roof) built by `cozyLayout`, `layout.cozy` repair, names saved in English and shown translated
    │   ├── cozy-wishes.ts               A cosy prompt's soft ticks (#1124): career wishes (`checkWish`) for no one in particular, or item types inside the walls or in the garden; never a condition to finish
    │   ├── cozy-finished.ts             The cosy prompts finished (#1124): one validated key, never read or written in a tour, carried by backups; the photo moment the shutter offers the album for, one stay in photo mode long
    │   ├── footprint.ts                 Shared footprint primitives: rotatedHalfExtents, LOW_PROFILE_MAX_HEIGHT, clampToFootprint; the building's outline: the optional corner cut-out, footprintOutline, isInsideBuilding, clampToBuilding, shellWalls (a leaf, so walk-collision can import it)
    │   ├── html-escape.ts               escapeHtml for the blueprint and print popups and the SVG export
    │   ├── facade.ts                    The outer walls' outside finish: the facade's own pattern and colours, the inside finish for the rest; setting and clearing it (#918)
    │   ├── floor-holes.ts               The stairwell holes a floor is cut with: clamped, overlapping ones cut as the union of each stair's rectangles (#963), kept off the L's cut; 3D slab, shafts, rail and plan share them (#559)
    │   ├── floor-keep-out.ts            Per-storey keep-out: porch + stairwells cut by the floor below (#372)
    │   ├── extensions.ts                Exterior extensions (#1117): a cover's posts and frame, a balcony's wall frame, rect, fit and misfit (`shownBalconies`), railing runs, the reducer's edits, schema repair
    │   ├── grounds.ts                   Garden surfaces on the lot (#924): the fit rule (lot, house, porch steps, party-wall row), draw-gesture corners, the reducer's edits, schema repair, what is shown
    │   ├── message-lists.ts             Lists and runs of sentences in the language shown: and/or via Intl.ListFormat, other joints from messages (#1040)
    │   ├── mount-band.ts                Wall-hung decor family + an item's vertical mount band (#376)
    │   ├── canopy.ts                    Canopy items (the parasol, #1035): proportions, and only the base and pole in the way of anything lower than the canopy
    │   ├── furniture-scene.ts           Placed items + collision flags per rendered storey; furniture effect keys (#214); per-item build keys + diff (#404)
    │   ├── overlay-keys.ts              Label and Wi-Fi/vision-overlay effect keys: rebuild only when an overlay would change (#409)
    │   ├── app-version.ts               The build's version (stamped from package.json), the stored last-seen version (stamped once What's new has shown, or when there is nothing to tell), who is offered it and whether it is news (#931)
    │   ├── whats-new.ts                 What's new lines (#931): the build-stamped string read and checked; imports nothing, loaded on demand in a chunk of its own
    │   ├── whats-new-translated.ts      What's new in other languages (#1047): the stamped lines by language, shown only for the English lines' version; a chunk the card loads only outside English
    │   ├── alignment.ts                 Align/distribute pure functions
    │   ├── announce.ts                  The one screen-reader status line: `announce` (de-duped), `announceSettled` (held keys), the nudge/lock/undo wording (#929)
    │   ├── ar-view.ts                   AR view (#937): Quick Look detection (`relList.supports('ar')`), the USDZ blob (exporter loaded on the click), file name, failure wording, the AR link's image
    │   ├── ar-handoff.ts                The AR hand-off (#1177): `?ar` on a share link (a query, never in the hash), read once per page and taken out of the address bar
    │   ├── webxr-ar.ts                  AR on Android (#1119): the `immersive-ar` probe (never throws or hangs), the session's features (hit test required, DOM overlay optional), 1:50 house / 1:1 item scales, hit-pose maths (upward surfaces only, the model's front turned to the viewer) and the one item a 1:1 session shows
    │   ├── achievements.ts              19 predicate-based achievements with count progress, four of them room goals read from `houseRoomScores` (#903); `achievementsEarned` (loaded / edit)
    │   ├── first-steps.ts               The Getting started card's five steps: progress from edits like achievements (loads do none), per-step tips, the stored record (card state, a boolean per step) (#721)
    │   ├── cctv-models.ts               Real-world CCTV model specs for cameras
    │   ├── camera-tween.ts              Eased camera moves for presets, Fit, Focus and floor switches: arc round the target, reduced motion cuts (#930)
    │   ├── camera-zoom.ts               Camera-pad zoom slider ↔ orbit distance (log scale) (#167)
    │   ├── scene-insets.ts              Visible canvas region beside the HUD + camera pose that fits the house in it
    │   ├── contact-shadow.ts            What a storey's baked floor contact map shows: item patches (people and pets at the feet, #670), the walkers' sun streak and slope maths (#670), wall bands, doors and holes wiped (#754)
    │   ├── shader-warmup.ts             The first frame's hold while the first scene's shaders compile in parallel: once, with a time limit (#730)
    │   ├── render-quality.ts            Quality tiers per device class: pixel ratio, shadow map, tiles, anisotropy, scenery, settled frame (#760)
    │   ├── sharp-mode.ts                When people are sharp (#1208): photo mode, EXPLORE, never on phones, Low or the plan; apart so the first chunk carries only this
    │   ├── sharp-people.ts              Sharper people up close (#1208): when people swap to their sharp bodies (photo mode in view, EXPLORE within a few metres; never on phones or Low), with hysteresis, and when an unworn sharp body is freed
    │   ├── npc-expression.ts            The walkers' expressions (#1209): pleased after a meal or a chat, tired late at night or low on energy, unhappy when a need nothing reachable meets; how each is drawn (shapes, eyelids, smiling eyes by the face bones) and eased, at once under reduced motion; the chat's bone smile gives way to the pleased shape (`boneSmileUnder`)
    │   ├── detail-patterns.ts           Tileable grey wood, fabric and leather images for furniture (#756)
    │   ├── reduced-motion.ts            prefers-reduced-motion query and a one-off read for non-React code
    │   ├── persistence.ts               Active-layout localStorage I/O, save-failure reasons, dated recovery copies (two kept)
    │   ├── saved-house.ts               The saved house's key, raw read and download, crash flag and reload marker: what the error screens load before hydration, without the schema (#584)
    │   ├── library.ts                   Named-layout library I/O: an index of entries (name, saved-at, item and floor counts) + one blob per house; unreadable entries kept verbatim (#348); ASCII names keep their historical slot, other names get a `u_` Unicode slot (#550); a copy that would leave autosave no room is refused (#565)
    │   ├── design-options.ts            Design options (#1113): a house forked into Option A, B and C of one house id family, one key; a set is attached (`active`) only by a fork or a switch, and any other whole-house load stores the attached option and lets go (`subscribeHouseReplacedBy`), so a same-id copy is never stored over an option; attaching stamps a per-tab token, so a stale tab stores into no slot; each main save stamps whose attached copy it is beside it (`DESIGN_OPTIONS_SAVED_KEY`, `onMainSaved` in persistence), and a page load claims the saved option only on a matching stamp (`claimOnLoad`); taking another tab's open option asks; a newer build's store is read-only; a switch is committed with the main save (`commitOptionSwitch`); written like the library (restore points give way, autosave room kept, unreadable entries kept), never in a tour; backup part and add-only import
    │   ├── option-compare.ts            What two design options compare (#1113): floor area, furniture cost, items, rooms, room stars, their deltas, and one plan fit for both
    │   ├── version-history.ts           Automatic restore-point ring (coarse autosave snapshots), stable entry ids, per-house cadence by house id; kept versions (`-versions-kept`, at most 5 and 512 KB; the ring never evicts them, the open house's save does as a last resort; keep, keep the house on screen, rename, unkeep back to the ring, backup import) (#935)
    │   ├── restore-point.ts             Forced restore point before a whole-layout replacement; "untouched" = equal to INITIAL_LAYOUT
    │   ├── initial-layout.ts            INITIAL_LAYOUT / INITIAL_GROUND_FLOOR, the house every session starts from
    │   ├── ids.ts                       Collision-resistant ids; withHouseId mints a house id (#342, #479)
    │   ├── share.ts                     Share-URL encode/decode (base64url); positions rounded to mm on encode
    │   ├── share-delivery.ts            Share-link delivery: share sheet on touch, clipboard inside the tap, copy field last; the house as a file when a link leaves part of it out (#934)
    │   ├── share-qr.ts                  A house's share link as a QR code view (#1177): the link, the AR hand-off link, the SVG path, or why there is no code (too long, too large)
    │   ├── qr-code.ts                   QR encoder (#1177): byte mode, ECC M/L, versions 1–40, lowest-penalty mask, a refusal with the limit above 2953 bytes; SVG path with the quiet zone
    │   ├── tour-session.ts              The shared-link tour's page phase (touring, kept, none), read from the hash on first use (#722)
    │   ├── chunk-reload.ts              Stale-chunk detection + the one-reload-per-window guard shared with the head script
    │   ├── service-worker.ts            The offline worker's registration: production only, after the first frame; NEXT_PUBLIC_SERVICE_WORKER=off removes this site's worker and caches; a newer worker takes over once installed when this is the only tab (#933); otherwise, unless the worker says the page is already of its build (is-mine), it is offered (`updateKind`: newer; or stale when another tab updated, or the page opened under a newer worker) and `applyUpdate` saves, sends skip-waiting and reloads once on controllerchange
    │   ├── saved-by.ts                  The version that last saved the house: an older build (an offline tab) asks before it saves over a newer one's, once a session (#933)
    │   ├── dev-diagnostics.ts           `?debug` flag + allocation-free renderer.info counters
    │   ├── pasteboard.ts                Gallery of houses received via share links (quota-safe)
    │   ├── blueprint.ts                 Print-friendly 2D blueprint HTML, canvas fitted to the plan content (#377)
    │   ├── catalog-drag.ts              HTML5 drag MIME + catalogue keys, tile blocked reasons
    │   ├── catalog-variants.ts          Colour variants (#621): the entry in a picked colour, drag keys, a placed item's colours
    │   ├── catalogue-picks.ts           Favourites and recent pieces (#1116): one validated key each, toggle/push, the tiles they show
    │   ├── eyedropper.ts                The colour eyedropper (#1116): what a scene pick or a plan tap samples, and the colour the house stores for it
    │   ├── budget.ts                    Hard budget (#463e): the house's funds (#609), spend, funds left, 80 % sell-back, purchase refusal, over-budget tile reason, schema repair
    │   ├── challenge-keys.ts            Each challenge brief's message key by id (#909): lets the shown-names module name a brief's house without importing the briefs
    │   ├── challenges.ts                Challenge briefs (#909): eight lots with funds and goals read from the room scores, spend, storeys and the walkers' needs per storey; the starting house, live progress, `layout.challenge` repair, each brief's completion badge (an achievement, earned on edits only and only within the brief's terms: hard budget on, its funds, its lot)
    │   ├── safe-storage.ts              localStorage get/set/remove that never throw (#396)
    │   ├── storage-errors.ts            Classifies a storage error: quota, blocked or unknown
    │   ├── storage-meter.ts             Characters per localStorage tenant (open house, library, restore points, recovery copies, sets, settings, other sites) for the Manage meter (#615)
    │   ├── blob-sweep.ts                The clean-up of stored images and models (#1269): marks records nothing in this browser names, deletes them after 30 days with no other tab open, asked again (marks, localStorage, this tab's memory) inside the deleting transaction; one tab lock per page; what it freed, for the meter
    │   ├── backup.ts                    One-file backup of everything stored in this browser; versioned bundle, an add-only restore through the schema (#620); kept versions in a part of their own (#935)
    │   ├── backup-reminder.ts           Keeping the houses (#928): the browser's persist answer, the last backup, edit days, reminder time and switch (one small record); the backup-reminder rule over dates and its text
    │   ├── backup-file.ts               Restoring a backup file: the question, the add-only restore and the notice, for the Restore button and a dropped file (#934); the Replace restore's question, safety copy, commit and put-back (#707)
    │   ├── backup-replace.ts            Replace restore as a plan, then a commit (#707): every write and delete up front (unlisted library keys included) with exact counts, a recovery record of what it changes, a synchronous commit with plain writes that puts every key back on the first refusal; put-back plans
    │   ├── replace-recovery.ts          Where a Replace restore keeps its safety copy (#707): IndexedDB (strict durability, read back before the commit may start), never localStorage; ordered by insertion, never the clock; offered only once marked committed, uncommitted ones cleared, newest 3 kept; a memory vault for tests
    │   ├── themes.ts                    Theme definitions + applyTheme
    │   ├── modes.ts                     Which Build Tools each game mode shows (DESIGN / FURNISH)
    │   ├── hud-layout.ts                Phone-dock and sheet media queries, catalog page size, scroll cue, touch welcome tips
    │   ├── top-bar-slot.ts              The top bar's free strip between the lot badge and the pills, for the touch row
    │   ├── furniture-sets.ts            Pre-built combos + snapshot-backed set placement; free-spot search (#456)
    │   ├── custom-sets.ts               User-saved furniture sets: localStorage I/O + parser (#302)
    │   ├── custom-furniture.ts          The player's own furniture (#1110): type `custom-box` + `customShape` (box, L-shape, cylinder), plan outline, the new-piece form's reading (parseLength), the piece as a catalogue entry
    │   ├── my-furniture.ts              My furniture (#1110): the saved pieces under their own key, validated, unreadable ones kept, nothing in a tour; backup import (add-only)
    │   ├── model-import.ts              Imported 3D models as furniture (#1179): GLB checks before decoding, on import and every stored load (container read as the loader reads it: declared length = file, JSON chunk first, BIN second, no repeats; counts capped before walking, every accessor inside its buffer view inside the BIN chunk, views and used accessors no larger than the BIN chunk together, standard attributes only, one buffer, no uri, extension allow-list everywhere, no instancing/rigs/morphs/animations/lines, triangle/vertex/texture-edge/total-pixel caps (per image and sampler) from a strict PNG/JPEG header walk), the form's first size and kept proportions (loads with the form)
    │   ├── model-ref.ts                 The light half of model-import (#1179): `isModelRef`, `itemModelRef` (a piece of My furniture only), `modelRefsOf`; read by the schema, the scene and the GLB export
    │   ├── model-store.ts               Imported models' GLB bytes in their own IndexedDB under the SHA-256 of the bytes (#1179): strict write read back, session copy, hash-checked reads, nothing in a tour, deleted only by the clean-up (blob-sweep.ts)
    │   ├── clipboard.ts                 In-memory copy/paste: the selection normalised around its centroid, pasted with fresh ids (#153); or a copied room (#925)
    │   ├── copy-price.ts                What a copy is bought at (#1132): the source's own price, or its catalogue entry's when the source came free (duplicate, paste, sets, room copy, storey clone)
    │   ├── groups.ts                    Persistent group selection helpers (#154)
    │   ├── history-floor.ts             Which storey undo/redo lands on: same floor id, or the one other floor the swap changes (#578)
    │   ├── item-cycle.ts                Keyboard selection on the scene: the floor's items in plan order, Tab's next and previous, the status line (#650)
    │   ├── keymap.ts                    The one key table: the keys the shortcuts and the walker match, the sheet's rows by context, ⌘ on a Mac (#932); letters by `event.key`, places by `event.code` (walk keys, the clock's keys right of P), labels and key names in the shown language (#1043)
    │   ├── history-label.ts             What an undo or redo step did, from the two snapshots, for the toolbar's tooltips
    │   ├── surprise.ts                  Random one-shot floor populate around the kept structure (#448)
    │   ├── takeoff.ts                   Materials take-off (#1105): rooms from the walls (L and stairwell aware), net floor and wall areas per face finish (partition sides, stubs and walls off a room edge, openings off), skirting, outside walls (recessed entrance aware); priced lines with a total
    │   ├── takeoff-rates.ts             The estimate's materials, units and rates (`RoomLayout.takeoff`): defaults, the load repair and the reducer's edit, apart so the measuring stays in the lazy chunk (#1105)
    │   ├── takeoff-sheet.ts             The estimate as people read it: line labels, quantities in the shown unit, the CSV (metric) and the printed sheet (#1105)
    │   ├── shopping-list.ts             Room-by-room checklist and shopping list (#1127): grouping by zone/room, totals, plain text and the printed list
    │   ├── shopping-marks.ts            The shopping list's bought ticks and notes per house id under their own key (never the layout, never in a tour), kept a while after their item goes, and their own backup part (add-only restore) (#1127)
    │   ├── placement-ghost.ts           Placement ghost maths: footprint corners, the plan's inverse mapping (#463 d)
    │   ├── item-run.ts                  Fence, hedge and stepping-stone runs: sections along a line, end snap, corner insets, round the lot (#915)
    │   ├── sounds.ts                    Web-Audio synth for UI cues (place, remove, rotate, success, refused); owns the page's one AudioContext
    │   ├── ambience.ts                  EXPLORE ambience (#911): rain gain by weather and indoors, footsteps by distance walked, birds and crickets by the hour, door creaks and knocks by distance: the pure mappings
    │   ├── ambience-engine.ts           The ambience's Web Audio graph on the shared context: rain loop, footsteps, calls, door creak and knock; loaded on demand (#911)
    │   ├── haptics.ts                   Touch buzz beside the cues (place, wall snap, refused): coarse pointer, reduced motion, per-device switch
    │   ├── visit-count.ts               The anonymous GoatCounter count (#1037): one page view per load (`/`, or `/tour` for a share link, never the URL or hash), a few events once per visit; referrer origin only; no code, off-host, webdriver, DNT/GPC, offline or the per-device switch (held for the page even when storage can't keep it; a tour's choice stored when the tour ends) send nothing; a credential-free keepalive fetch, never sendBeacon (it sends cookies)
    │   ├── wall-edit.ts                 Moving drawn walls: slide, end moves, corners that follow, what rides along (#718), what goes when a wall does (#740)
    │   ├── half-walls.ts                Half walls (#1178): the height range, built height, rooms they don't split, decor that would rise above one, the plan line style
    │   ├── wall-snap.ts                 Wall endpoint snap: vertices, wall bodies, 15° steps, the 0.1 m grid; typed lengths (#723)
    │   ├── measure-snap.ts              The measure tool's snap (#921): corners, item centres and side middles, then item sides and wall faces; no clamp to the house
    │   ├── plan-dimensions.ts           Pinned dimensions (#921): validity, caps and clamps for the schema and reducer; ends on an outer wall follow a resize or a cut
    │   ├── plan-notes.ts                Text notes on the plan (#1181): clean text and caps for the schema and reducer, the shared line wrap (plan, SVG, DXF), notes the walls passed come back inside on a resize or a cut, anchors to the millimetre, the storey and house caps
    │   ├── plan-image-ref.ts            The light half of the plan image store (#936): ref checks, the images this tab confirmed stored, a save's compact form; loads the store on first use
    │   ├── plan-image-store.ts          Floor-plan images in IndexedDB keyed by SHA-256 (#936, loaded with import()): stored and read back before a save names one by ref, loads swap it back (every storey's), files inline it; without IndexedDB it stays inline; deleted only by the clean-up (blob-sweep.ts)
    │   ├── user-images.ts               The player's own images (#1111): photo types, surface-image validation, refs a house names, the share link's stripped copy, the reducer's photo and finish edits; the stored-image signal, told to other tabs on a BroadcastChannel (#1163; without one a tab retries when shown again)
    │   ├── user-image-store.ts          The player's own images kept in the plan-image IndexedDB under the same SHA-256 ref, plus a session copy (#1111, loaded with import()): import (shrunk to 1280 px JPEG), read, a file's carried images and putting them back
    │   ├── opening-snap.ts              Door/window snap + shared wall-mount settle rule
    │   ├── walk-collision.ts            Walkthrough circle-vs-OBB slide against furniture, partitions, the shell (door gaps, porch) and the street; advanceWalker over walk-world; sightBlocked / buildSightWalls for line of sight
    │   ├── npc-bodies.ts                The player and the walkers as each other's obstacles: walker bodies for the player's resolve, the player's spot and seat for the walkers (#585)
    │   ├── npc-needs.ts                 Walkers' hunger, energy, fun and hygiene: decay, refill, what meets each (fridge/stove, bed/sofa, TV/computer/bookshelf, toilet/shower/bath/basin), the weighted destination pick and the chairs at a table where a fetched meal is eaten (`pickMealSpot`, #617, #904); what each storey lacks for the Statistics Household block (`householdLacks`, #906)
    │   ├── npc-need-types.ts            What each item type is for, the need it meets (`needOfType`, `NeedKind`): a leaf that npc-needs and npc-garden both read, so neither imports the other (#1156)
    │   ├── npc-schedule.ts              The hour the walkers keep: the sleep window (23:00 to 07:00) and how the hour tilts the needs (rest at night, hunger at mealtimes) (#907)
    │   ├── npc-garden.ts                The walkers' garden (#913): the ground storey's lot for the nav (doorways, porch, slope, fences, neighbours), the bench to rest on, barbecue, pool and picnic table for fun, closed in rain and at night
    │   ├── garden-chores.ts             The garden's chores (#1121, #1122): where a walker builds the snowman, waters a bed or picks the vegetable patch; offered only while the garden wants it
    │   ├── garden-care.ts               The growing garden (#1122): the garden's clock in garden days (four of the time cycle's), planted/watered/picked per plant, plants taken away kept a while (undo, paste, options), growth, thirst and wilting (beds on the ground storey's lot only), ripeness, how a plant is drawn; kept beside the house, never in it
    │   ├── npc-path.ts                  Walker (NPC) free-space grid, regions, A* + string-pulled routes, destinations (#452); a coarser lot grid joined at outside doors (#913)
    │   ├── pet-life.ts                  The pet that lives in the house (#1123): the one that walks, its bed, bowl and cat-tree spots, patches of sun under sunlit windows, needs and the plan picker (eat, nap, perch, follow, wander), the pet flap as its way out to the garden and its popover note when it leads nowhere
    │   ├── npc-seats.ts                 Where walkers sit: seat slots (the end of a bed too), the hips against the backrest, facing, approach points (from the side or behind for a chair pushed in, #904), room to stand in front of a table
    │   ├── walker-card.ts               What the walkers show (#906): the needs nothing a walker can reach meets (`strandedNeeds`), the thought bubble's need (`bubbleNeed`), and the card store the walk publishes to at 2 Hz
    │   ├── walker-activity.ts           Which clip a walker plays for what it does (#1194): standing (idle, look round, yawn when tired or late, a call or a text), seated (at the table or the desk, the phone or the newspaper on the sofa), using (cooking, reaching, a book), the garden stroll's pace
    │   ├── npc-chat.ts                  Two walkers' chat (#1195): range, length and the turn-taking (the speaker talks, the other listens, nobody twice in a row)
    │   ├── face-motion.ts               The faces in motion (#1196): blinks on each person's own beat, the procedural talking mouth (syllables in phrases), the smile's rise and fade, easing
    │   ├── walker-card-text.ts          The walker card's words (#906): seeded first names (unique across the house), the activity line, bar labels and what is missing; loaded with the card
    │   ├── seat-surface.ts              Sitting-surface height per seat type, from the builders: one table for the walkers and the seated player (#623); where each backrest's inner face is; where a sofa's or an armchair's base stops under the seat, and how far a sitter sinks into its cushions
    │   ├── paper-hold.ts                Where a newspaper held in both hands sits (#1205): level across the hands, its lower edge in the fingers, its top leaning back to the reader
    │   ├── person-measures.ts           The eight bodies (`PERSON_BODIES`, which file, which skeleton), the work bodies (`WORK_BODIES`, `CLIENT_BODIES`, #1207), each skeleton's measures (hips behind the feet, seat height, buttocks, shins, walk speed, where the table clips start and end) and the seat rules drawn from them
    │   ├── table-sit.ts                 Sitting down at a table from the side and getting up (#1203): where the walker's group stands for each table clip, so the cuts between them land on the same pose
    │   ├── npc-steps.ts                 Setting off, stopping and quarter turns with the library's clips (#1204): the root track taken out of a clip's hips, where the clips meet the walk, the strides fitted before a stop, which quarter turn, a foot held on the floor (pinned, rolled heel to ball, lifted when the clip drags it)
    │   ├── asset-url.ts                 A static asset's URL without the doubled slash the Pages assetPrefix leaves, so the service worker's precache matches (#1201)
    │   ├── person-look.ts               Who a placed person is and how they stand (#1201, #1202): `personBody` and `personPose` (absent is what the id's hash gives, as before), the storey's next body for the catalogue card
    │   ├── person-seat.ts               A placed person sitting on a seat (#1216): `sitsOn`/`seatPlace`/`seatPose`, the seat's places (the walkers' slots), the reducer's settle (sit on drop, stand up when the seat moves or goes), schema pruning, what the builder is told
    │   ├── stacking.ts                  Free stacking (#1115): surface levels per type, rests (`restsOn`/`restLevel`), the reducer's settle, drag spot finding
    │   ├── walk-input.ts                Walkthrough frame-time cap, which keydowns walk (no Ctrl/Cmd/Alt chords), E to interact, keys typed into a field ignored, and `isComposingKey` (a press the IME takes is no shortcut or commit, #1050)
    │   ├── walk-world.ts                What the walker stands on: floor plates, stair treads as a ramp, porch and steps, sloped lot
    │   ├── walk-spawn.ts                Walkthrough spawn (inside the entrance door) and arrival at the stairs on a floor change
    │   ├── walk-interact.ts             Seats, (at night) lamps and TVs in reach for `E` (#910), and the seated pose (facing the TV), never through a wall or across the shell (#566)
    │   ├── wall-sides.ts                The two faces of a partition: which one faces a point, painting one (#720)
    │   ├── walkthrough-view.ts          Walkthrough display: walls + roof up, ceiling above, stairwell pit below (#359); the mode to return to on exit
    │   ├── room-stamp.ts                The room stamp as a held placement: snapped position, drag to size, the walls a drop adds (#724)
    │   ├── room-detect.ts               Rooms closed by walls: planar faces of the footprint, partitions and keep-out, with areas (#719)
    │   ├── room-transfer.ts             A room moved, mirrored, copied or pasted with its walls, items and zones as one plan, refused on any overlap (#925)
    │   ├── room-shapes.ts               Predefined room shape presets
    │   ├── room-score.ts                Room types from a zone's furniture and a five-check score (decor, window, lamp, no collisions, space) for Statistics (#613), the room goals (#903), the plan's stars line and the zone chip's hint (#905)
    │   ├── room-mood.ts                 Room cosiness (#1125): points with reasons from warm lamps, fire, plants, soft furnishings, rug, curtains, daylight, colour harmony and clutter, five hearts, per-storey cache, the walkers' mood shift; no collisions, loaded on first use
    │   ├── season-today.ts              Seasons without a site (#1121): the device switch "Seasons follow today's date" (off by default, never in the house), today read once per page, the hemisphere guessed from the time zone
    │   ├── seasons.ts                   Seasons (#1121): the season from the true sun's date (else today's with the device switch, else none), foliage and lawn colours per season (snow lies only in winter), each new day's weather odds, the seasonal pieces and when they're listed, `GardenLook`
    │   ├── storey-plans.ts              Each storey's own tracing image (#936): the ground floor's on the house as old saves have it, the others on their floor; read/write, strip for share links and restore points, plans follow a reorder
    │   ├── storeys.ts                   Per-storey heights: elevations, eaves, stair rise
    │   ├── show-me.ts                   What's new "Show me" places (#931): place ids named by `<!-- show-me: id -->` changelog markers (issue numbers of the shown release as fallback), and when a link can open (tour, EXPLORE, game tools, 2D)
    │   ├── shortcut-overlay.ts          Whether the `?` shortcut overlay is open: toggled by `?` and the Help menu; the ghost and wall-length keys give way to it (#932)
    │   ├── house-summary.ts             The house as structured text for screen readers (#1182): storeys, rooms (the walls' rooms named after their zones; an open plan by its zones) with sizes, their doors and windows, furniture grouped by name, elsewhere and outside
    │   ├── house-summary-open.ts        Whether the house summary dialog is open: the house menu's entry opens it, its host shows it (#1182)
    │   ├── colour-vision.ts             Colour-blind-safe overlays (#1182): the heat map's blue → yellow → red ramp, deuteranopia/protanopia simulation (Machado 2009) and ΔE for the tests
    │   ├── site.ts                      Sloped ground (garden items stand on it, #665), neighbour flags, lot/road dimensions
    │   ├── street-row.ts                Seeded street generator: house specs + window rules
    │   ├── sun-shadow.ts                Shadow-caster box + sun shadow-camera fit (#282)
    │   ├── solar.ts                     True sun (#1106): sun position from latitude, day, solar hour and street bearing; sunrise/sunset with polar clamping; the stylised hour the sky profile reads; the site's day (`siteDayOfYear`, `siteDate`); the city list; true compass sides and the north arrow's turn; Dawn/Dusk and the walk's night by the true sun
    │   ├── sun-hours.ts                 Approximate hours of direct sun per room on the site's day: windows and glazed doors in outside walls against the sun, CPU-sampled (#1106)
    │   ├── night-lights.ts              Which items light the night, bulb heights, candela; the lamp pool (#215, #393)
    │   ├── electrical-types.ts          The electrical fittings' types and mount heights (#1112), no imports
    │   ├── electrical.ts                Switch→lamp links (clean, prune, remap on copies, EXPLORE switching) and the plan's symbols, links and legend (#1112)
    │   ├── street.ts                    Window sills, recessed entrance, frontage
    │   ├── delivery-candidate.ts        Which items "Check delivery" is offered for (#1109): placed, indoors, large; apart so the route check loads on the first press
    │   ├── delivery-route.ts            "Will it fit?" (#1109): a large item's carry route from the front door on a grid inflated by its thinnest side, each door checked every way (diagonal depth, turn space), stairs (width, headroom, winder turn); first pinch point
    │   ├── delivery-request.ts          The delivery's request (#1207): a run of three garden pieces or more bought sends for it (requestDelivery, subscribeDeliveries), apart so the editor never loads the route statically
    │   ├── delivery-visit.ts            The delivery (#1207), loaded with the first one: its route from the street to a ground-storey door (a front one first, else round the house to a side or back door; none without a door) over the whole lot's nav grid (round fences, through a gap, on the slope; along the pavement on a pavement frontage), its pose at a time (in, knock, wait, out), the knock at chest height (`knockClipTime`), where the parcel goes, and `deliverySiteKey` (what ends a visit)
    │   ├── builder-trigger.ts           When the builder comes (#1207): `builderVisitWanted` (the scene's gate: wall tool on in 3D, walkers on, no plan, photo mode, EXPLORE, move-in or reduced motion) and `wallToVisit` (a drawn wall brings them; walls there when the tool opened, on another storey, or brought back by a load, undo or redo don't), apart so the editor never loads the spot module statically
    │   ├── builder-visit.ts             The builder on site (#1207): `builderFigure` (the builder body and the knock of its rig's skeleton: the delivery's timing on the male take, the female take as it is, `wallKnock`), where they stand to knock on a newly drawn partition (`builderSpot`: a free cell of the storey's walker grid a knock's reach out, clear to the wall, the camera's side first and a spot no other partition hides before one it does, the knocking hand over the wall), `spotStillStands` (what ends a stay: their wall moved or gone, a wall or cupboard put where they stand); loaded with the first builder
    │   ├── dormers.ts                   Dormer slope fitting + opening layout; dormers swapping across when a gable's ridge turns, the ones a pitch can't take (#916)
    │   ├── roof-shape.ts                The roof's shape: peak height, pitch, ridge axis, eave overhang, the party walls that rule out a north–south ridge; read by the roof, dormers, GLB, street and camera framing (#916); the two wings of a pitched roof over an L (`lRoofWings`, #785)
    │   ├── l-roof.ts                    Gable and hipped roofs over an L (#785): the wings' convex solids joined into one closed body (valleys cut where the slopes meet), and the fascia runs along the eaves; pure, read by three/roof.ts
    │   ├── door-clearance.ts            What stands in a door's swing: a soft warning for the plan and the popover, never a collision (#917)
    │   ├── access-check.ts              The access check (#1107): door clear widths, corridors measured along their spine (walls and furniture), turning circles and the step-free route from the front door on a clearance grid, measured once per storey and then held against a rule set (`access-rules.ts`); a guideline, never a collision; loaded on first use
    │   ├── access-rules.ts              The access check's rule sets (#1107): simple, ISO-like and ADA-like door, corridor and turning-circle widths; loaded with the editor while the check itself loads on first use
    │   ├── kitchen-triangle.ts          The kitchen work triangle (#1108): sink, hob and fridge legs and total, one-wall and galley kitchens, aisles between runs, appliance doors that clash
    │   ├── door-swing.ts                How a door swings open in EXPLORE: openness by distance, eased angle, side away from the walker (#605)
    │   ├── opening-style.ts             Door and window types: single, double, sliding, arch; standard, tall, fixed; leaf spans and the arch head (#922)
    │   ├── opening-walls.ts             The wall an opening is in (#1034): its outdoor side, barn and pocket door track refusals, barn and shutter placement
    │   ├── stairs.ts                    Tread layout (straight / winder / L or U on a landing, #1180), headroom stairwells, plan symbol
    │   ├── stairwell-rail.ts            The guard rail round a stairwell on the floor above: runs along the hole, open at the arrival and along walls; scene, walker, plan and exports (#923)
    │   ├── zones.ts                     Room zones: rect and polygon validation, clamping, re-fit to detected rooms (#719), per-zone stats (the storey's keep-out left out: porch, stairwells, #582, #774)
    │   ├── view-options.ts              View-menu switches and the view each one needs (#341); view invariants (zone drawing is 2D only, #439; wall or zone drawing parks the distance tool, #921)
    │   ├── plan-view-fit.ts             What the on-screen plan and minimap fit (room + outdoor items, far ones as edge markers) and where beside the desktop HUD (#381)
    │   ├── editor-notices.ts            notify() status messages, with an optional action button such as Undo (#651), notifyRefused(), zone-name requests (#374)
    │   ├── photo-mode.ts                Photo mode switch (enter/leave/subscribe), the photo's size and file name (#626), and the stacked Escape claims inside the shutter
    │   ├── photo-album.ts               The photo album (#912, loaded with import()): per-house JPEG copies in IndexedDB (memory fallback), the 30-photo cap with oldest-out after asking, cross-tab notices, a photo as a file for the share sheet where it takes an image
    │   ├── photo-presets.ts             Photo mode's shot presets (#912): a camera preset with an hour and a weather, and the scene's "17:00 · Clear" label
    │   ├── clip-plan.ts                 Video clips from photo mode (#1118): orbit, dawn-to-night and walk poses per fixed step (orbit through camera-tween), 6–15 s lengths, phone rate, even capped recording size, WebM-then-MP4 type pick, file name
    │   ├── clip-route.ts                The walk clip's route through a storey's rooms, door to door on the walkers' grid (floorRooms + npc-path); an open plan walks across (#1118); `panoramaStand`: the 360°'s spot, most clearance in the room nearest the orbit target, facing its longest open axis (#1120)
    │   ├── panorama-xmp.ts              360° panorama size (Low on phones, within the GPU's texture, renderbuffer, viewport and cube limits), the black-picture check and the GPano XMP packet written by hand into an APP1 segment of the JPEG (#1120)
    │   ├── confirm-dialog.ts            askConfirm(): the in-app question queue that replaces window.confirm (#649)
    │   ├── overlay-queue.ts             Small-screen overlay policy: compact queries, toast queue, stack placement
    │   ├── plan-order.ts                2D layer order: rugs → floor → tabletop → hung → wall (#286)
    │   ├── floor-plan-fit.ts            Floor-plan image placement per fit mode or calibration, the one rectangle the 2D plan, blueprint and 3D floor paint (#191, #726); two-point calibration maths; the house size from two marked corners (`houseFromPlanCorners`); `planIsDrawing` (drawing vs underlay, #920)
    │   ├── file-io.ts                   JSON / image / PNG / CSV + schedule / GLB I/O
    │   ├── file-drop.ts                 A file dropped on the page: files in the drag, JSON or not, backup or house, why a drop is refused (#934)
    │   ├── format.ts                    The one length and age format: formatMetres ("2.00 m", or 8' 2" in feet and inches, #725), formatSize, formatArea (m² / sq ft), parseLength (12'6", 12.5 ft, 3.5 m), the display-unit mirror the view store sets; formatAge ("3 min ago", #438); money with one fixed grouping, formatMoney ("$1,200", compact "$100M", #609); numbers, ages and dates follow the shown language ("1.234,5", "vor 3 Min.", a decimal comma in parseLength; formatDateTime, formatDate and formatNumber for panels that used toLocaleString, #1042; Japanese "1,234.5", "3 分前", full-width input in parseLength, #1050; Hindi groups the Indian way, "12,34,567.5", "$1,00,000", Western digits)
    │   ├── language.ts                  The language preference (#1038): stored choice (validated) else the browser's, boot load beside the editor chunk, the picker's choice (held until a share-link tour ends, nothing stored when the dictionary can't load)
    │   ├── language-boot.ts             The language storage key and the inline <head> script that sets `<html lang>` before the first paint (light, for app/layout.tsx)
    │   ├── boot-text.ts                 The loading line in the visitor's language before any dictionary loads (#1159): a tiny table keyed by `<html lang>`, the inline script that swaps a box's `[data-boot]` texts, its lang and the tab title (kept) before the first paint, from a table inline or in a page's `<meta>`
    │   ├── not-found-text.ts            The 404 page's words in each language (#1159), server-only, carried in the page's metadata; tab title = prefix · the language's documentTitle
    │   ├── career/                      Architect career (#1022–#1030, #1036): types.ts holds the shared shapes (Commission, CommissionRef, MoveInResult, CareerState, CareerLevel, AppMode)
    │   │   ├── levels.ts                Reputation levels and what each opens (#1026)
    │   │   ├── commissions.ts           Seeded commissions: generateCommission, offersFor (never an id already in the history: the next seed's client instead), commissionFromRef (#1022); household, lot, wishes, funds priced from the cheapest basic items that meet every wish × a slack by level; commissionLayout (the empty lot, hard budget on); a house stores the brief itself in its ref (commissionFromRef never regenerates; repairBrief (fee always worked out with feeFor, funds capped at twice budgetCeiling, the level's wish count) / repairCommission for lib/schema.ts, daily refs checked against dailySeed); commissionTermsBroken
    │   │   ├── client-bodies.ts         Who the household at the hand-over is drawn as (#1207, #1197): householdBodies by each name's list (`nameGender`), the first grown-up under 65 (the client) in work clothes of their gender, elders in the oldest-looking everyday bodies, the other grown-ups in everyday bodies, no two alike, children as the girl or the boy; householdScales (a child's size by age, 0.8–1); the same faces every time
    │   │   ├── wishes.ts                Clients' wishes (#1022): each WishId a pure predicate over the house (checkWish → met, have, need; indoor wishes count only what stands inside the walls, children share a detected room, a chair serves the nearest desk or table only), its label and the reason it isn't met, whose it is; loaded with the career's chunk
    │   │   ├── wish-data.ts             The wishes' data (#1022): what furniture counts as what, the numbers, which trait asks for which wish, and what meeting each costs (wishShopping); the commission generator reads only this, so the checks load with the career (wishes.ts re-exports it)
    │   │   ├── names.ts                 Name pools (#1022): first-name keys and household kinds, traits and lot kinds, shown through the careerClients dictionary
    │   │   ├── move-in.ts               The move-in day: runMoveIn(layout, commission, { wishes? }) → MoveInResult (#1023): a headless day 07–23 on the walkers' pure modules, seeded by the commission (no Math.random, no clock), lived six times with the findings averaged (the first day played back); the bathroom queue weighed by the morning rush against the bathrooms; dealbreakers cap at one star; `rankedReasons` (the pay is the career store's `payFor`, one rule), beds shared out, bathroom queues, meals at the table or standing, traits; findings' weights and wishes make the score, the score the stars
    │   │   ├── house-world.ts           The house as the day and the critic see it: each storey's walker nav, seats, need spots, rooms (typed) and doors, the stairs joining storeys; `distance` (walks over the stairs, legs cached) and `reaches` (#1023)
    │   │   ├── critic.ts                The house critic (#1024): 27 kinds of finding from the plan, in canonical item order (no toilet, no way in, a toilet in the open, a bed in the kitchen space, and (walks bed→toilet and stove→table, a seat facing the TV, worktop, daylight, privacy, doors that clash or are blocked, dead-end corridors, cramped rooms, what nobody reaches, the table's seats)
    │   │   ├── move-in-text.ts          The move-in day's words: a finding's reason and the line a resident says (`findingText`, `findingLine`, `saidBy`), `residentNamer`, `wishLabel` (#1023, #1024)
    │   │   ├── career-store.ts          The career save: loadCareer, saveCareer, settle, subscribeCareer (#1025); validated record under its own key, restore points give way to it, the house's save never does, refused when the autosave would lose its headroom, never written in a tour; payFor, finishCommission (house → its own library entry, then the pay; both or neither), mergeCareer for the add-only backup restore (idempotent at the history cap); forged values refused (ceilings, reputation per star); a commission id is paid once (`hasFinishedId`: a copy or a restarted brief is refused); a finished house is known by its house id (resolveFinishedHouses), its library slot never reused; careerLockRefusal for paste, sets and room copies; rerollOffers: the first new offer set is free, each next one costs REROLL_FEE from the career's money, the round is stored; offerSetSeed mixes set and round so no two sets share clients (#1133, #1137)
    │   │   ├── mode-tools.ts            The one table of which tools game mode leaves out (plan exports, print to scale, pinned dimensions, CCTV, Wi-Fi, floor-plan tracing): toolShown, catalogItemShown, categoryShown (#1028)
    │   │   ├── mode-houses.ts           Each mode keeps its own house (#1036): commitModeSwitch (park, stamp, save, mode — all written before the screen changes, rolled back on a refusal), reconcileModeSave before the saved house opens (finishes or undoes an interrupted switch), settleParkedHouse by content, storedModeHouses for backups
    │   │   ├── mode-guard.ts            Which mode the main save belongs to (its stamp key) and which this tab shows; saveLayout refuses ('otherMode') in a tab another tab switched under; the persistence's flush, for a switch
    │   │   ├── unlocks.ts               What each level opens (#1026): catalogue tier per item type (1 basics, 2 most of Catalogue II, 3 premium), lots, storeys; typeLockedLevel and careerFloorLimit gate game mode only; unlockList says what a level opens
    │   │   ├── daily.ts                 The daily brief (#1027): dailySeed (FNV-1a of the local date alone), dailyCommission (level 2), the streak (recordDaily, dailyStreak, commitDaily), practiceIfPlayed (a brief already handed over is played again as practice: never paid, never in the career), dailyPlayed, dailyResultOf
    │   │   ├── daily-result.ts          The daily result a share link carries: exactly {date, stars, score, leftover}, parseDailyResult refuses anything more; local date keys; the tour's score to beat (page state). No imports, so the tour and the codec stay light
    │   │   ├── daily-share.ts           Sending a daily result: the house's share link with the result in it, through share-delivery (sheet with a line of text, clipboard, by hand)
    │   │   ├── quick-job.ts             The quick first job (#1029): its fixed commission, the half-built studio on its lot (what came built is priced at nothing; funds = the client's budget), isQuickJobHouse, quickJobAdded
    │   │   ├── move-in-reveal.ts        The move-in reveal's timeline (#1030): revealPlan (~75 s, ~30 s quick, reduced motion lands all at once), revealHour, recentEvents, revealReasons, frontDoorOf / frontDoorPose / arrivalSpot
    │   │   └── app-mode.ts              Game or Home builder: getAppMode, setAppMode, subscribeAppMode, "show every tool" (one validated key; existing players are 'home' unwritten; a tour writes nothing, #1036)
    │   ├── i18n/                        Translations (#1038): core.ts (t, plural, languages, lazy de/tr/fr/zh/ja/id/es/pt/hi; `htmlLang`: zh is `zh-Hans`, pt is `pt-BR`; `pickLanguage` reads Indonesian's legacy `in`), index.ts (typed `ns.key` ids); en/, de/, tr/, fr/ (#1048), zh/ (#1049), ja/ (#1050), id/, es/, pt/, hi/ hold one file per namespace with the same keys
    │   │   ├── common.ts                Words shared across the interface (one per language folder)
    │   │   ├── settings.ts              The View options menu and the language picker (one per language folder)
    │   │   ├── format.ts                Ages, unit names, the length refusal and the million for lib/format.ts (one per language folder, #1042)
    │   │   ├── keys.ts                  Shortcut sheet rows, context titles and key names ("Strg" in German) for lib/keymap.ts (one per language folder, #1043)
    │   │   ├── career-daily.ts          The daily brief's card, result card and score to beat (#1027; one per language folder)
    │   │   ├── a-game.ts                Panels A (#1039): achievement toast and list, challenge checklist, Getting started card
    │   │   ├── career-clients.ts        Architect career (#1022): residents' names (each language its own), households, traits, lots and wishes
    │   │   ├── career-offers.ts         Architect career (#1022): the commission offers and the commission card
    │   │   ├── a-tools.ts               Panels A (#1039): layout actions, align, build tools, camera pad and presets, colour picker, file drop
    │   │   ├── a-catalogue.ts           Panels A (#1039): catalogue strip and panel, camera menu, garden surfaces
    │   │   ├── a-header.ts              Panels A (#1039): floor pill and switcher, header stats and save status
    │   │   ├── a-item.ts                Panels A (#1039): the item popover / phone item sheet
    │   │   ├── panels-b.ts              Panels B interface text (#1039), one per language folder
    │   │   ├── panels-b-build.ts        Panels B interface text (#1039), one per language folder
    │   │   ├── panels-b-edit.ts         Panels B interface text (#1039), one per language folder
    │   │   ├── panels-b-house.ts        Panels B interface text (#1039), one per language folder
    │   │   ├── panels-b-view.ts         Panels B interface text (#1039), one per language folder
    │   │   ├── panels-b-walk.ts         Panels B interface text (#1039), one per language folder
    │   │   ├── exports.ts               Exported plans (#1047): SVG, print and blueprint labels (one per language folder; the print-popup messages live in plan.ts)
    │   │   ├── whats-new.ts             The What's new card's own text (#1047; its lines come from docs/changelog)
    │   │   ├── career-reveal.ts         The move-in reveal's text: the day's lines, the rating, the photo notices (#1030; one per language folder)
    │   │   ├── career-quick.ts          The quick job's start question and hint chain (#1029; one per language folder)
    │   │   ├── wall-paint.ts            The wall paint panel (#1039): surfaces, finishes, palettes, faces, sides, wall visibility (one per language folder, fr/zh/ja too)
    │   │   ├── takeoff.ts               The materials estimate, the shopping list and the furniture cut-outs (#1105, #1127, #1126; one per language folder)
    │   │   ├── qr.ts                    The QR code dialog and the AR hand-off (#1177; one per language folder)
    │   │   ├── people.ts                Placed people: the person and pose pickers, the eight bodies' and the poses' names (#1201, #1202; one per language folder)
    │   │   ├── fix-career-a.ts          Career fixes (#1133, #1136, #1137): a level lost at hand-over, paid re-rolls of the offers, day means on the rating card (one per language folder)
    │   │   ├── fix-build-shape.ts       Why a resize of the house is refused (#1138; one per language folder)
    │   │   ├── fix-notes.ts             Why a room copy with its plan notes or pins is refused (#1189; one per language folder)
    │   │   ├── half-walls.ts            The wall height row and why a half wall's height is refused (#1178; one per language folder)
    │   │   ├── catalogue-three.ts       The catalogue's favourites and recent pieces, the colour eyedropper (#1116; one per language folder)
    │   │   ├── options.ts               Design options and their compare view (#1113; one per language folder)
    │   │   ├── mood.ts                  Room cosiness: the plan badge's reading, its reasons and the Statistics section (#1125; one per language folder)
    │   │   ├── catalogue.ts             Catalogue names by type (+ door/window style), variants, categories, themes, sets, templates, shapes, garden surfaces, photo presets, quality, weather (one per language folder, #1041)
    │   │   ├── refusals.ts              Why an edit, placement or tool is refused (#1040; one per language folder)
    │   │   ├── notices.ts               Notices, confirm dialogs and errors the editor hooks raise (#1040; one per language folder)
    │   │   ├── storage.ts               Save, backup, library, history and share-link notices (#1040; one per language folder)
    │   │   ├── editor.ts                Undo/redo labels, removal and lock notices, screen-reader lines (#1040; one per language folder)
    │   │   ├── game.ts                  Achievements, challenges, first steps, tips, room scores, walkers (#1040; one per language folder)
    │   │   ├── cozy.ts                  Cosy prompts (#1124): the list, the checklist, the photo moment, each prompt's name and line, the wishes (one per language folder)
    │   │   ├── plan.ts                  Labels on the 2D plan and over the 3D scene (#1040; one per language folder)
    │   │   ├── career-move-in.ts        The move-in day and the critic (#1023, #1024): each finding's reason and voice line, the rating card, the wishes' names (one per language folder)
    │   │   ├── career-mode.ts           Game or Home builder, the house menu and the mode switch's notices (#1036, #1028; one per language folder)
    │   │   ├── career-progress.ts       The career panel, locked tiles and storeys, the career save's notices (#1025, #1026; one per language folder)
    │   │   ├── furniture.ts             My furniture (#1110): the panel, its form and the backup counts (one per language folder)
    │   │   ├── model-import.ts          Imported 3D models (#1179): the import form, its refusals and the missing-model note (one per language folder)
    │   │   ├── wiring.ts                The garden-surface chip's sentences and the lock badge, added when the panels' shown names were wired (#1041; one per language folder)
    │   │   ├── extensions.ts            Pergolas, carports and balconies: the panel, wall names, misfit reasons (#1117; one per language folder)
    │   │   ├── sun.ts                   The true sun panel, the date slider, the sun-hours overlay's labels and the city list (#1106; one per language folder)
    │   │   ├── seasons.ts               Season names, the season line and the walker card's garden chores (#1121, #1122; one per language folder)
    │   │   ├── electrical.ts            The electrical layer: View switch, legend, switch-links panel, walk prompts (#1112; one per language folder)
    │   │   ├── stacking.ts              Free stacking: what an item stands on, Put on the floor, drag hints (#1115; one per language folder)
    │   │   ├── photos.ts                The player's own photos and image finishes: popover section, paint panel row, tile size, refusals (#1111; one per language folder)
    │   │   ├── delivery.ts              The delivery check's verdicts and pinch sentences (#1109; one per language folder)
    │   │   ├── stair-shapes.ts          L- and U-shaped stairs: the shape choices and the Turn row (#1180; one per language folder)
    │   │   ├── capture.ts               Video clip and 360° panorama text for photo mode (#1118, #1120; one per language folder)
    │   │   ├── checks.ts                The plan checks' panel: access findings and the kitchen work triangle (#1107, #1108; one per language folder)
    │   │   ├── webxr.ts                 AR on Android: the two buttons, the session's hints, Turn and Close, its failures (#1119; one per language folder)
    │   │   ├── house-summary.ts         The house summary dialog and its house menu entry (#1182; one per language folder)
    │   │   ├── tail.ts                  Walls and floor, the start chooser, the zones panel and the zone chip (#1039; one per language folder, fr/zh/ja beside en/de/tr; tail.test.ts checks their keys)
    │   │   └── names.ts                 Shown names of catalogue items, styles, themes and templates; saves keep English (#1041): `itemLabel`/`catalogueName` translate only a name the type's catalogue knows (or `NAME_ALIASES`), plus `variantLabel`, `categoryLabel`, `openingStyleLabel`, `themeLabel`, `setLabel`, `templateLabel`, `roomShapeLabel`, `groundLabel`, `shotPresetLabel`, `qualityLabel`, `weatherLabel`, `timePresetLabel`
    │   └── plan-export/                 2D-plan exporters (#230); svg, dxf, print and the blueprint load on click (#589); SVG, print and blueprint text in the current language (namespace `exports`), the DXF always English, an English export byte for byte as before (#1047)
    │       ├── plan-geometry.ts         Shared plan-space maths (corners, grid, openings, stairs, coverage, dimensions and pinned dimensions, schedule, bounds)
    │       ├── svg.ts                   Vector SVG plan emitter, one floor or the whole building (pure)
    │       ├── dxf.ts                   AutoCAD 2000 DXF plan emitter, one floor or the whole building (pure)
    │       ├── download.ts              Blob download + the one filename rule, exportFileName (DOM)
    │       ├── print-scale.ts           Print-to-scale maths the options panel and the plan fit read: paper, scale pick, items a sheet keeps (#435)
    │       ├── print-popup.ts           The print popup: opened inside the click, filled by code loaded after it (#589); prints once loaded (#445)
    │       ├── extensions-export.ts     Covers and balconies in the SVG (named in the language shown) and the DXF (GROUNDS, WALLS, LABELS; English) (#1117)
    │       ├── sheet-html.ts            The plain printable page the estimate, the shopping list and the cut-outs share (#1105, #1127, #1126)
    │       ├── cutouts.ts               Furniture cut-outs (#1126): footprints at the plan print's scale and paper, packed in rows page by page, labelled, with a scale check bar
    │       └── print.ts                 Print-to-scale document: paper, orientation, scale, outdoor and all-floors options (#435, #405); popup → Save-as-PDF
    ├── three/                           Three.js builders, no React
    │   ├── furniture-builders.ts        Registry + factory: furniture type → mesh builder
    │   ├── builder-utils.ts             Shared types + mesh()/material()/softBox() helpers (soft chamfered edges, #755), dispose helpers (disposeScene on unmount, #213)
    │   ├── three-runtime.ts             The named three.js symbols the app uses; the engine's only runtime import (#411)
    │   ├── collision-tint.ts            See-through tint over every part of a colliding item (#167)
    │   ├── outline-style.ts             The 3D item outline's colour and dash: selection, highlight, and every colliding item dashed red over red and white floor stripes (#1182)
    │   ├── placement-ghost.ts           The placement ghost's faded mesh + footprint pad (#463 d)
    │   ├── drag-handlers.ts             Canvas mouse events: select/drag/hover/wall-pick
    │   ├── door-leaves.ts               Finds the door leaves in the scene and swings each for the nearest person on its storey, the player or a walker (#605, #908), telling the ambience when one starts to open or shuts (#911); shuts them all
    │   ├── builders/                    Per-category builder functions
    │   │   ├── builders-seating.ts      Chair, armchair, bench, sofa
    │   │   ├── builders-custom.ts       The player's own furniture (#1110): box, L-shape, cylinder at the item's exact size
    │   │   ├── builders-seating-ii.ts   Catalogue II (#1031): office/rocking/high chair, recliner, loveseat, corner sofa, chaise longue, ottoman, bean bag, dining bench; round, bistro, console, farmhouse, glass coffee and bar tables
    │   │   ├── builders-bedroom.ts      Bed, nightstand, dresser
    │   │   ├── builders-bedroom-ii.ts   Catalogue II (#1032): single, bunk and day beds, cot, vanity table, chest of drawers, blanket box; coat stand, shoe cabinet, sideboard, glazed display cabinet, filing cabinet, cube and ladder shelves, wine rack, toy box
    │   │   ├── builders-tables.ts       Table, desk, coffee/side/dining
    │   │   ├── builders-storage.ts      Bookshelf, cabinet
    │   │   ├── builders-kitchen.ts      Fridge, stove, sink, counter
    │   │   ├── builders-kitchen-ii.ts   Catalogue II (#1033): island, cooker hood, wall cupboard, oven tower, American fridge, corner counter, double vanity, freestanding bath, corner shower, towel rail, mirror cabinet, tumble dryer, laundry basket, radiator, boiler, ironing board
    │   │   ├── builders-bathroom.ts     Toilet, bathtub, shower
    │   │   ├── builders-electronics.ts  TV, computer, WiFi, router, CCTV
    │   │   ├── builders-electrical.ts   Socket, double socket and light switch plates on the wall; the ceiling light point (#1112)
    │   │   ├── builders-lighting.ts     Lamp, pendant, lamppost
    │   │   ├── builders-decor.ts        Rug, painting, vase, mirror, etc.
    │   │   ├── builders-plants.ts       Plant, tree, flowers, hedge, etc.
    │   │   ├── builders-seasonal.ts     Seasonal pieces (#1121): spring flowers, string lights (emissive only), pumpkin, a hung wreath, a snowman
    │   │   ├── builders-outdoor.ts      Fence, pool, BBQ, mailbox, etc.
    │   │   ├── builders-decor-ii.ts     Catalogue II (#1035): chandelier, wall light, arc floor lamp, upright piano, aquarium, hi-fi, cactus, indoor palm; rod and ring helpers
    │   │   ├── builders-garden-ii.ts    Catalogue II (#1035): sun lounger, parasol, hammock, swing set, trampoline, garden shed, vegetable patch, fire pit
    │   │   ├── builders-people.ts       Person (rigged, else procedural; the chosen body and pose, #1201, #1202), pet
    │   │   ├── human-figure.ts          Procedural jointed figure + walk pose
    │   │   ├── builders-hearth.ts       Fireplace, wood-burning stove, column, room divider (Catalogue II, #1034)
    │   │   ├── builders-flex.ts         Flex and multigenerational pieces (#1114): fold-down wall bed, grab rail, level-access shower, stair lift
    │   │   ├── builders-pets.ts         The pet's things (#1123): pet bed, bowls, cat tree, pet flap
    │   │   └── builders-structure.ts    Door, window, stairs
    │   ├── person-face.ts               A person's face moved by its bones (#1196): eyelids, jaw and lip corners from a `FacePose`, at no file cost
    │   ├── person-expression.ts         A person's expression on its face shapes (#1209: smile, frown, inner brows up): find, pose (only on a change), and strip them from the GLB export
    │   ├── walker-faces.ts              The walkers' expressions at work (#1209), loaded once the walkers start, in a chunk of their own: the expression now, eased onto the shapes, pleased after a meal or a chat, kept through a redress
    │   ├── people-model.ts              The people files' loaders (first file, then the six more and the everyday clips side by side, each published as it arrives: `morePeopleBodies`), `addSkeletonClips`, `upperBodyOver` (seated legs, phone in hand), the bodies and their clips per skeleton, `pickBody` and the load stage, cloning (shared geometry and textures), box picking, stable seeds
    │   ├── sharp-people.ts              The sharp bodies (#1208): fetched per body on demand, swapped onto a person in place (geometry, colour map, inverse bind matrices; skeleton, mixer, face and props kept) and back, freed with their buffers and textures; the manager the hook steps
    │   ├── pet-figure.ts                The walking pet's procedural figure and poses: trot, stand, eat, curled-up nap (#1123, loaded with the pet's runtime)
    │   ├── room-builder.ts              Floor + walls (yOffset, ghosting); an upper storey's slab under its floor (#653)
    │   ├── building-export.ts           The whole building as a named graph, for the GLB export
    │   ├── usdz-export.ts               The export building as a 1:50 USDZ for AR Quick Look (#937): rigged people baked into their pose, mirrors folded into geometry, two-sided parts given an inside copy, three's USDZExporter
    │   ├── webxr-model.ts               The AR session's model (#1119): the export building at 1:50 or one item at 1:1, centred on its base, with its own copies of shared geometry and textures (the AR renderer's listeners never hold the editor's); the reticle and the reduced lights (no shadows)
    │   ├── webxr-session.ts             The WebXR session (#1119, lazy): its own alpha renderer with `renderer.xr`, a viewer-ray hit test, tap to place or move, Turn, a DOM overlay; the session is asked for first (user activation), the model's code loaded and built while it runs, the decorative steps paused (`pauseDecorativeSteps`); everything disposed and the context dropped at the end
    │   ├── clip-recorder.ts             The video clip's recorder (#1118, lazy): canvas.captureStream(0) into MediaRecorder, fixed steps each posed, posed and drawn by the caller in one task and handed over with requestFrame; wall-clock cap (stops early, keeps the frames), stop check per step, never hangs on a failed start or stop
    │   ├── panorama.ts                  The 360° panorama (#1120, lazy): six CubeCamera faces one task apart into a half-float cube, a ShaderMaterial pass into a plain render target (tone mapping and sRGB in the shader), read back as JPEG with GPano XMP; a lost context is reported, never saved
    │   ├── wall-openings.ts             Door / window → exterior wall cutouts
    │   ├── reveals.ts                   Window and door reveals in the outer walls: linings, the set-back of the frame, a door's head trim (#758)
    │   ├── room-corners.ts              Room corners: soft strips along each outer wall's foot and head on one shared gradient; head strips only while walking (#754)
    │   ├── interior-walls.ts            Drawn-segment interior walls with cutouts
    │   ├── stairwell-rail.ts            The stairwell guard rail mesh: posts, handrail, bottom rail and balusters merged per storey; hides with the partitions (#923)
    │   ├── measurement.ts               Distance-tool spheres + line (3D; the plan draws its own, canvas-2d/plan-measure.ts)
    │   ├── item-labels.ts               Floating sprite labels above items
    │   ├── eyedropper-pick.ts           The eyedropper's raycast (#1116): the first shown, solid surface under the pointer, as a piece, wall or floor
    │   ├── need-bubbles.ts              Walkers' thought bubbles: one canvas atlas (a cell per need, views marked shared) and a sprite per walker, toggled in the step (#906)
    │   ├── roof.ts                      Flat / gable / hipped roof at its pitch and ridge (lib/roof-shape.ts), over an L as two wings (lib/l-roof.ts, #785); walkthrough attic ceiling (#487)
    │   ├── ceiling.ts                   Walkthrough ceiling + stairwell shafts up and down (#359)
    │   ├── dormers.ts                   Dormer boxes, joinery, Juliet rails; attic wells (#487)
    │   ├── neighbours.ts                The street's houses from their specs (merged + instanced)
    │   ├── terrain.ts                   Sloped ground + excavation faces
    │   ├── entrance.ts                  Recessed porch reveals, soffit, steps
    │   ├── baseboard.ts                 Skirting profile + door-gap runs
    │   ├── contact-shadow.ts            Paints the contact plan to a canvas and shows it on one quad over the floor (#754); the walkers' shared feet discs and sun streaks (#670)
    │   ├── furniture-materials.ts       Material classes (fabric, wood, metal, …) and shared wood/fabric/leather detail textures (#756)
    │   ├── floor-patterns.ts            Procedural CanvasTexture floors
    │   ├── wall-patterns.ts             Procedural CanvasTexture walls
    │   ├── surface-maps.ts              Normal and roughness maps from a pattern's height tile (#757)
    │   ├── texture-settings.ts          Renderer anisotropy captured at init, for the CanvasTexture builders; the Low tier's shell-detail switch (reveals, room corners)
    │   ├── texture-lru.ts               LRU cache for texture masters (evict + dispose)
    │   ├── signal-overlay.ts            Wi-Fi / CCTV ring overlays
    │   ├── sun-hours-overlay.ts         The sun-hours floor tint of the active storey's rooms (#1106)
    │   ├── camera-vision.ts             Directional CCTV vision-cone overlays; no alert through walls (#590), depth-tested under another storey or while walking (#552)
    │   ├── lighting.ts                  Sun-arc continuous time of day (+ weather overcast); the true sun of a site (#1106)
    │   ├── weather.ts                   Rain / snow particle field (one InstancedMesh; the fall runs in the vertex shader, #669)
    │   ├── frame-budget.ts              One capped, focus-paused frame budget for the decorative loops (#671)
    │   ├── settled-frame.ts             The settled frame: ambient occlusion multiplied over the normal frame once the scene rests, explicit High only; GTAO loaded lazily; stills for PNG and photo capture (#760)
    │   ├── occlusion-overlays.ts        WeakSet tags for what the settled frame's occlusion leaves undarkened: outlines, ghost, cones, labels, glass (#760)
    │   ├── ground-surfaces.ts           Generated grass, paving, asphalt, gravel and deck tiles, laid by world position with a macro layer on grass (#761, #924)
    │   ├── extensions.ts                Pergola, carport and balcony meshes (merged boxes per material); the lot, the shell effect and the GLB build them (#1117)
    │   ├── ground-patches.ts            Garden surfaces as low slabs on the ground line, one merged mesh per kind, weather tint; the lot and the GLB build them (#924)
    │   ├── night-glow.ts                Night material values: lit window glass, lamp shades, the street's lit panes (#759)
    │   ├── tv-screens.ts                TV screens switched on in EXPLORE, or by a walker watching (a separate set): emissive values on the marked screen material, no light, no recompile (#910)
    │   ├── user-image-textures.ts       The player's own images in the scene (#1111): an LRU of decoded masters by ref, clones per surface, the photo plane on a frame, TV or rug (WeakMap markers), the floor and wall finish material; never in the GLB/USDZ; retries an image at once when this or another tab stores it (#1163), also one stored while its load was in flight
    │   ├── user-image-loader.ts         Decodes a kept image into a CanvasTexture capped at 1024 px, 512 on phones, and builds the cropped photo plane (#1111, loaded with import())
    │   ├── imported-models.ts           Imported models in the scene (#1179): parsed models by ref (pinned, freed when unnamed), a piece's box slot (WeakMap), the fitted copy with its own materials, missing-model state, the GLB export's sync fit
    │   ├── model-loader.ts              GLTFLoader parse of an imported model's bytes (#1179, loaded with import()): images decoded from buffer views with createImageBitmap (no blob: URLs) and dropped unless they decode at their checked size, lights and cameras dropped, geometry and textures marked shared
    │   ├── walker-moods.ts              Mood diamonds over the walkers while a walker card is open: one unlit instanced mesh, one draw call, uploads only on change (#617)
    │   ├── walker-props.ts              What the walkers hold (#1205): the newspaper's shared shape and printed page, each walker's paper, and holding it in the hands every step it shows
    │   ├── walker-feet.ts               The walkers' step clips without their root (cached per clip set), the root moved through, and the legs solved (two bones, the knee about its own hinge) so a standing foot stays put (#1204)
    │   ├── child-people.ts              Children (#1197): their gender's clips with the hips' track scaled by the child's hip height over the rig's (restHipHeight, childHipScale, scaleHipClip)
    │   ├── extra-people.ts              The people files shown only on demand: work clothes (#1207) and children (#1197), each fetched once one is shown and the first people file is in, added to the model (`extendPeopleModel`), 20 s timeout, retried on a later need after a doubling back-off (`extraPeopleFailed`); bodyNamed (a body asked for by name, else the first on its skeleton)
    │   ├── outdoor-lamps.ts             Keeps indoor lamps off outdoor materials: shared per-slot mask, patched light chunk (#664); the roof, and the outside face of shell walls and dormers (#814)
    │   ├── outdoor.ts                   Garden / path / bush scenery; perimeter trees merged per part
    │   └── sky.ts                       World-space sky dome, clouds and sun disc, painted from the sky profile (#761)
    ├── canvas-2d/render.ts              Pure 2D top-down renderer
    ├── canvas-2d/extensions-plan.ts     Covers (rafters or crossed roof, posts) on the ground floor's plan, balconies (slab, railing) on their storey's (#1117)
    ├── canvas-2d/ground-plan.ts         Garden surfaces on the ground floor's plan, minimap and blueprint, behind the house; the draw gesture's draft (#924)
    ├── canvas-2d/delivery-overlay.ts    The delivery route on the editor's plan (#1109): the way in per storey, tight spots amber, the pinch point red; never prints or exports
    ├── canvas-2d/opening-symbol.ts      Door swings and window double lines on the plan, minimap and blueprint
    ├── canvas-2d/plan-edit.ts           What only the on-screen plan draws while editing: wall draft, selected wall, zone handles, and their hit tests and drag maths
    ├── canvas-2d/safe-overlays.ts       Colour-blind-safe plan marks (#1182): the collision hatch, the warning dash, the heat map's tint and legend bar
    ├── canvas-2d/plan-measure.ts        The measure tool on the plan (#921): the points and the snapped tip (edit layer), the pinned dimensions (plan and blueprint) and their hit test
    ├── canvas-2d/plan-notes.ts          Plan notes (#1181) as cards on the plan and blueprint (never a thumbnail), the picked and dragged note, the Show notes switch (the editor's plan only, never a print), and their hit test
    ├── canvas-2d/plan-checks.ts         The plan checks on the editor's plan only (#1107, #1108): the kitchen triangle with its leg lengths, narrow aisles, door clashes, and while switched on the access marks and step-free routes
    ├── canvas-2d/plan-zoom.ts           The on-screen plan's view zoom and pan (pinch, wheel, double tap back to the fit): view state over the fit, kept per canvas
    ├── canvas-2d/electrical-plan.ts     The electrical layer on the plan (#1112): symbols with a halo, dashed switch links, the legend box
    ├── canvas-2d/stairs-symbol.ts       Stair treads + climb arrow, stairwell voids on the floor above
    ├── canvas-2d/sun-hours-overlay.ts   Sun-hours room tints, labels and the "approximate" legend on the plan (#1106)
    ├── plotcraft/icon.tsx               PlotCraft SVG icon set for UI panels (no icon library)
    ├── plotcraft/tokens.css             PlotCraft design tokens (colours, type, spacing, glass) and HUD classes
    ├── plotcraft/type-floor.ts          Small label sizes, tight line-heights and caps tracking through the hi/zh/ja floor tokens (#1148)
    ├── assets/people-rb.glb             The first two people, a woman and a man from Microsoft Rocketbox (MIT), and every body's clips, see assets/README.md
    ├── assets/people-rb-more.glb        Six more people, three women and three men (meshes and rigs, no clips), fetched after people-rb.glb
    ├── assets/people-rb-clips.glb       The everyday clips (meals, sitting down at a table from the side and getting up, the desk, phones, a yawn, chats, cooking, the stroll, setting off, stopping and quarter turns), one set per skeleton on a bare rig, fetched with people-rb-more.glb
    ├── assets/people-rb-work.glb        Five people in work clothes (#1207: delivery, business, builder, paramedic, pilot), meshes and rigs, fetched only when a career client, the delivery or the builder shows
    ├── assets/people-rb-children.glb    Two children (#1197: girl, boy), meshes and rigs of their own, fetched only when a career household's child shows
    ├── assets/people-rb-sharp-female.glb, people-rb-sharp-male.glb, people-rb-sharp-female2.glb, people-rb-sharp-male2.glb, people-rb-sharp-female3.glb, people-rb-sharp-male3.glb, people-rb-sharp-female4.glb, people-rb-sharp-male4.glb  The eight people's sharp bodies, one file each (the unsimplified mesh, 1024 px maps, no clips), fetched only in photo mode and face to face in EXPLORE (#1208)
    ├── assets/people-source.json         The rocketbox-threejs release the people files were built from, its index's and archives' SHA-256 and the files' own (written by build-people-rocketbox.mjs --release, #1213)
    ├── assets/person-portraits.webp     The eight bodies' portraits, one 96 px cell each in PERSON_BODIES order, for the person picker and the catalogue card (scripts/build-person-portraits.mjs)
    ├── hooks/
    │   ├── layout-reducer.ts            Action union + reducer (withActiveFloor)
    │   ├── use-layout-store.ts          Zustand store (reuses the reducer) + selectors
    │   ├── editor-view-store.ts         Per-editor Zustand store: view settings, catalog search, game mode, time auto-cycle, the length unit (per browser, never in the house, #725), lamps and TVs switched in EXPLORE (session only, #910)
    │   ├── use-editor-view-session.ts   The editor's view session: its view store (a tour opens in EXPLORE, #722), the view but for the time of day (#148), walk/EXPLORE/DESIGN flags, and playCue, the one sound-and-buzz site (#687)
    │   ├── use-layout-state.ts          Adapter over the store (activeFloor, actions)
    │   ├── use-three-scene.ts           Renderer / controls / RAF lifecycle
    │   ├── use-editor-scene.ts          The 3D scene with the editor's handlers: twist as one undo entry (#689), walker tap (#906), a wall press picking its face, nothing edited in EXPLORE; the offline worker and visit count after the first frame
    │   ├── use-scene-effects.ts         Keyed scene-rebuild effects
    │   ├── use-item-drag.ts             Drag fast-path + camera wall-seat on drop
    │   ├── use-item-commands.ts         Rotate, twist, remove, duplicate, copy/paste, nudge and lock on the selection, with their refusals and cues
    │   ├── use-floor-keep-out.ts        Porch + stairwell keep-out for collisions, memoised (#285, #372)
    │   ├── use-storey-collisions.ts     The editor's one collision pass over the active storey, and the same ids tagged with the storey for room goals and scores (#903)
    │   ├── use-canvas-2d-interaction.ts 2D plan select/drag + zone-draw via the renderer's inverse transform
    │   ├── use-item-placement.ts        Snapping + wall-aware catalog placement
    │   ├── use-import-export.ts         Screenshot / GLB / share link / JSON import
    │   ├── use-usdz-export.ts           The USDZ button (#937): build, then a real `rel="ar"` link the player taps (blob URL revoked on rebuild, edit, unmount); one-tap download elsewhere
    │   ├── use-webxr-ar.ts              AR on Android (#1119): the session code and engine loaded on the press, the session asked for first, one session at a time, ended with the editor
    │   ├── use-file-drop.ts             The page-wide drop target for house and backup files, and the installed app's launch queue (#934)
    │   ├── use-house-file-opening.ts    The editor's house-file opening (#934): the page drop and the launch queue with one lock reason (tour, then EXPLORE, then photo mode) and one refusal cue
    │   ├── use-photo-mode.ts            Photo mode: html[data-photo], the key guard, and the 2x capture through renderer.render + toBlob, downloaded or kept in the album (#626, #912); shot presets, with the scene's hour, weather and clock put back as it ends
    │   ├── capture-host.ts              The editor's scene refs, view store and house handed to the shutter's clip and 360° buttons (`useCaptureHost`), read as they act (#1118, #1120); the capture-busy flag the shutter waits on and the made-clip question before Done
    │   ├── use-capture.ts               Clips and 360° from photo mode (#1118, #1120): poses each step, stops the clock, walls up for the walk, holds the editor's frame loop while a clip draws its own frames, stops on Cancel, a resize or a lost context, puts camera, controls, canvas size and view back at the end or at once on unmount; panorama to download and album; start and outcome announced once
    │   ├── use-editor-photo.ts          Photo mode as the editor runs it: the scene's hour and weather from the view store, shot presets writing them and framing the camera (#912)
    │   ├── use-photo-album.ts           One house's album photos, newest first, kept current across saves and deletes (#912)
    │   ├── use-walkthrough.ts           Walkthrough: PointerLock + WASD, touch look + stick, stairs, doors, sitting, floor changes
    │   ├── use-delivery-visit.ts        Draws the delivery (#1207) on the frame budget with the walkers on (not in the plan, a move-in or reduced motion): fetches the work clothes, walks the route with a parcel, sets it down, knocks (the doors' sound), walks back out, then goes; a body for the player and the walkers (`setVisitorBody`), hidden while an upper storey is active, ended by a change to the site under its route
    │   ├── use-builder-visit.ts         Draws the builder (#1207) on the frame budget while `builderVisitWanted`: fetches the work clothes, stands beside each wall the tool draws on the active storey (`wallToVisit`), knocks (the doors' sound) and looks round, goes 20 s after the last wall, when the tool closes, the storey changes or their spot no longer stands (`spotStillStands`); a body for the walkers while no delivery holds the place, taken back after it
    │   ├── use-people-model.ts          Loads the people files the first time a person or a walker needs them, people-rb.glb then people-rb-more.glb and people-rb-clips.glb; returns the load stage (walkers are dressed at 2, take the clips in place at 3)
    │   ├── sharp-capture.ts             Captures and the sharp people (#1208): a photo waits up to 1.5 s for bodies in frame still loading, a 360° sharpens all round its eye, a clip keeps the set it started with
    │   ├── sharp-people-runner.ts       The sharp people at work (#1208), loaded lazily with the swap code: four checks a second on the frame budget, the captures' probe, and everything freed on stop
    │   ├── use-sharp-people.ts          Whether people are sharp now (#1208), and the lazily loaded runner (sharp-people-runner.ts) while photo mode or EXPLORE lasts
    │   ├── use-imported-models.ts       Pins the imported models the house names and says once when one isn't on this device (#1179)
    │   ├── use-npcs.ts                  Animated walkers per storey (keyed by floor id, parked while not drawn): spawn, route-following step, re-route on floor edits; giving way, sitting, activities and their clips, chats in turns, waving at the player, faces
    │   ├── use-pet.ts                   The pet in EXPLORE (#1123): loads its runtime with import() while a pet is placed, steps it on the frame budget
    │   ├── pet-runtime.ts               The pet's runtime (#1123, lazy): hides the placed pet, walks the figure on the walkers' nav (out through a pet flap in garden hours), parks it with its storey (the placed pet shows meanwhile), shares its body with the walkers and the player and steps out of the player's way, never stopping in a doorway
    │   ├── use-weather.ts               Rain / snow clock on the frame budget
    │   ├── use-extra-people.ts          Fetches an on-demand people file (work clothes #1207, children #1197) when a household that has one arrives, and says whether it is pending, in or failed
    │   ├── use-scene-clock.ts           The time of day: the auto cycle (a quarter hour per 250 ms) and the stable step for `[` / `]` and the walk HUD's clock (#688)
    │   ├── use-ambience.ts              Rain on the roof, footsteps, birds, crickets and doors in EXPLORE, the sound tile's third setting (#911): steps and calls on the frame budget, muted while hidden
    │   ├── use-camera-presets.ts        Iso/top/front/corner + fit + focus; frames the house on compact screens; the camera pad's orbit and zoom; the floor switch's eased slide to the new storey (#930)
    │   ├── use-editor-camera.ts         The orbit camera as the editor frames it: the presets, Fit and Focus with the roof in view while it shows, and F looking past what covers the item (#783)
    │   ├── plan-calibration.ts          The traced plan's calibration session (#726): points picked, length step, move step, house corners and size offer
    │   ├── ground-draw.ts               The garden-surface tool (#924): which kind a drag on the plan lays, or off
    │   ├── plan-note-tool.ts            The plan-note tool (#1181): on or off, the Show notes switch, the note in the editor and the one dragged; sets the drawing mirrors and repaints the plans
    │   ├── delivery-store.ts            The delivery check on show (#1109): item, house and result in a module store; the plan reads its overlay at paint time
    │   ├── plan-checks.ts               The plan checks' view state (#1107, #1108): access marks on or off (loaded on first use), the rule set, the kitchen triangle on or off, the line tapped (cleared on a storey change or a house load); frames a tapped finding (3D camera or plan zoom)
    │   ├── plan-overlays.ts             The editor's own overlays' code on first use (sun hours, electrical layer, plan checks, delivery route): loads with the first plan paint or the sun tint, then repaints the plans
    │   ├── plan-overlays-chunk.ts       That chunk: the overlays' plan drawers and the sun hours' figures and 3D tint
    │   ├── lazy-part.ts                 A piece that loads on first use (#732 budget): renders at once once loaded (no suspended frame), nothing until then or when the load fails; nothing loads before the first frame, every part is fetched when idle after it; `loadOptionalChunk` marks the chunk's scripts optional, so a failed load never sets off the chunk-recovery reload (also used by takeoff-lazy, career-lazy, the delivery and access checks)
    │   ├── catalogue-picks-store.ts     Favourites and recent pieces (#1116): one store, written only after a change and never in a tour
    │   ├── eyedropper.ts                The pipette's store (#1116): who holds it, whether a layer listens, blocked in EXPLORE, photo mode and the walk
    │   ├── use-eyedropper-layer.ts      The pipette's presses (#1116): capture-phase, taken on release, two fingers hand over to the camera, put down by any other tool
    │   ├── show-me.ts                   "Show me" requests (#931): the drawer's opener, the drawer and the mode panel each open their part; then the place's `data-show-me` mark is focused and outlined; nothing in a tour
    │   ├── scene-occluders.ts           Reads the HUD occluder rects: the 3D free region, the 2D plan insets and padding, the plan-gesture flag
    │   ├── use-camera-vision.ts         Vision-cone sweep on the frame budget
    │   ├── use-scene-life.ts            What moves on its own: the walk and its exit back to the mode before EXPLORE, walkers and the people model, weather, camera cones; the clock ref the walkers read (#907); the door swinger, for the player and the walkers (#908)
    │   ├── use-seasons.ts               The season on the lot (#1121) and each new day's weather while the cycle runs in EXPLORE (never over a picked one); `useGardenLooks` for the furniture effect (season and growth)
    │   ├── use-house-season.ts          The house's season and where it comes from (the site's date, else today's with the device switch, else none), without the engine
    │   ├── garden-store.ts              What the garden wants now (#1121, #1122): the season for the snowman, the beds' care; the walk asks it before a chore; its own key per house id, merged on write, never written in a tour (dropped when the tour ends)
    │   ├── use-garden.ts                The garden's life (#1122): plants kept in step with the house, the clock run only by the time cycle in EXPLORE (not a slider drag), written on pagehide
    │   ├── use-history.ts               Snapshot undo/redo
    │   ├── use-editor-history.ts        The editor's undo and redo: restore on the change's storey (#578), earn nothing (#450), read the step out (#929)
    │   ├── use-editor-keys.ts           The editor's keyboard: what each key does, the status line for keyboard edits (#929), PgUp/PgDn, and the update prompt (#933), all waiting out a drag or a wall gesture
    │   ├── use-achievements.ts          Unlock detection; `markLayoutLoaded()` after a whole-house load (#450)
    │   ├── use-storage-persist.ts       Asks `navigator.storage.persist()` after the first real edit of a session (not a load); a no is asked again, Firefox only after a week (#928)
    │   ├── use-backup-reminder.ts       The backup reminder (#928): counts edit days, looks once a day per tab after the player pauses, waits out EXPLORE, photo mode, the drawer and modals, never in a tour; `downloadBackup` (async, records only a complete file), the one-file backup it and Storage & backup share
    │   ├── use-load-template.ts         A template over the house through the whole-house load path (Templates panel, start chooser)
    │   ├── use-start-challenge.ts       A challenge brief's empty house through the whole-house load path (#909)
    │   ├── use-start-cozy-prompt.ts     A cosy prompt's shell through the whole-house load path (#1124)
    │   ├── use-start-commission.ts      A client's commission through the whole-house load path, recorded as the career's active one (#1022)
    │   ├── commission-offers-store.ts   Whether the commission offers are open, for which level and seed: openCommissionOffers / closeCommissionOffers, and notifyBriefStarted (a commission or challenge started: the phone drawer closes) (#1022)
    │   ├── use-quick-job.ts             startQuickJob(): the quick job's studio through the whole-house load path (#1029); useQuickJobStarter connects it to the editor
    │   ├── use-move-in-reveal.ts        The move-in reveal (#1030), loaded with the career's chunk: handOverCommission (a practice run is never refused as paid before), the driver (owns the screen: html[data-reveal] hides the HUD, house keys stop, Escape skips; EXPLORE on the ground storey, glide to the front door, household arrival for the walkers, the clock 07–23, star cues, before/after album photo; another house ends it; the view, storey and camera restored)
    │   ├── move-in-reveal-store.ts      The move-in reveal's state (#1030), apart from its driver so the first load carries only this: playMoveIn / skipMoveIn / finishMoveIn, useMoveInPlaying / useMoveInArrival for the HUD and the walkers, afterReveal (the photo notice waits for the rating card to close)
    │   ├── use-hand-over.ts             The hand-over wired end to end: the commission card's Hand over (`useHandOver` → handOverCommission: the house's commission, runMoveIn with wishResults, refused for an id already in the history) → the reveal → its Continue settles (`settleHandOver`: finishCommission, the pay and a new level said, a daily brief's streak and result card); `revealTexts` (names and lines)
    │   ├── career-fixtures.ts           Runtime-check hooks for fixture commissions and results, only in a build made with NEXT_PUBLIC_CAREER_FIXTURES=1 (#1029, #1030)
    │   ├── use-first-steps.ts           Getting started session: steps done (edits, `markFirstStep` for walk and share), stored with the offered/dismissed card (#721)
    │   ├── use-whats-new.ts             What's new session (#931): closed, offered once after an update, or asked for from Help; `whatsNewMounts` keeps it out of tours, EXPLORE and photo mode
    │   ├── use-set-game-mode.ts         DESIGN / FURNISH / EXPLORE switch with what it brings along (mode panel, First steps card)
    │   ├── use-recent-colors.ts         Persisted LRU colour palette
    │   ├── use-device-view-choices.ts   Per-device view choices read in once mounted: render quality (#760), haptics switch (#687)
    │   ├── use-keyboard-shortcuts.ts    Centralised key handling
    │   ├── use-announced-keys.ts        Nudge, turn and lock keys that say what they did once the keys settle (#929); a waiting line goes with the selection
    │   ├── use-shortcut-handlers.ts     What each editor key does; Escape steps back one thing at a time (held wall, draft, wall tool, picked pin, distance tool, garden surface, zones, selection)
    │   ├── use-keyboard-placement.ts    Enter-on-tile placement session, tile click → ghost pick-up, roving tile focus
    │   ├── use-placement-ghost.ts       The ghost in hand: follows the pointer in 3D and 2D, click/tap places (#463 d), a drag lays a run (#915)
    │   ├── use-editor-ghost.ts          The ghost with the editor's rules: collision tint (door tracks, #1034), reveal setback (#758), outside side and shutters, runs and their refusals (#915), garden ground; a mode switch puts it down
    │   ├── use-placement-flow.ts        Catalogue placement as the editor runs it: snapping with the wall buzz, drags dropped in EXPLORE, one cue and undo step per add or run, the keyboard session, a soft-budget yes landing late (#649)
    │   ├── use-dialog-focus.ts          Overlay focus: move in, trap (with companions), Escape, restore
    │   ├── use-back-dismiss.ts          Android back closes the top surface (Escape dialogs, then drawer, then item sheet) via one CloseWatcher, in Escape order (#926)
    │   ├── use-shift-held.ts            Whether Shift is down, for tools that read it between pointer events (#723)
    │   ├── use-wall-edit.ts             The gesture of moving a selected wall, in both views: preview per move, one dispatch on release (#718)
    │   ├── use-wall-move.ts             Moving a selected partition (#718): one undo step and cue per move; paintWallGhosts draws the 3D ghosts once the scene exists
    │   ├── use-plan-zones.ts            The zones as the plan shows them: the zone picked in zone mode (none in EXPLORE), rooms to name (#719), room scores and cosiness badges while the plan shows (#905, #1125)
    │   ├── room-mood-module.ts          Loads lib/room-mood.ts on first use (`useRoomMoodModule`, `roomMoodModule`) for the plan, zone chip, Statistics and walkers (#1125)
    │   ├── use-room-stamp.ts            The room stamp in hand: ghost under the pointer, click to drop, drag to size (#724)
    │   ├── use-room-transfer.ts         The room transfer commands (#925): plan, hard budget, history step and the one cue per move, mirror, copy or paste
    │   ├── use-selection-actions.ts     The selection: primary, extras, selected wall; the ghost-selection guards, group expansion, custom sets (#117, #154, #224)
    │   ├── use-wall-draft.ts            The wall tool: draft anchor and snapped tip, typed length, room stamp in hand, resets on a tool or floor change (#723, #724)
    │   ├── use-measure-tool.ts          The distance tool's points and snapped tip, in both views; reset on a tool or floor change (#341, #921)
    │   ├── use-editor-measure.ts        The distance tool as the editor wires it: the picked pin's chip (Unpin outside EXPLORE), an empty-floor click to the wall tool first, then a point (#341, #921)
    │   ├── use-event.ts                 Stable-identity callback that runs the latest handler (memoised children)
    │   ├── use-stable-handlers.ts       useEvent for a set of handlers: one object of stable functions running the latest handler, for the memoised drawer and HUD (#3)
    │   ├── use-sidebar-state.ts         The side drawer: closed at first, a stable collapse, folded away on a phone when a commission or challenge starts (#1022)
    │   ├── use-editor-chrome.ts         What the orchestrator hands the scene chrome: a dropped catalogue tile placed and selected (never in EXPLORE), the walk HUD's props, the hovered item, the memoised editor context value
    │   ├── use-exploring.ts             Whether the editor is in EXPLORE, and the hint on the house-editing controls it turns off (#643)
    │   ├── use-tour-phase.ts            The shared-link tour's phase as React state (#722)
    │   ├── use-tour-session.ts          The shared-link tour in the editor (#722): EXPLORE held while it lasts, DESIGN after; the banner's Plan, Walk through and Keep a copy; What's new offered only outside a tour (#931)
    │   ├── use-career.ts                The career save as React state, and what it locks in game mode: catalogue tiles, the storey limit (#1025, #1026)
    │   ├── use-t.ts                     The translate function for a component, re-rendering on a language change (#1038)
    │   ├── use-service-worker.ts        Registers the offline worker once the first frame is on screen (#933)
    │   ├── use-blob-sweep.ts            Runs the clean-up of unused images and models (#1269) once per page load, 30 s after the start; never in a tour; hands over what the tab's memory names when asked (house on screen, undo and redo steps, clipboard) and deletes nothing in a page load that raised an Undo notice
    │   ├── use-visit-count.ts           Sends the anonymous page view once the first frame is on screen and the page is idle, with the path from the hash it opened with (#1037)
    │   ├── use-update-prompt.ts         "A new version is ready · Reload", or "This tab is on an older version" after another tab updated, only in a calm moment (no drag, dialog, text field, EXPLORE, photo mode, walk, ghost, wall draft or drawing), again after 30 min, 3 at most; Reload saves first and names a newer save (#933)
    │   ├── roving-keys.ts               The arrow keys of a tablist or radio group: one tab stop, arrows activate (#434, #646)
    │   ├── use-refusal.ts               `refuse(message)` for store-reading panels: the refused cue (muted with the sounds) and an error notice (#588, #642)
    │   ├── use-half-wall-guard.ts       Refuses, with the reason, a size, sill or type that would make a door, window or camera rise above its half wall (#1178)
    │   ├── use-media-query.ts           matchMedia as a hook (false on the server)
    │   ├── use-app-mode.ts              The mode in React (#1036): useAppMode, useToolShown / useToolFilter / useCatalogShown (#1028), useSwitchAppMode (parks the shown house, opens the other mode's by the load rules), useSettleParkedHouses
    │   ├── use-apple-keys.ts            Whether keys are written the Mac way (⌘, ⇧); false on the server (#932)
    │   ├── use-reduced-motion.ts        The OS reduce-motion setting as a hook (gates weather, walkers, cone sweep)
    │   ├── use-pausable-timeout.ts      Countdown that pauses and resumes with the time left (toasts)
    │   ├── use-scroll-cue.ts            data-scrollable / data-more-before / -after on a HUD scroller (#426)
    │   ├── use-edge-var.ts              Publishes an element's top or bottom edge as a CSS variable (#308); places the touch row in the top bar
    │   ├── use-sheet-inset.ts           --pc-sheet-height while the phone item sheet is open (mode bar rides above it)
    │   ├── use-house-loading.ts         The loads the editor makes on its own: the opening house (a share link's as a tour), a toured house kept (#722), another tab's save (#123), each by the load rules
    │   └── use-layout-persistence.ts    Hydrate (share → local) + auto-save + cross-tab notice; save status in its own store
    └── panels/                          Presentation (most use context)
        ├── lot-badge.tsx                Top-left lot name, the house menu's 🌐 button + sidebar toggle
        ├── house-menu.tsx               The house menu (#1036): language, Game or Home builder, game mode's "show every tool" (#1028)
        ├── language-picker.tsx          The language controls (#1038): LanguageRadios (View options' own row), LanguageSelect (start chooser, house menu)
        ├── sidebar-drawer.tsx           Full sidebar with 4-tab panel layout
        ├── sidebar-tabs.tsx             Build / Buy / Style / Manage tabs
        ├── build-tools-panel.tsx        Bottom-left glass panel (mode's categories + wall tool)
        ├── bottom-hud.tsx               The bottom HUD row: build tools, camera pad, catalog strip, the wall tool's panels
        ├── catalog-strip.tsx            Bottom-centre drag-source tile row
        ├── cctv-menu.tsx                Camera-type picker (five types) for the catalog strip and the Buy tab
        ├── mode-panel.tsx               Bottom-right EXPLORE / DESIGN / FURNISH + stats
        ├── view-options.tsx             View menu: distance tool, labels, heatmap, outdoor, snapping
        ├── item-context-popover.tsx     Floating per-item editor on selection; a bottom sheet on small screens
        ├── color-swatch-picker.tsx      Shared swatch + recent-colours picker
        ├── eyedropper-button.tsx        The colour picker's pipette (#1116)
        ├── variant-dots.tsx             Colour dots on a catalogue tile, and the per-tile colour picks (#621)
        ├── person-picker.tsx            A placed person's body and pose pickers (#1201, #1202) in the popover and the resize panel, the catalogue card's portrait
        ├── slider-row.tsx               Shared label + range + readout row
        ├── floor-switcher.tsx
        ├── walls-panel.tsx
        ├── zones-panel.tsx              Room zones: list, rename, recolour, delete, draw toggle, name a detected room
        ├── roof-panel.tsx
        ├── site-panel.tsx               Slope, neighbours + street, frontage, entrance
        ├── sun-site-panel.tsx           True sun (#1106): latitude or city, street bearing, sun-hours switch; the date slider beside the hour
        ├── extensions-panel.tsx         Exterior extensions (#1117): a cover per garden surface, balconies on the active storey (wall, width, depth, position, remove)
        ├── season-line.tsx              The season the house is in and where it comes from, under the date slider (#1121)
        ├── grounds-panel.tsx            Garden surfaces (#924): pick a kind to lay on the plan; list with kind, size, remove
        ├── room-settings-panel.tsx
        ├── furniture-catalog-panel.tsx
        ├── placed-items-panel.tsx
        ├── item-resize-panel.tsx
        ├── stair-headroom-note.tsx      Warning in the stairs controls when a flight is short of headroom
        ├── switch-links.tsx             A light switch's lights (#1112): a tick per lamp on the storey, in the item popover; off in EXPLORE
        ├── item-rest-row.tsx            A small item's surface (#1115): what it stands on and Put on the floor, in the item popover
        ├── item-photo.tsx               A frame's, TV's or rug's own photo in the item popover (#1111, loaded with lazy())
        ├── surface-image.tsx            An image as a floor, outer-wall or partition finish with its real tile size, in the paint panel (#1111, loaded with lazy())
        ├── user-image-picker.tsx        The file button both use: shrink, keep, refuse or warn when kept for this visit only (#1111)
        ├── delivery-check.tsx           "Check delivery" on a large item's card: runs the route check, opens the plan, says "likely fits" or names the first pinch point (#1109)
        ├── align-panel.tsx
        ├── templates-panel.tsx          Template select and the Challenges list (#909)
        ├── challenge-chip.tsx           The brief's checklist, pinned under the house card, ticking off live; none in a tour or on a walk, hidden under a top chip (#909)
        ├── cozy-prompts-panel.tsx       Cosy prompts in the drawer under the templates and challenges, both modes, with what sets them apart and which are finished (#1124)
        ├── cozy-prompt-chip.tsx         Mounts the cosy checklist while the house has a prompt, never on a walk; loads the card on first use (#1124)
        ├── cozy-prompt-card.tsx         The cosy checklist: soft ticks and I'm done, which records the prompt, frames the room (onFit) and opens photo mode on the album (#1124)
        ├── commission-card.tsx          The commission card: household, funds left, wishes ticking off live with what each lacks, Hand over (onHandOver); none in a tour or on a walk (#1022)
        ├── commission-offers.tsx        The three clients' offers, pick one; CommissionOffersHost, opened through openCommissionOffers() (#1022)
        ├── move-in-reveal.tsx           The move-in reveal's card: clock and the day's lines with Skip, then the one rating screen, the move-in card (move-in-card.tsx) with its stars landing one by one; Continue ends the reveal (#1030)
        ├── career-hud.tsx               Game mode on the scene (#1036): `GameCommissionCard` (the commission card with Hand over while its commission is still to hand over) and `CareerHud` (otherwise: the daily brief's card or its result card, and the clients' offers); never in a tour, on a walk or during the reveal
        ├── career-layer.tsx             The career on the scene as one on-demand chunk (#1036): the commission card, the daily brief and the offers, the quick job's hints, the reveal's card with its driver (with it the move-in day and the critic)
        ├── career-lazy.tsx              Loads the career's chunks (career-layer, career-panel) through React.lazy, in game mode only and after the first frame (the career screen when idle); free build loads none
        ├── quick-job-hints.tsx          The quick job's two-step hint chain under the top pills; connects startQuickJob to the editor (#1029)
        ├── themes-panel.tsx
        ├── library-panel.tsx
        ├── design-options-panel.tsx     Design options (#1113) in the Manage tab: Make an option (or keep an unattached house as one), open (a whole-house load committed with the main save like a mode switch, history cleared) or delete one, Compare; hidden in a tour
        ├── option-compare-dialog.tsx    The compare view (#1113, loaded on demand): two plans by the pure renderer at one scale, no zoom; a swipe divider on phones; the delta table
        ├── share-qr-dialog.tsx          The QR code dialog (#1177, loaded on demand): dark on white with its quiet zone in every theme, the link to copy, or the reason there is no code
        ├── share-qr-entry.tsx           Export & share's QR entries (#1177): QR code, and AR on your phone where AR can't start here (not on phones)
        ├── career-panel.tsx             The career screen (#1025): earnings, reputation and level with what the next opens, finished houses with a plan thumbnail, reopened read-only (a share-link tour in a new tab) or as a copy (a new library entry, opened like a library load); in the Manage tab in game mode, with the clients' offers under the totals
        ├── recovery-entry.tsx           History rows for kept recovery copies: restore, download, delete
        ├── sets-panel.tsx
        ├── my-furniture-panel.tsx       My furniture (#1110): the player's own pieces in the Buy tab, placed through the catalogue's add; the new-piece form
        ├── model-import-form.tsx        Import a 3D model (#1179) inside My furniture: pick a GLB, refusals with their reason, name, real size (proportions kept), category, price
        ├── statistics-panel.tsx
        ├── room-mood-section.tsx        Statistics' cosiness rows: each zone's hearts and reasons, from the held editor (#1125)
        ├── takeoff-panel.tsx            Materials estimate under Statistics (#1105): per-room lines, the rates editor (one undo step per committed rate), total, CSV and print
        ├── shopping-list-panel.tsx      Room-by-room shopping list (#1127): bought ticks and notes stored apart from the house, totals, copy as text, print
        ├── takeoff-lazy.tsx             Loads the estimate and the shopping list as their own chunk, under Statistics
        ├── lazy-panels.ts               The design options, plan checks, my furniture, sun site, cosy prompts panels, the delivery check, switch links, cut-outs button and pipette button, each a chunk of its own (hooks/lazy-part.ts)
        ├── cutouts-print-button.tsx     "Print furniture cut-outs" inside the print-to-scale options (#1126): the selection, else every item the plan prints
        ├── webxr-ar-buttons.tsx         "View in AR" (the house at 1:50) and "This item in AR" (one selected item at 1:1) in the Actions card (#1119, its own chunk)
        ├── webxr-ar-entry.tsx           The AR buttons' entry in the first load (#1119): the `immersive-ar` probe after mount (nothing loads without `navigator.xr`), the buttons' chunk only where it says yes and Quick Look isn't offered
        ├── plan-checks-panel.tsx        Manage card (#1107, #1108): Check access (rule set, findings, step-free routes, tap to frame, guideline note) and the kitchen work triangle
        ├── storage-panel.tsx            Manage card: storage meter, delete restore points / saved layouts, back up and restore everything, kept-by-browser and last-backup lines, the reminder switch (#615, #620, #928)
        ├── file-drop-overlay.tsx        Shown while a file is dragged over the page: what dropping it does, or why it can't (#934)
        ├── header-stats.tsx
        ├── first-run-cards.tsx          The welcome, Getting started (#721) and What's new (#931) cards, each kept out of tours as before
        ├── selection-popover.tsx        The selected item's popover with its collision line and door swing note, from the editor and selection contexts
        ├── header-stats-bar.tsx         The header stats' box at the top centre, between the title badge and the pills (#299, #381); the save status's only subscriber (#3)
        ├── time-of-day-panel.tsx
        ├── camera-presets-panel.tsx
        ├── camera-pad.tsx
        ├── touch-mode-toggle.tsx        Touch camera buttons: orbit / pan, zoom, fit
        ├── floor-pill.tsx
        ├── room-shapes-panel.tsx
        ├── wall-draw-chip.tsx           The wall tool's status chip and its typed-length field (#723)
        ├── dock-fold.tsx                Fold toggle for the wall tool's panels in the phone dock
        ├── walk-hud.tsx                 Walkthrough HUD: lock-state hints, sit prompt, floor + clock; touch stick and buttons
        ├── move-in-card.tsx             The move-in day's rating card (#1023): stars, score, client feedback (top three each way, #1024), wishes met, the pay by the career store's payFor (nothing for a dealbreaker); the reveal's rating screen, its stars landing as `starsLanded` says; Continue → onDone
        ├── walker-card.tsx              The walker card a tap on a walker opens beside the tap: name, what it is doing, a bar per need, what it can't find (#906); lazy, Escape in the capture phase, back above the item sheet
        ├── wall-display-pill.tsx
        ├── top-right-pills.tsx          The floor pill and wall display at the top right; publishes its bottom edge as --pc-top-pills-bottom (#308)
        ├── wall-paint-panel.tsx
        ├── wall-height-row.tsx          A selected partition's height in the wall popover: Full or Half at a chosen top, refusals from planWallHeight (#1178)
        ├── actions-panel.tsx
        ├── print-options.tsx            Print / PDF button and its folding options (paper, orientation, scale, outdoor, every floor)
        ├── shortcuts-panel.tsx          Shortcut sheet, drawn from the key table (lib/keymap) by context, platform-aware (#932)
        ├── shortcuts-overlay.tsx        The `?` overlay's host (state in lib/shortcut-overlay); loads the dialog on first use (#932)
        ├── shortcuts-dialog.tsx         The `?` overlay: the key table in a focus-trapped modal, closed by ?, Escape, back or the backdrop (#932)
        ├── house-summary.tsx            The house summary's host (state in lib/house-summary-open; loads the dialog on first use) and the house menu's entry (#1182)
        ├── house-summary-dialog.tsx     The house as text in a focus-trapped modal: headings per storey and room, counts as definition lists, furniture as lists (#1182)
        ├── welcome-banner.tsx           First-run start chooser: the language and Game or Home builder first (#1036), then start empty, a template (with its plan), or a random one (#721)
        ├── first-steps-card.tsx         Getting started checklist: each step arms its tool, the next one shows its tips; a thin occluding line on phones (#721)
        ├── whats-new-card.tsx           What's new card (#931): loads the lines when it opens and shows them in Getting started's place (which steps aside); closes quietly when nothing is news
        ├── hud-card.tsx                 The card frame Getting started and What's new share: heading, note, close button, a scene occluder
        ├── minimap.tsx
        ├── plan-thumb.tsx
        ├── achievements-panel.tsx
        ├── achievement-toast.tsx        Unlock toasts, one at a time: above the mode panel on desktop, the toast slot on small screens
        ├── announcer.tsx                The polite `role="status"` node `lib/announce` speaks through, rendered once by the orchestrator (#929)
        ├── overlay-stack.tsx            Shared small-screen column under the pills: save notices, then toasts
        ├── placement-hint.tsx           Key hint chip while a keyboard placement or a ghost is pending (Cancel for touch)
        ├── photo-bar.tsx                Photo mode's shutter: Presets, Take photo, Save to album, Album and Done, the one HUD left on screen (#626, #912)
        ├── capture-tools.tsx            The shutter's Record (orbit, dawn to night, through the rooms; progress, Cancel, Save video, Share) and 360° here buttons (#1118, #1120)
        ├── photo-album.tsx              The album above the shutter: each photo's age, hour and weather, Share (where the sheet takes an image), Download and Delete (#912)
        ├── tour-banner.tsx              The shared-link tour's HUD: the house's name, Walk through, Keep a copy, Build your own (#722); a daily result's score to beat under the name (#1027)
        ├── tour-ar-button.tsx           The AR hand-off on the phone (#1177): View in AR in the tour bar when the page opened with `?ar` and the phone can do AR (Quick Look model built up front, WebXR session code fetched before the tap); a phone with neither says so
        ├── daily-card.tsx               The daily brief's card (#1027): today's client, lot, budget, fee, wishes, the streak, Start today's brief (Play again once played: a practice run, never paid; folded to its title on phones)
        ├── daily-result-card.tsx        The daily brief's result (#1027): stars, score, money left, top reason, a thumbnail, the score to beat, Share result
        ├── daily-score-to-beat.tsx      The tour's score to beat when its link carried a daily result (#1027): under the name, or one line in the phone bar
        ├── daily-stars.tsx              Three stars, the earned ones lit, read out as "2 of 3 stars" (#1027)
        ├── status-toast.tsx             Status chips for notify() — export / share outcomes
        ├── confirm-dialog.tsx           The askConfirm() modal: focus trap, Enter confirms, Escape cancels (#649)
        ├── room-transfer-row.tsx        The zone chip's room row: Select room, then move by arrows, mirror, copy and paste it with its walls (#925)
        ├── zone-name-chip.tsx           Zone tool chip: the draw-mode status and Done (#439), the selected room's stars and what it lacks (#905) and its cosiness with reasons (#1125), then the inline name field
        ├── plan-calibration-chip.tsx    Floor plan calibration chip (#726): pick two points, type the length, drag into place, then offer the house size from two outside corners
        ├── ground-draw-chip.tsx         The garden-surface tool's chip (#924): what a drag lays, Done; ends the tool off the ground floor's plan
        ├── plan-notes-layer.tsx         The plan-note tool's presses (#1181, capture-phase as the pipette's: tap adds or opens, drag moves, one dispatch; a pan or a second finger is handed back to the plan), its chip and the note editor (a dialog)
        ├── plan-notes-panel.tsx         Plan notes in the Build drawer (#1181): the tool's switch, Show notes, the storey's notes to edit or delete
        ├── dev-diagnostics.tsx          `?debug` overlay: draw calls, triangles, geometries, textures, programs, frames
        ├── chip-controls.tsx            Chip buttons + inline name field (no native prompts)
        └── viewport.tsx
```
