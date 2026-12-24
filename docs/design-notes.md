# Design notes

Why the code is built the way it is: the invariants, trade-offs and fixes
behind the modules listed in [architecture.md](architecture.md). Add a note
here, in the same pull request, when a change sets a rule the next change has
to respect.

- **Building, not room.** `RoomLayout` owns `floors[]`, `roof?`, and the
  building footprint; `FloorLayout` owns items, floor colour, and per-wall
  colours. All item-scoped operations implicitly target the active floor
  via the reducer's `withActiveFloor` helper.
- **Snapshot-based undo/redo** works at the layout level, so floor adds,
  alignments, theme application, and individual moves are all reversible
  without bespoke code per action.
- **Every house has an id.** Every new house is "My Home", so the name
  can't tell two apart. The store gives each layout it takes in a random
  `layout.id` when it has none (`withHouseId`), and the house keeps it
  through edits, undo, saves, exports and share links. The restore-point
  ring's 5-minute cadence and its dedupe are scoped by that id, falling back
  to the name only for points saved before ids existed. Entries are looked
  up by a stable entry `id` written once, never by `savedAt`, which may be
  clamped.
- **Framing beside the HUD on small screens.** Below 1101×701 the HUD
  covers much of the canvas, so on load and on FIT the camera fits the
  house inside the largest rectangle no `[data-scene-occluder]` panel
  covers (plus the item sheet while `<html data-sheet-open>` is set),
  computed in `lib/scene-insets.ts`. A container tagged
  `data-scene-occluder="children"` counts its visible children instead of
  its own box. The framed box is the footprint up to the eaves, plus the
  roof's rise and eave overhang whenever the roof shows (walls up, on the
  top storey or with every storey shown). Only a sliver of a free
  rectangle (under 64 px on a side) falls back to the whole canvas; a
  small but real band, such as the strip a landscape phone leaves above an
  unfolded Paint panel, frames the house small rather than under the
  panels. The one other fallback is a safety net for a mis-measured
  occluder: a footprint framed under 48 px on its long side, when the whole
  canvas would frame it at least twice as large. The orbit target stays the house centre;
  `camera.setViewOffset` shifts the projection so that centre sits in the
  middle of the free rectangle. Resizes, rotations, HUD changes and a
  change in the framed shape re-frame only while the camera still sits at
  the last framed pose; a moved camera keeps its pose and a resize only
  re-centres the shift on the new free rectangle. Nothing re-frames while
  any pointer is down (tracked by id, released on blur and lost capture).
  A window that stops being compact drops the shift at once, and the
  walkthrough drops it while it runs. Desktop-sized windows keep the
  classic poses untouched. Phones (coarse pointer, screen short side
  ≤ 500 px) also cap the pixel ratio at 1.5 instead of 2: in software-GL
  emulation of a 3× phone an orbit frame took 57 ms at 2 and 37 ms at 1.5.
  A PNG export on a phone therefore comes out at the canvas's backing size
  (585×996 on a 390×664 phone). The pixel ratio is the low tier of
  `lib/render-quality.ts` (#760). Auto keeps every device's pre-tier
  shadow map (2048², radius 3) and full anisotropy, so the default picture
  doesn't change; only an explicit choice moves them: low's 1024² map and
  anisotropy 4 save GPU memory rather than frame time (1024² measured no
  faster than 2048²), high's 4096² (about 64 MB of depth, against 16 MB)
  costs only on the passes that redraw it. A new anisotropy cap reaches the
  textures already built, cached ones included (`three/texture-settings.ts`).
  "Auto keeps the picture" means Auto never loses quality, not that the
  house never gains detail: the v2.2.0 shell detail (room-corner strips,
  door head trims, panelled leaves; #754, #758) shows on Auto on desktop
  and tablet. Phones keep none of the strips, trims or reveals (by device,
  as their Auto is Low); an explicit Low drops them on any device, through
  `setLowShellDetail`. Panelled leaves are geometry merged into the slab and
  show on every tier. Exports ignore the on-screen tier
  (`withoutLowShellDetail`): the file is the house, not the view.
  The settled frame (`three/settled-frame.ts`) is drawn only on an
  explicit High: Auto keeps every device's resting picture too. After
  150 ms with no frame drawn, no pointer held on the scene, no frame job and
  no walk, the loop draws the normal frame again and multiplies GTAO's
  occlusion over it, fading in over six frames (one under reduced motion).
  The normal frame itself is untouched, so the picture while moving is the
  same on every tier and settling only ever darkens; there is no composer,
  offscreen colour target or second tone-mapping path. The depth and normal
  pass is our own: each mesh's material is swapped for a normal material
  of the same side, and unlit, transparent, cut-out, clipped and non-mesh
  objects draw nothing there; then the overlays tagged in
  `three/occlusion-overlays.ts` (selection and wall outlines, the placement
  ghost, camera cones, labels, need bubbles, window and door glass) draw
  black into the same target, and the blend leaves black pixels alone, so
  they keep their colour. An allow-list, not "every non-occluder": the sky
  dome draws full-screen without a depth test and the contact shadows cover
  the floor, and masking those turned the occlusion off altogether. Sky,
  clouds, contact shadows and grids take the occlusion of what lies under
  them. Every swapped material is put back in a
  `finally`, even when a pick or the draw throws. On High the first frame's
  shader warm-up also loads the pass and compiles its programs (the normal
  and mask variants, occlusion, denoise, blend) against the targets they draw
  to, so the first rest doesn't link programs on the main thread. A settle
  broken by a frame nobody asked for cuts back to the normal frame at once:
  fading the occlusion out would draw a stale occlusion over a changed
  scene and add frames to a single redraw. The occlusion works in CSS pixels (long edge
  at most 2048) with two extra denoise rounds; one GTAO denoise left visible
  grain round frames and stairs. A settle broken within a second by a frame
  nobody asked for doubles the quiet time (up to 4 s); a press, wheel or key
  resets it. PNG capture and photo mode render through `renderStill`.
  Measured on an M3 Pro at 2880×1800 (frame time to a 1-pixel read-back):
  normal frames about 9 ms, the computing frame about 16 ms, fade frames
  about 9 ms. The addon chunk is about 8 KB gzip and loads on the first
  rest; first-load JS grows about 2.7 KB, because three's symbols the pass
  uses stay in the shared engine chunk.
- **A press on an item never moves the camera.** The drag handlers take
  `pointerdown` in the capture phase, ahead of OrbitControls, and switch
  the controls off as soon as a drag is armed; a tap hands them back. On
  touch, the moves under the drag threshold used to orbit, and the damping
  glide kept turning the camera through the drag.
- **A pinch that starts on furniture zooms.** A second finger while the
  first one has armed or started an item drag cancels the drag (the item
  goes back, nothing is committed) and hands both fingers to OrbitControls:
  the first press, which the controls never saw, is replayed to them from
  where that finger is now. A later finger of a gesture the camera already
  owns (`isPrimary === false`) never selects or arms a drag. The 2D plan
  has no pinch, but a second finger there cancels the drag the same way.
- **A drag over the HUD holds the item.** In 3D and 2D a captured drag keeps
  getting moves over the panels; `pointerOnCanvas` (inside the canvas box
  and `elementFromPoint` is the canvas) gates them, so the item holds its
  last place on the floor, and a release over a panel or off the canvas
  cancels the drag: the item goes back, with no commit and no undo entry.
  It used to land behind the panel, or far off the lot near the horizon.
- **The 2D plan fits beside the HUD on compact screens.**
  `get2DViewTransform` takes optional occluder insets (`planInsets`, the
  same `[data-scene-occluder]` free rectangle the 3D framing uses) and fits the
  plan in that area, with the margin shrunk to at most 12% of its short
  side. The paint effect and the pointer handlers pass the same insets, so
  `canvasToWorld` stays the plan's only inverse. The insets freeze while
  the phone item sheet is open: the first press on an item opens it and
  hides the catalog and the build tools, and re-fitting to what is left
  would rescale the plan under the finger. The sheet itself is never an
  inset either. The minimap, the blueprint and the thumbnails pass none.
- **Print sheets fit the content, and the person picks the page.** The
  raster blueprint sizes its canvas from `planContentBounds` and paints
  through `render2DTopDown`'s `fitBounds`, the same bounds fit the on-screen
  plan uses (`get2DViewTransform`; `get2DBoundsTransform` is a thin wrapper), so a tree past the walls is
  drawn rather than cut off by the canvas edge (#377). Outdoor items may
  shrink the house to half its room-only size; past that the furthest are
  left off one at a time and listed under "Off the plan" with their
  distance, so one far tree can't turn the house into a thumbnail. The print-to-scale
  route keeps one SVG px at 0.25 mm of paper at every scale and picks the
  finest standard scale whose sheet fits the chosen paper's printable area;
  a fixed scale or orientation is honoured, and a sheet that overflows is
  shrunk in both directions and labelled not to scale (#435). Leaving
  outdoor items off drops the items whose centre is outside the walls
  (wall-mounted ones stay), so a far tree can't force 1:500. Printing every
  floor picks one scale for the union of the floors' content and puts each
  storey on its own page (#405). The opt-in item schedule is an HTML table
  under the title block, not part of the SVG, so it never changes the
  plan's scale and may run onto the next page (#424). The title block is a fixed-layout table whose cells wrap
  anywhere: a long unbroken name would otherwise widen the table past the
  page and the browser would shrink the whole sheet off its scale.
- **The plan fits the whole lot, clear of the desktop HUD (#381).** The
  on-screen plan and the minimap fit `planViewFit` (`lib/plan-view-fit.ts`):
  the room plus every placed item's footprint, the sheet the vector exports
  use, with overhangs under 5 cm snapped back to the walls. A tree a few
  metres from the house is on the plan and can be clicked; an indoor-only
  plan fits exactly as before. Like the blueprint, the house stays at least
  half its room-only size: the outdoor items may widen the fit to twice the
  room on each axis, and on an axis that overflows the items sticking out
  furthest along it (`distanceOutsideWalls` decides what is outside) are
  left out and drawn as edge markers, an icon, the distance and an arrow
  towards the item. Markers on the same bearing fan apart along the edge,
  so each one can be pressed; a press selects the item, whose popover's
  Centre brings it back; Placed Items lists it too. `get2DViewTransform`
  still maps the room's corner, so only its offsets move. On a desktop
  window the plan keeps the classic whole-canvas fit, pixel for pixel, until
  a HUD panel would cover it; then it fits the free rectangle
  (`[data-scene-occluder]` panels plus the header stats, tagged
  `data-plan-occluder` because the 3D framing never needed to clear them;
  not the zone tool's chip, which only grazes the band above the plan) that
  draws it biggest for its shape. Its 20 px margin sits
  under a panel on the right and bottom (a 4 px gap stays), and only the top
  and left keep it, for the room dimensions; a region up to 10% smaller wins
  when it is markedly more central, so a side column can't park the house in
  a corner. Nothing on the plan sits under the catalog strip, the mode panel
  or the header stats, which costs a desktop plan about a quarter to a third
  of its old size on 768–900 px tall windows. The fit is measured once per press and frozen while the
  gesture lasts (`<html data-plan-gesture>`), so dragging an item past the
  walls never rescales the plan under the pointer; the committed drop
  refits it. A panel that moves without resizing (the left column when the
  drawer folds) fires no ResizeObserver, so the observer also re-measures
  after any CSS transition or animation ends, and on the frame after a
  relevant DOM mutation. The library thumbnails still fit the room alone.
- **A plan drag never selects page text (#442).** While a press on the
  plan is armed (an item or a zone), `<html data-plan-gesture>` turns
  `user-select` off page-wide (`app/globals.css`, "2D plan"), so dragging
  across the HUD no longer highlights its labels.
- **3D-only controls say so in 2D (#444).** The wall display pill, both
  floor "All" toggles, and the minimap, walkers and camera-cone buttons are
  disabled on the plan with a "— switch back to 3D view" title, like the
  time controls (#220). Zone drawing is the reverse: the editor's view store
  applies `withViewInvariants` on every change, so leaving the plan by any
  route ends the draw mode, a chip on the plan says it is on (with Done for
  touch), and Escape leaves it like the wall and distance tools (#439).
  A zone made from a detected room (#719) stores its polygon and follows
  its walls: the reducer re-fits it in the step that moved a wall, it has no
  handles, and a rectangle zone is never re-fitted. A zone's own floor
  (#720) is a patch over the slab, less the porch and stairwells, on the
  room's texture grid; the plan shows its colour, as it shows no floor
  patterns at all, and a traced ground floor stays clear. A partition's
  `colorB` exists only while its faces differ: a click picks the face that
  looks at the camera, or on the plan the side of the line pressed, and the
  paint panel's Side A / Side B / Both can change it. Zone names are left off
  when wider than their zone, and on the minimap
  and thumbnails (`thumbnail`) also below 25 px per metre (#433). A lost
  window or pointer capture mid-drag undoes the drag and clears the
  gesture flag. Escape leaves the selection alone during an item drag; a
  held wall it still drops (#718). Outside a drag it backs out one layer
  per press, ignoring key repeats even after the drop (#1285).
- **Schema migrations** are non-destructive. `parseStoredLayout` accepts
  both the current multi-floor shape and the legacy single-floor shape,
  upgrading the latter into a one-floor building. Used everywhere
  external data crosses the boundary (localStorage hydrate, JSON import,
  library load, share URL decode). A stored blob that exists but fails to
  load is copied to a dated `-recovery-<savedAt>-<random>` key before the
  fallback layout's autosave can overwrite it, so validation failures
  never destroy a save. The copy outranks restore points (they yield
  first); when it still can't be written, autosave stays suspended so
  the unreadable save is never overwritten. Untouched houses are never
  kept, and copies are deduplicated by content without the id.
- **Three.js init / teardown is encapsulated.** `useThreeScene` owns the
  renderer, camera, controls, animation loop, resize listener, drag,
  hover, and the parameterised drag-plane Y. It always returns a
  cleanup and cancels the RAF. PNG capture renders a fresh frame
  synchronously before reading the canvas, so `preserveDrawingBuffer`
  stays off and the renderer keeps its buffer optimisations. Scene rebuilds live in `useSceneEffects`.
- **Show or hide before you rebuild.** The roof is built while it is on
  screen and kept, hidden, below the top storey (`setRoofOnStorey`, which
  `applyWallDisplay` honours), so a floor switch flips visibility instead of
  rebuilding every dormer; a roof edit made down there rebuilds it on the way
  back up. Labels and the Wi-Fi/vision overlays key on `lib/overlay-keys.ts`,
  not on every item edit, and the wall-draw preview re-poses one unit box per
  pointer move (#283, #409).
- **One roof shape.** The peak, the pitch multiplier and the gable's ridge
  axis live in `lib/roof-shape.ts`; the roof builder, the dormer fitting
  (`roofSlope`), the street houses and the camera framing all read it, so a
  dormer stands on the slope that is built. Without `pitch` or `ridge` a roof
  is the one it always was. Turning the ridge swaps every dormer to the slope
  across, built or not (north with east, south with west), in the same
  reducer step: two turns give back the exact list, and since dormers that
  shared a side still share one, the swap never stacks one on another.
  Nothing is dropped; a dormer a pitch can't take stays in the house, unbuilt,
  and the Roof panel says so (`unfittedDormers`). A gable coming back with a
  stored ridge moves a dormer off its ends unless another stands in the way.
  Party walls east or west rule out a north–south ridge, which would run our
  eaves into the attached houses; joining a terrace drops one. The matched
  party-wall houses copy our pitch only when one is set (#916).
- **An opening goes with its wall.** Every door and window group is stamped
  with the wall it is cut into (`ownerTag` + `wallId`, from
  `classifyOpeningOwners`, the same map the cuts use), and
  `applyWallDisplay` mirrors that wall's visibility onto it as it does for a
  selection outline, so cutaway and walls-down never leave a frame standing
  in mid-air. Walls are looked up by tag, storey and shell id: every storey
  has a `south`, and a notch wall shares its side's `wallId` for colour, so
  neither key alone finds the wall an opening is cut into. `applyStoreyRange`
  leaves such groups to the display, like walls and partitions, and the
  display keeps a hidden storey's openings hidden even when their wall isn't
  built; the furniture effect re-applies the display after a rebuild, and keys
  on the partitions and the footprint because ownership does. A hidden opening
  stays selectable, as the issue asked, but a pick takes anything drawn along
  the ray first, so it can't block the item behind it (#659).
- **Walking, partitions reach the ceiling.** From orbit a partition stops
  0.4 m short of its storey (`interiorWallHeight`), the room divider seen
  from above. The walkthrough ceiling hangs 1 cm under the plate above, so
  that left a 0.39 m slot over every partition at eye level, with the next
  room and its lamp light showing through. While walking, partitions are
  built to `walkthroughPartitionHeight` (the ceiling line) and rebuilt on
  the way out; the porch back wall has reached its soffit the same way
  since #275 (#656).
- **Nothing hovers, nothing shares a plane with the shell.** The grass plane
  lies `GRASS_DROP` (5 cm) under the ground line with the pavement and road
  stacked above it, so the porch steps and the neighbours' stoops reach down
  to it rather than stopping at the street. A partition end that the snap
  put on the outline (`onFootprintEdge`) stops `PARTITION_END_GAP` short of
  the shell, twice the baseboard's own gap, so neither end face lies in
  the facade's plane. A door flush with a trimmed end has its hole cut to the
  trimmed end too. Rain and snow keep clear of the eaves' overhang as well as
  the footprint, and of the neighbours' columns (`streetDryBoxes`) (#660).
- **A straight stair carries a closed string per side** (`stringerOutline`):
  its top edge follows the nosings a lip above them, it is cut level at the
  floor and ends square under the top nosing. The tilted box it replaces
  hung over the floor at the foot, stopped short of the landing and stood
  proud of the treads (#658).
- **A flight under the roof stops at the attic plate.** The roof starts at
  the top of the walls, so a flight no higher than its storey can't reach the
  slope, at any spot in any style; what it does cross is the attic plate, 1 cm
  under that line (the top tread by 1 cm, the closed string's lip by 4). So on
  the top storey of a house with a roof (`underRoof`, one storey included,
  flat or pitched) `stairRise` stops `ROOF_STAIR_GAP` short of the storey, and
  every other flight keeps its rise. A cap of a whole headroom left a 1 m wedge
  in a 3 m storey and a plate at 2 m, for nothing. The scene, the outline, the
  labels, the GLB export and the walker all read it, so what you see is what
  the walker climbs; a flight with no floor to reach says so in its controls
  (`stairGoesNowhere`) (#654).
- **Overlays never bleach the house.** The vision cone's wedge, light
  volume and scan line blend normally: additive layers stacked over a pale
  wall or floor saturated it to pure white, and a whole wall read as
  missing from the orbit view. The flat wedge and the scan still draw over
  the world (so a rug can't hide them), but the light volume is always
  depth-tested, so a wall between the lens and the viewer hides it (#652).
- **A party-wall neighbour's roof stops at its wall.** Its eaves overhang
  `ROOF_EAVE_OVERHANG` past a 2 cm gap, which put its slope, fascia and
  gutter 0.33 m inside our top storey. The roof meshes of an attached
  immediate neighbour carry a local clipping plane at that house's own wall
  on our side (`clipAtPartyWall`; every roof clones its material, so the
  plane stays on that house, and the renderer has `localClippingEnabled`),
  the gutter along that eave is not placed, and the front and back gutters
  end at the wall (#655).
- **Outer walls.** Each shell wall is one mesh with two single-sided faces back
  to back (`withOutsideFace`), so each lights and shadows from its own side.
  A DoubleSide sheet doesn't flip the shadow lookup's normal offset, which made
  a sun-facing wall shadow itself. A dormer's face and cheeks are built the
  same way (#782); the gable and hipped roofs are wound outward already, so
  their DoubleSide material lights the outside correctly.
- **Walls tile square and run on across storeys.** A wall pattern repeats
  as often per metre up the wall as along it (a 0.6 on v used to stretch
  every pattern 1.67× upward), brick is drawn as real stretchers, and each
  storey offsets its pattern by its height above the ground, so courses and
  laps don't restart at the floor line. A gable's ends are the top storey's
  wall carried up (same colour, pattern and course offset), its slopes run on
  past them as a thin verge with a bargeboard, and the underside of a gable
  or hipped roof is a painted soffit. The hipped roof has a fascia on all four
  eaves; every fascia hangs `FASCIA_DROP` below the soffit's plane (#661).
- **Patterns have relief.** Floor and wall tiles are 512 px on desktop and
  tablet (256 on phones, the quality tier's test), wood is 14 cm boards with
  staggered end joints and a tone per board, and wood, tile, brick, siding
  and panelling paint a height tile on the same layout as their colour. That
  becomes a tangent-free normal map and a roughness map (`surface-maps.ts`),
  cached per pattern and size, not per colour, so gaps, grout, joints and laps
  catch a raking light and a glazed tile shines where its grout doesn't.
  Phones get neither map. The colour masters are capped at
  `PATTERN_CACHE_CAPACITY` (12) per cache (#757).
- **Openings sit in reveals.** Outer walls stay planes, but every door and
  window cut into one gets a lining in the wall's colour (head, jambs, and a
  sill board under a window) running `REVEAL_DEPTH` into the house from just
  behind the wall plane, built and tagged with its wall (so cutaway, walls-down,
  the ghosted storeys and the GLB follow it). The frame stands back
  `REVEAL_SETBACK` inside its own group (`openingSetback`, signed by the item's
  facing), never in its saved position: the plan, collisions and the walker's
  door gaps don't change, and saved houses load as they were. The window's
  sill stays on the wall plane and projects outside. Hung decor over a
  set-back opening (curtains) stands out into the room by just enough to
  clear the frame and lining (`decorStandOff`), in its group too. The skirting
  ends half a board inside each jamb, never in the plane of its face. The
  set-back is part of the furniture build key, the selection outline and the
  placement ghost follow it, and phones get no reveals at all
  (`revealsEnabled`) (#758).
- **Orbit lens.** The orbit camera is 40° (`ORBIT_FOV_DEG`), and the start
  pose, presets, Fit and zoom slider stand back by `ORBIT_LENS_SCALE` from
  their 75° numbers. Walkthrough swaps to 75° on entry and restores it on
  exit, beside the near-plane swap. A far orbit moves its near plane out
  (`orbitNear`) to keep depth precision on big houses, and the moon and stars
  are centred on the camera at draw time (`followCamera`), so a far camera
  never leaves the sky dome. Focus-on-item stays inside the room when a roof or
  a storey is drawn above it (`focusOffset`).
- **Rendering pipeline.** Khronos Neutral tone mapping, explicit sRGB output,
  device-pixel-ratio-aware rendering (capped at 2×), PCF shadows softened
  by the sun's `shadow.radius`, and
  image-based lighting from a PMREM-filtered `RoomEnvironment`. The
  environment, hemisphere, and ambient intensities are driven by the
  time-of-day system and fade through twilight, so nights stay dark. The
  sun's shadow camera is fitted to a box around every shadow caster (house,
  roof, trees, the street). Lamps share a fixed pool of eight point
  lights, given to the lamps on the drawn storeys nearest the viewer (the
  orbit target, or the walker); the pool is drawn only while a lamp is lit,
  so days carry no point lights at all, and its shaders are compiled in the
  hours before dusk, so stepping through dusk and editing lamps don't
  recompile them (a direct jump from day to night compiles once). Procedural CanvasTextures get max anisotropy + sRGB tagging so
  floors and walls don't shimmer at grazing angles in walkthrough mode.
- **Loading.** Nothing is fetched from a third party at runtime: Sora and
  Nunito come from `next/font` (downloaded at build time, served from
  `_next/static/media` with preload links). The page starts the Three.js
  chunks together with the editor chunk rather than after it, so first load
  is two hops, not three; `prefetchEngine` imports exactly the modules
  `use-three-scene` does, so the two share one request per chunk. The UI's dropdowns are native `<select>`s
  (`components/ui/select.tsx`), with no popper or icon library in the
  editor bundle. A chunk that 404s or hangs (stale HTML after a deploy)
  gets one automatic reload per ten minutes from a sessionStorage stamp
  that the head script and `lib/chunk-reload.ts` share; a success never
  re-arms it, so a chunk that keeps failing ends on "Couldn't load the
  app" with a Retry button instead of reloading forever (#499). The head
  watchdog's ready signal comes from the engine import, not the editor
  chunk.
- **Diagnostics.** `?debug` on the URL shows the renderer's counters
  (draw calls, triangles, live geometries, textures, programs, frames
  rendered). It updates from the scene's `onAfterRender`, so it has no loop
  of its own and an idle editor's frame count stands still; without the
  flag nothing is installed.
- **Three.js is imported by name.** Nothing imports the `'three'` namespace
  at runtime: the engine loads `three/three-runtime.ts`, which re-exports
  only the symbols the app uses, and every builder takes that module as its
  `THREE` parameter (`typeof import('…/three-runtime')`). webpack then drops
  the rest of three.js (audio, VR, most loaders and geometries), which cut
  the three.js chunks by about 109 KB raw / 28 KB gz (#411). To use a new
  symbol, add it to the sorted list in `three-runtime.ts`; typecheck reports
  a missing one. Type-only references (`import type * as ThreeNS`,
  `import('three').Foo`) stay on `'three'`, since they cost nothing. The
  addons (OrbitControls, GLTFLoader, GLTFExporter, …) import their own
  symbols by name, so they keep only what they use.
- **Render-on-demand.** The animation loop only renders when OrbitControls
  report movement or something marks the scene dirty (`invalidate()` is
  threaded through the scene-effect, walkthrough, NPC, and camera-preset
  hooks). During walkthrough the loop skips `OrbitControls.update()`
  entirely — the update has no `enabled` guard and would fight the
  pointer-lock camera — and the walkthrough hook invalidates its own
  frames. An idle editor draws zero frames. The shadow map (`autoUpdate`
  off) and the NPC loop only refresh when a caster actually moves, and the
  WebGL context is restored automatically if the GPU drops it. The weather
  loop is the same shape: it runs only while rain or snow is on, and its
  particles never cast shadows, so the static shadow map stays static.
  The decorative loops (weather, walkers, the camera cones' sweep) share
  one frame budget (`three/frame-budget.ts`, #671) ticked by the render
  loop: 30 steps a second, every frame while the frame draws anyway, none
  while the page is hidden. An unfocused but visible window keeps
  animating on purpose (a second monitor, a shared screen), so #671's
  pause on blur was left out. New walkers are posed once outside the
  budget, so they never wait for it in a T-pose. Walkers cast no shadow
  and never recompute the shadow map (#670, after #668's ten a second):
  each stands on a soft disc instead; the rain and snow fall runs
  in the vertex shader from a time uniform that wraps every 600 s without
  a jump (#669); a locked walkthrough draws only
  on a look or a step (#666); and nothing draws while the 2D plan hides the
  canvas (#667).
- **Instanced outdoor scenery.** The suburban lot's high-count scatter
  (grass tufts, shrubs, flowers, road dashes, stepping stones) renders
  through `InstancedMesh` — hundreds of elements collapse to a handful of
  draw calls — and static meshes bake their matrix once (`matrixAutoUpdate`
  off). The 14 perimeter trees are baked into world space and merged into
  one mesh per kind, part and shade (13 meshes, not ~134), which keeps each
  tree's seeded leaf jitter that instancing would lose (#407).
- **Rigged people are cheap to rebuild and to hover.** Every clone draws the
  cached people-rb.glb geometry (`markSharedGeometry`, a WeakSet that
  `disposeObject` skips; not userData, which GLB export would write) and
  its textures (`markSharedTexture`) with its own skeleton and material
  copies, so a furniture rebuild doesn't re-upload a body per person; the
  editor's unmount frees both with `releasePeopleGeometry`. A placed person
  is picked by its item box instead of CPU-skinned triangles (#284).
  Textures follow the same rule (#559): `disposeObject` frees every texture
  a material holds, and three counts users per Texture object, not per
  mesh, so a texture two groups share must be marked (`markSharedTexture`)
  and freed by its module at unmount, or the first group removed deletes
  it under the other. The procedural masters live in `DisposableLruCache`s,
  which hand out clones and are emptied at unmount (`clearTextureCaches`).
  Idle walkers repaint every frame for their breathing but recompute the
  shadow map only while moving, plus the 0.35 s settle after a stop (#400).
- **Doors swing for the walker (#605).** A door's leaf and handle hang in a
  pivot group on the hinge jamb (`DOOR_LEAF_NAME`), shut at rest, so the
  plan, the exports and the GLB never see it open. In EXPLORE the
  walk loop steps `three/door-leaves.ts`: within 1.8 m of a door's centre
  on the walker's storey the leaf opens over 0.45 s, swinging away from
  the walker, and shuts again behind. It is never less open than the
  walker's distance asks, fully open inside 0.9 m, so a sprinter never
  passes through a closed leaf; the collider's door gap is unchanged.
  Only the pivot's `rotation.y` moves (kept groups, #404); the shadow map
  is redrawn once the leaves stop. Since #908 the swinger belongs to
  `use-scene-life` and runs on the frame budget, for everyone: the player
  and every walker shown (their bodies in the `NpcHandOff`, read into a
  reused array). Each leaf follows the nearest person on its storey and
  swings away from that one's side; a door still shutting reopens for the
  next, since it is never less open than the distance asks. They swing in
  every mode while walkers are shown (an opt-in), since EXPLORE's orbit
  view is rare (the walk starts with it); only the leaf turns, so a
  selection or a drag still finds the door item. Turning the walkers off
  with no walk on, or the 2D plan, shuts every door. Under reduced motion
  the walkers stand where they spawned, so only the player opens doors:
  a walker parked by a door never holds it open.
- **Photo mode hides, it doesn't remove (#626).** View options → Photo
  mode (a button in the View heading's row, so the menu keeps its height)
  sets `html[data-photo]`: CSS makes everything in `.pc-world` but the 3D
  canvas and the shutter `visibility: hidden`, so no box moves and the
  scene occluders keep their size. The projection shift that keeps the
  house clear of the HUD and the snap grid are dropped while it is on and
  put back after, so the shot is centred. The canvas only orbits meanwhile
  (`orbitOnly` in the scene handlers), and a capture-phase key guard
  (`photoKeyPasses`) lets through only the shutter's Tab, Enter and Space
  and, while walking, the walk's keys; Escape leaves and focus goes back
  to View options. A photo is one frame at twice the screen's pixel
  ratio (longer edge capped at 4096 px, 3072 on a phone), read with
  `toBlob` in the same task and the size put back, so the renderer still
  runs without `preserveDrawingBuffer`. The View menu caps its height
  below the top-right pills and scrolls inside past that.
- **The photo album is IndexedDB's only tenant (#912).** "Save to album"
  keeps a JPEG copy of the shot (quality 0.9, at most 2048 px on the long
  edge; "Take photo" still downloads the full-size PNG) and a 320 px
  thumbnail per house, with the scene's hour and weather, in
  `lib/photo-album.ts`: never localStorage, restore points or backups.
  Records hold an `ArrayBuffer` and a data-URL thumbnail, never a Blob:
  Safari's private windows open IndexedDB but refuse to store Blobs, and
  the page policy allows `data:` images, not `blob:` ones. When the
  database fails for anything but the quota, the album moves to memory
  for the session and says so; a `VersionError` (a newer page in another
  tab) says "close the other tabs" instead. The connection is dropped on
  `versionchange`/`close` and reopened on the next use, and a quota abort
  is read from the request when WebKit leaves `transaction.error` empty.
  A house keeps 30; the 31st asks first, then the oldest go after the new
  one is written, so a full disk loses nothing. Albums follow `layout.id`,
  so copies of a house (which share the id) share one album. Other tabs
  hear of saves and deletes over a BroadcastChannel. The module loads with
  `import()` when photo mode shows the bar. A question asked in photo mode
  shows over the shot and owns its keys; with one open, every other key
  outside the dialog stops at the guard (focus can be on `<body>` after a
  backdrop click), and leaving photo mode withdraws it and stops the save.
  Escape closes an open album before it leaves (`claimPhotoEscape`).
- **Walkers path on a grid, not by steering (#452).** `lib/npc-path.ts`
  rasterises a storey into 0.2 m cells a walker (radius 0.22 m)
  can stand in: the walkthrough's colliders (furniture, partitions with
  their door gaps) block, and so do the stairs and the storey's keep-out
  (porch, stairwell holes), each collider marking only the cells in its
  reach, so a 150-item floor builds in well under a millisecond. Cells are
  flood-filled into regions, so a walker only targets somewhere it can
  reach; A* (8-connected, no corner cutting) and a line-of-sight
  string-pull give a few straight legs, and every step still runs through
  `resolveWalkerStep`. Destinations favour free cells beside furniture,
  which carry the heading that faces it, and skip spots another walker
  has claimed. The nav is keyed on `npcNavSignature`, the item, partition
  and keep-out geometry it reads, because the arrays themselves get a new
  identity on a recolour or a lock; it is built only while walkers are
  shown. A geometry edit re-routes the walkers in place and steps any it
  landed on to the nearest free cell, without a respawn. Routes live in
  per-walker typed arrays of 32 waypoints; a longer route is continued
  from its last waypoint toward the destination it set out for. The
  search reuses the nav's scratch, so the frame loop allocates nothing.
- **Walkers belong to a storey, not to the active floor (#580).** Each
  storey's walkers, nav and seats are kept by floor id and spawned the
  first time that storey is shown: the active one, and its neighbours
  while the walk is indoors near a stairwell (from outside only the active
  one: the others' rooms are barely seen, and every figure costs a phone
  draw calls). Walkers are seeded per storey, so storeys don't hold
  clones. A storey that
  stops being drawn parks its walkers (hidden, not stepped, ignored by the
  camera cones; the ground storey's walkers out in the garden excepted, #913); a floor switch, a climb in EXPLORE or a storey-height edit
  (which lifts them with their floor) never respawns anyone. Only deleting
  the storey, leaving it no free floor, or turning walkers off removes them.
- **The player is one more person (#585).** `lib/npc-bodies` is a small
  hand-off object `useSceneLife` makes once: the walkthrough writes the
  player's feet and seat into it every frame, the walkers' step moves one
  box per walker (its width, from its floor to above its head) in place.
  The player's resolve appends those boxes to its storey's colliders (an
  array rebuilt only when walkers come or go), so a walker is solid, and
  one on another storey is passed under. The walkers treat the player as
  another walker in the look-ahead, never step into it (they wait, then
  route round), skip stops where it stands, and don't head for the seat it
  sits in. One sitter per seat both ways: hips within 0.55 m share a seat,
  so a three-seat sofa still takes the player in the middle and a walker at
  each end. The camera cones test the player's feet like a walker's. A
  walker held on the straight stretch into or out of a seat stands (no
  walk cycle, no shadow passes) and after two seconds steps out to the
  nearest free floor clear of the player. New walkers spawn clear of the
  player, and a parked one standing on the player stays hidden until it
  moves off.
- **Walkers have needs (#617).** `lib/npc-needs` gives each walker hunger,
  energy and fun that run down (150, 240 and 120 s from met to empty) and
  a table of what meets them: standing in front of the fridge, the stove
  or the bookshelf, sitting in the sofa or on the end of the bed, or in a
  seat facing a TV (in front of a TV no seat faces). At each stop a walker
  first asks `pickNeedSpot` for somewhere: a weighted pick, urgency
  squared over distance, among spots it can reach that no walker or the
  player holds, leaving out the need it is meeting there. Only a need
  under half counts, so a sated walker wanders as before. Using something
  plays the reach clip at the fridge or the stove, takes a book, or sits
  longer; a use that runs its course meets the need. A bed seats one
  party: the player sits in its middle, a walker on its end only 0.55 m
  away, so the player on a bed keeps walkers off it and the other way
  round (`bedId` in `lib/npc-bodies`). The spots are built
  with the seats when the floor's items change, never per frame. Still to
  come: a mood marker (the garden came with #913).
  Hygiene (#904) runs out in 200 s and is met standing at the toilet, the
  shower, the bath or the basin, with the reach clip. A computer is fun
  used like a TV, from a seat facing it within 1.3 m (the desk chair), or
  standing. A chair pushed in at a desk or a table has no free floor in
  front, so the seats are found against the nav grid: such a chair is
  entered from whichever side is free, or else from behind, but only when
  the straight walk from there to where the feet go (0.24 m in front of the
  hips) keeps 0.1 m from every other item and partition. A chair tucked
  under a table, or three along one side, would put the feet under the
  table: tested again with the one table it faces left out (every other
  item and partition still counts), it gets its side or rear way in and
  `mealOnly`: the walker pulls it out to eat, and only to eat (`planSeat`,
  the screens and every need but the meal pass it over), so the Dining set
  and the Kitchen template feed their walkers. Any other blocked chair (under
  a counter, backed into a table) keeps its blocked front and is passed
  over. The hips stay on the chair as placed, so a chair pushed right in
  (the Kitchen template's) seats its eater close in at the table.
  The dining-table chain (#904, second step): a chair or dining chair
  whose sitter faces a dining table or a table (the point 0.6 m in front
  of the hips over its top) is a meal spot, `meal: true`. It is never a
  stop of its own (`pickNeedSpot` and `unmetNeeds` skip it: a table alone
  feeds nobody). A walker that fetched food at the fridge or the stove
  asks `planMeal` before anything else: at a mealtime always, between
  meals four times in ten (`sitsToEat`), it heads for a free chair there
  (`pickMealSpot`, nearer likelier, the usual one-sitter-per-seat claim)
  and sits for the hunger use. No chair free: it eats standing and goes
  on, as before. No new mode: the seat modes do the rest.
- **The house says what its walkers lack (#906).** `householdLacks` runs
  `findNpcSeats` and `findNeedSpots` per storey over the items standing on
  the building (walkers keep to their storey; the garden counts since
  #913), and
  `unmetNeeds` names the needs no spot meets (a toilet alone is not
  somewhere to wash: that takes a basin, a shower or a bath). Statistics
  shows them as a Household block, led by "Walkers would go without:"
  ("First floor: nowhere to eat, nowhere to wash"; a storey with nothing
  for them, "First floor: nothing yet"), from
  the held editor layout like the room scores, so it costs nothing while
  the drawer is closed and nothing at runtime. Reachability is not checked:
  a fridge boxed in by furniture still counts.
  Second step: bubbles and the walker card. A walker shows a thought
  bubble with a need's mark when that need is its most pressing, past 0.6
  urgency (under a fifth full), and nothing it can reach meets it
  (`strandedNeeds`, lib/walker-card: no spot for that need in its region
  of the floor, a seat only for a walker that sits; a fridge in use still
  counts as there, a chair at a table never counts as food). The mask is
  worked out at each stop, at spawn and on a floor edit, never per frame.
  No bubble while it sleeps, while it uses something or on its way to
  meet that need, so a sleeper beside a fridge never claims it can't find
  food. The bubbles are one sprite per walker over one canvas atlas
  (`three/need-bubbles`, four views of one image, marked shared, freed
  with the walkers), lower over a sitter; the step swaps the sprite's map,
  height and `visible` and asks for a repaint only when that changed,
  never a shadow pass (sprites cast none). No bob, so reduced motion needs
  nothing more. Photo mode hides every bubble at once (the atlas's
  `hidden`): photos stay clean.
  A tap on a walker (`onWalkerTap` in drag-handlers: a walker drawn under
  the pointer, nearer than any item and not behind a drawn wall, porch
  box, roof or dormer, ceiling or floor, released within the drag
  threshold) opens a card beside the tap, on the page and clear of the
  HUD (`placeWalkerCard` against the scene occluders and an open item
  sheet: above or below, right or left, or flush with a panel's edge,
  nearest the first choice; on a phone it slides under the walls pill
  rather than over it). The press is still the item's or
  the camera's: a walker crossing in front of a sofa never turns a sofa
  press or drag into an orbit; a tap there selects the sofa and opens the
  card. A tap on empty floor closes the card. The card shows a first name
  (seeds handed out in order across the house, and a step through the 32
  names coprime with 32, so no two walkers share one), a line for what it
  is doing, a bar per need and, with a bubble, what it can't find. The
  walk publishes a copy to a per-editor store (`createWalkerCards`) on the
  tap, twice a second while stepping, and on every sync (so a parked or
  gone walker closes it under reduced motion too); a publish the card
  would show the same (whole percents) re-renders nothing. Escape closes
  the card in the capture phase and stops there (one step per press, not
  a deselect too), unless a modal is open over it; back closes it on a
  layer above the item sheet and below the drawer, so both close the card
  before the popover. It stays out of a walk and a photo. The panel and
  its words (`lib/walker-card-text`) load on the first tap.
- **Walkers keep the clock (#907).** `lib/npc-schedule` reads the view's
  hour: from 23:00 to 07:00 rest counts as pressing even when met (a bias
  that raises `NEED_URGENT` for that need), and a rest at night, in a bed
  or (no bed free) on the sofa, is a sleep of 60 to 90 real seconds; the
  sleeper gets up at the end of it, at morning, or when the player stands
  within 1.2 m of its spot, then wanders a while (the need it just met is
  skipped once) before turning in again. A bed sleeps one, a double bed
  (1.35 m or wider) two (`NpcSeat.places`), so a fixed night clock never
  piles everyone onto one bed. Within 45 minutes of 08,
  13 and 19 hunger presses below 0.8 instead of 0.5. The biases are shared
  constants, so a stop allocates nothing. The hour reaches the step through
  a ref written by a `viewStore.subscribe` in `use-scene-life`: a clock tick
  (every 250 ms while the day cycles) re-renders nothing and never re-runs
  the spawn effect. Needs still run down in real seconds and the auto-cycle
  turns a day in 24 s, so the schedule shows only with the clock slow or
  set by hand (`[` / `]`); with the day cycling a night lasts 8 s
  (game-time decay is the next step). The rig has no lying clip: a sleeper sits on
  the bed's end.
- **Walkers step out into the garden (#913).** On the ground storey the
  nav gets a second grid of 0.3 m cells over the lot (`lib/npc-garden`
  reads it off the site): `groundLot`, trimmed to the house and the garden
  things with 2 m round them, so a big lot costs a phone nothing it
  doesn't use. Its cells are numbered on from the indoor grid's in one
  index space, so every nav query, the region labels and A* (costs now in
  metres) cross both, and a door with indoors on one side and the lot on
  the other (an outside door, the porch's door, a door onto the L's notch)
  joins the free cell 0.55 m either side when the straight walk through the
  middle of its walkable span (a sliding door's open side) keeps clear of
  everything and the lot there is within the walk world's step of the
  floor; the route passes that point. Doors are checked before the lot is
  rasterised, so a house with none usable never builds it. The house and 0.4 m round it
  is no lot, the porch on the ground storey is; the shell's runs, the porch
  cheeks and the neighbours' houses join the colliders (the porch and cut
  corner keep-out boxes leave them), fences and hedges block as items do,
  and a cell steps to a neighbour only within the walk world's step, so the
  side of the porch steps is a wall. Feet follow `outsideGroundY` (the
  slope, the porch and its steps), eased in from the floor's height over
  the 0.5 m by the walls, so nobody pops up a ledge in a doorway. Walkers
  are held to the lot's own rectangle. Walkers spawn indoors; outdoors they
  wander only to garden things (not fences or hedges) and garden surfaces,
  the rest of the lawn is crossed. The garden bench is somewhere to rest;
  the barbecue (at its front), the pool (at the middle of a long side) and
  the picnic table (two places a bench, facing it, `findGardenSeats`) are fun.
  With no usable door, or nothing in the garden, the nav is the indoor one
  exactly as before. In rain or snow, and after dark, the garden is closed
  (`gardenOpen`: open from sunrise, 06:00, to the end of the scene's
  twilight, 19:30, `GARDEN_OPENS`/`GARDEN_CLOSES` after three/lighting's
  sun, so nobody is out in the dark before bedtime): `nav.outdoorOpen` turns its cells down as destinations
  and the walk hands the step the indoor seats and spots, so a sitter on
  the bench stands up and everyone comes in at the next stop. The sync
  knows the weather and the hour too, so a spawn or an edit in the rain
  never sends anyone out, and the thought bubbles (#906) always read the
  set a walker can use now. A walker cut off outside (a fence run put
  between it and the door: its region holds no indoor cell; or outside the
  walls on a nav with no lot left) is put on the nearest free floor
  indoors, on its feet, never walked through a wall. `householdLacks`
  counts the garden spots a walker reaches through a door (rest on the
  bench, fun outside), building the ground storey's nav only when that
  could fill a gap, so Statistics and the challenges agree with the
  walkers. Garden walkers are the ground storey's, but the outside is
  drawn whichever storey is: with an upper storey active, those out on the
  lot keep walking and showing (they cast, block the player and take a
  card), while its walkers indoors stay parked, so a phone pays only for
  the ones it can see (`outdoorsOnly`). One that comes in off the lot then
  parks where it stands, just inside the door, and walks on when the
  ground storey is drawn again; nobody walks through a wall or shows
  indoors meanwhile; the held reveal (#585) leaves the parked alone.
- **The GLB is the building, not the view.** The live scene holds only what
  the view shows: the active storey, the walls the cutaway left up, the
  roof in "Up" mode, ghosts in "All floors". `buildExportBuilding`
  (`three/building-export.ts`) builds every storey, interior wall, item and
  the roof from the layout with the scene's own builders, solid and
  untinted, into a throwaway graph that is exported and then disposed; the
  live scene is never touched. Nodes are named after the house, the floor,
  the item or the part (`Wall north`, `Dormer d1`) (#373).
- **One filename rule.** Every download — JSON, CSV, PNG, GLB, SVG, DXF —
  is named by `exportFileName` (`lib/plan-export/download.ts`): the house
  name and any parts slugified to lowercase letters, digits and dashes in
  any script (`дом-мечты.glb`, `東京の家.json`; Latin accents fold), capped
  in UTF-8 bytes, with Windows-reserved names such as `con` suffixed. Quotes,
  `&`, `%`, emoji, path separators, control and bidi characters never reach
  the `download` attribute (#427).
- **The GLB waits for the floor plan.** The decoded plan lives in a
  one-entry cache that only fills while the ground floor is on screen, so
  the export decodes it first (`prepareExportBuilding`). A decode that lands
  after its floor was disposed no longer paints into the dead textures.
- **The floor plan arrives in a fresh texture.** Until the plan decodes,
  the 3D floor shows a 1×1 canvas in the floor colour, so it never flashes
  black. Once that placeholder is drawn, three.js has given the texture
  immutable 1×1 storage, and a larger image can't be written into it.
  A decode that lands after the floor was built therefore swaps in a new
  texture on its own `TextureSource` and disposes the placeholder one (#521).
- **A traced plan is the drawing or an underlay.** `layout.floorPlanMode`
  absent (or `'drawing'`) keeps the old picture: the image is the ground
  floor in 3D, and that storey builds no outer walls, foundation, porch,
  reveals or room floors. `'underlay'` makes it a guide on the 2D plan
  only (plan and minimap, over the room floors, under the grid and walls,
  at the plan opacity); the house builds as usual, and the blueprint and
  GLB leave it out. Every "traced ground floor" branch asks `planIsDrawing`
  (`lib/floor-plan-fit.ts`), and the 3D floor takes its image from
  `drawnFloorPlanImage`. The mode belongs to the image like the
  calibration: it goes when the image is removed, in share links and on a
  whole-house load without the image (restore points keep it for the
  re-attach), but stays when the image is replaced. An unknown value is
  dropped on load (#920).
- **A calibrated plan can size the house.** Once a storey's image has a
  scale, the calibration chip offers "House size": two opposite outside
  corners marked on the plan give a width and depth (to the centimetre,
  within Room settings' 2–20 m) via `houseFromPlanCorners`. One reducer
  action, `fitHouseToPlan`, resizes the footprint exactly as Width and
  Depth would (`refitFootprint`, pins follow, entrance re-fit) and moves
  every storey's calibrated image by the rectangle's centre, since a
  resize keeps the house's centre, so stacked scans stay lined up; a size
  the corner cut can't take (`resizeRefusal`) refuses the whole step.
  What is drawn over the plans (walls, rooms, pins, items) does not move:
  when the shift is over a centimetre and anything is drawn
  (`hasTracedContent`), the chip asks first. A second corner that gives a
  side outside 2–20 m is refused as it lands and taken back. While the
  corners are marked the plan fits the whole image (grown by at most
  `MAX_ROOM_DIMENSION` a side); a calibration changed under the marks
  (undo, redo, a load) clears them (#726).
- **The hard budget derives "spent".** With `layout.budget` absent the
  budget only advises, as before. Switched on, it holds one number,
  `writeOff`: what selling back at 80 % has lost. Spent is the price of
  the furniture standing (porch door excluded) plus that number while the
  budget is on (`lib/budget.ts`); the header and the library cards show
  it. A house that gains furniture by any route — a tile, paste,
  duplicate, a set, Surprise me — is charged without that route knowing
  about budgets. Loading another house (a template, the library, a share
  link) brings that house's own setting. The field is layout state: undo,
  autosave, the library, restore points and share links carry it, and
  `parseStoredLayout` repairs a broken one (dropped, or clamped) rather
  than refusing the house. Enforcement is in the reducer: Demolish and
  Delete dispatch `sellItems`, which books the 20 % loss; Clear floor,
  Remove floor and Surprise replacing a floor book it the same way
  (`bookSale`, #534), and Surprise sizes its decor for what is left after
  that loss. Any non-load
  action that would raise spending past the budget returns the same
  state; `applyLayout` is exempt, so undo and loads restore verbatim. The
  copy, paste and set call sites check `purchaseRefusal` first, so a
  refused buy keeps the selection and explains itself. Switching off keeps
  the field as `{ writeOff, enabled: false, held }`, so off-and-on can't
  wipe the loss (#609). `held` lists the ids of the furniture standing when
  it went off: selling one of those while off still books its 20 % (and
  drops it from the list), counted once the budget is back on, so off,
  sell, on is no way round it. What is bought and sold while off is free
  play and books nothing; a template loaded while off books only what was
  held. Switching on drops `held`; `repairHardBudget` keeps it only while
  off, as unique, sane ids within `MAX_HELD_ITEMS`. While off, a line under
  the switch says what is booked for when it comes back on. A house that
  never used the hard budget has no field and stays byte-identical.
- **Drag fast-path.** While dragging, meshes are moved directly and the
  single state dispatch is deferred to drag end — no per-mousemove scene
  rebuild. Collision feedback stays live via an emissive tint on the dragged
  group, and each drag gesture lands as one undo entry. A drag aborted
  under a held button (the furniture changed mid-drag) keeps OrbitControls
  off until that pointer lifts, so the rest of the gesture doesn't orbit.
- **Per-item furniture diff.** The furniture effect keeps one group per
  item and storey and compares each item's build key (everything its
  builder reads, plus the collision tint and the ghost fade, which are baked
  into the materials). A move, turn, mirror or lock re-places the existing
  group; only an item whose build key changed is disposed and rebuilt. A
  rotate or nudge creates no GL objects, so selection outlines that still
  match are kept too, which keeps their line shader alive. Because a kept
  group survives a state change, a 3D drag aborts when the furniture
  revision moves under it, not only when its group is detached.
- **OBB collision.** Item overlap uses a separating-axis test on rotated
  footprints, with the old bounding-circle check kept as a broad phase — no
  more false positives on long thin items placed diagonally. The pair test
  is layer-aware: wall-plane items (doors/windows/cameras) collide only
  with each other, low-profile items (rugs) go under furniture, and
  type-based stacking families cover tabletop-items-on-surfaces and
  seats-under-tables.
- **Context over props.** `RoomEditorContext` and `SelectionContext`
  distribute state to panels — ~90 drilled props eliminated. Props are
  reserved for one-off callbacks with side effects (scene-ref closures,
  selection clearing).
- **Fast-changing state in stores with selectors.** The layout lives in
  `layoutStore`; view settings, the catalog search, the game mode and the
  time auto-cycle live in a per-editor view store whose context carries only
  the store, so it never re-renders anyone by itself. Components select the
  fields they show (`useViewSettings('view2D')`), never the whole `view`:
  the time of day changes four times a second while auto-cycling. The
  orchestrator reads every view field but the hour, and the scene effects
  run in a `SceneEffects` child that also reads the hour and the search, so
  a tick or a keystroke re-renders that child and the panels showing it, not
  the tree (#148, #3).
- **Memo boundaries around the drawer and the HUD.** The orchestrator
  re-renders on every layout edit, so `SidebarDrawer` and `BottomHud` are
  memoised and receive stable callbacks: handlers that close over the layout
  go through `useEvent`, which keeps one identity and calls the latest
  closure. The closed drawer's panels read the editor and selection through
  `HeldEditorContexts`, which freezes both while the drawer is hidden, so a
  drag, a nudge or a colour change skips the ~70 catalog tiles and catches
  up in one render when the drawer opens. The save status (`saving`,
  `lastSavedAt`, `saveError`) lives in a small store that only the header
  subscribes to, so the autosave's flips re-render the header alone (#3).
- **Small-screen overlays.** Below 769 px wide or 501 px tall
  (`COMPACT_OVERLAY_QUERY`) the item popover is a bottom sheet: collapsed to
  its header and action row, so the selected item stays in view, with a
  handle that expands it. While it is open `<html data-sheet-open>` is set
  (`collapsed` / `expanded`), which the phone HUD and the camera framing
  read. Toasts share a single slot there: a status notice first, then
  queued achievements one at a time. Wherever the header stats are hidden
  (`HEADER_HIDDEN_QUERY`) the save-failed and changed-in-another-tab
  notices move out of them into the overlay stack, so a failing autosave
  is never silent (#385). The stack is placed under whatever chrome sits
  above its column (pills, touch row, minimap, tool chips), measured on DOM
  changes rather than at a fixed offset, so it follows HUD layout changes.
  It never overlaps the open sheet: short of room it puts the notices on
  one line, then holds the toasts back, then rises over the chrome to sit
  on the sheet; the save-failed label stays in view throughout. Toast
  timers pause while a toast is off screen and resume with the time left
  (`usePausableTimeout`); the queue never drops the toast on screen, and
  achievements already shown are not replayed after a rotation across the
  breakpoint. An achievement also waits while the dock's ⋯ tray is open,
  whose value rows reach the slot in landscape. On touch screens the save-failed notice opens its advice in
  place, and the notice buttons get 44px tap areas.
  On desktop the minimap steps left of the open popover instead of hiding
  under it (#390).
- **The walker (#446, #454, #463).** `lib/walk-world` is what the walker
  stands on, rebuilt only when the building changes: every storey's floor
  plate, each stair's treads (from `lib/stairs`, so the ramp matches the
  mesh) solid down to their floor, the stairwell holes as the cut treads,
  the porch and its steps, and the lot's slope. A move goes to the highest
  surface under the walker's centre within one step (a riser, or 1.2 m
  across a threshold onto the lot), so it climbs tread by tread, can't
  board a flight from the side or walk off a landing, and can't step out
  of an upper-floor door. `advanceWalker` (walk-collision) resolves each
  axis substep against the colliders, then the surface, allocation-free.
  A tread belongs to its stair's storey and a plate to its own, so the
  active floor switches at the landings; the hook reports it and ignores
  React's echo, and any other floor change (PgUp/PgDn, the pills) lands
  the walker at that storey's stairs (`walkArrival`). The exterior walls
  are 0.1 m colliders with gaps at exterior doors and the porch, which
  keeps the old 0.35 m wall margin. While walking every storey is built
  solid with the roof, as ALL floors does with the walls up (the scene
  effects key on `allFloors`): the flight climbs into the real storey
  above, the stairs show from the landing, and the house is whole from the
  garden. Indoors only the walker's storey is drawn (the ceiling and the
  floor hide the rest), plus the ones directly above and below while it is
  on a flight or within 2.5 m of a stairwell or flight on its storey
  (released at 3 m, so the edge doesn't flicker; `seesNeighbourStoreys`).
  The rest are hidden, not rebuilt (shell and
  partition objects carry their storey in `userData.storey`, walls are
  flagged `offStorey` for `applyWallDisplay`). The roof shows with the
  top storey. Out on the lot the whole
  house and its roof show. Only the walker's storey is lit, since point
  lights cast no shadow. The #359 ceiling plate stays under the storey
  above, where the storey isn't drawn; its stairwell shafts go. Every upper
  storey stands on a slab (#653, `addFloorSlab`): the underside and edges
  of a 4 cm extrusion of the floor's outline, cut by the same stairwells,
  set 1 cm inside the outer walls so its edge can't z-fight the storey
  below, with no lid (the floor is its top). It casts the sun, so upstairs
  shade no longer lands on the floor below, and is shallow enough that hung
  decor (5 cm under the ceiling) stays clear of it. It sits 3 cm under the
  walkthrough plate, a step too small to see when the storey above comes
  into view near the stairs.
  Under the roof the walker gets the attic ceiling (#487, `buildAtticCeiling`
  in `three/roof.ts`): a plaster plate just below the roof base, out to the
  eaves, instead of the roof's shingled underside, opening into a lined well
  under each dormer so its glazed face shows from inside. With wells, the
  roof's shingled body stops writing colour and depth (`setRoofShellHidden`)
  but still casts its shadow; its visibility stays with `applyWallDisplay`.
  Nothing outside the walkthrough changes, nor the GLB.
  Colliders carry their storey's height span and the walker is tested
  against its storey and the ones either side, so it passes over what
  stands below a landing; a flight shorter than its storey allows the
  taller last step. Walking pulls the camera's near plane in to 0.1 m so
  a wide screen can't see through a wall, and on exit the orbit camera
  moves with the target the floor change moved. Sitting eases the camera
  to the seat and back to where the walker stood; any step stands it up. A seat or a TV behind a wall
  doesn't count, and sitting never crosses the shell (#566); the seat height is the walkers' table
  (`lib/seat-surface`, #623). The orchestrator remembers the mode before
  EXPLORE (a store subscription, no re-render) and leaving returns to it.
- **The phone dock.** At ≤768 px wide, and at ≤1100 × ≤500 px (landscape
  phones), the HUD docks on the bottom edge (#395, #307). The media queries
  live in `lib/hud-layout.ts` and must match `app/globals.css`: the catalog
  strip and the wall tool's panels read them through `useMediaQuery` to
  render one scrolling row and folded headers, and the CSS does the rest.
  The mode panel's action buttons sit in two `display: contents` groups, so
  desktop keeps one grid while the dock lays out Undo/Redo and the ⋯ tray
  apart. The dock's panels, the top-right pills and the lot badge carry
  `data-scene-occluder` for camera framing — the painted panels, never a
  wider transparent container. While the phone item sheet is open
  (`html[data-sheet-open]`, under the sheet's own query) the catalog and
  build tools step aside and the mode bar rides above the sheet
  (`--pc-sheet-height`), so Undo and Redo stay in reach; in landscape,
  where the sheet takes the right half, Undo and Redo move to the left. Measured edges
  place the rest: top-centre chips under `--pc-top-pills-bottom` (#308),
  the touch buttons above `--pc-dock-top` (wrapping into a second column
  when the dock grows; it is re-measured when the sheet lifts the dock),
  the View menu below `--pc-mode-top`. On short screens the touch buttons
  ride in the top bar's measured free strip instead (`useTopBarSlot`:
  `--pc-top-slot-start` / `-end`, between the lot badge and the pills,
  whatever the house name or floor count), and drop below the pills
  (`--pc-top-slot-top`) when the strip is too narrow for the row, so they
  never cover a floor button. The wall tool's panels fold to their
  headers, one unfolds at a time and scrolls on its own, so the Walls chip
  that ends the tool never scrolls away; a wall tap always unfolds Paint,
  and closing the panels forgets the fold. In landscape an unfolded panel
  folds the catalog row away and becomes a narrow left column
  (`min(300px, 42vw)`) from under the top bar to the bottom edge, beside
  the mode bar, with the folded panel and the chips stacked under it; its
  controls wrap to the column at 40 px or more, it scrolls on its own, and
  the rest of the screen stays scene, so the framing puts the house there.
  Desktop (≥1101 × ≥701) is untouched where nothing overflows.
  Touch tablets keep the desktop HUD, sized in one block of `globals.css`
  under `(pointer: coarse) and (min-width: 769px) and (min-height: 501px)`:
  the primary pointer, not `any-pointer`, so a touch laptop's mouse layout
  never moves. Tiles keep their painted height and take the 44 px tap from
  an `::after` (the pills and everything measured from them stay put); the
  ten mode buttons and, beside the stats bar, the floor tiles stop at their
  pitch, 40 px or more. The walk stick has the bottom-left corner except
  above the portrait dock, and Sit rides on `--pc-mode-top`: `--pc-dock-top`
  is the HUD box, which reaches near the top of a tablet (#672).
- **Vector plan exports** (`lib/plan-export/`). The SVG and DXF emitters
  are pure string builders drawing from floor data, with shared maths in
  `plan-geometry.ts`: footprint corners, opening axes, stairs, the
  coverage rings and camera wedges (the 2D view's maths, with the 3D
  cone's range/FOV fallbacks, `DEFAULT_VISION_RANGE_M` and
  `DEFAULT_VISION_FOV_DEG`, which the 2D plan and the blueprint use too,
  #420, #401), dimension runs, and the item
  schedule (#424). Wall-mounted items (openings, cameras) stay out of the
  content bounds unless mounted outside the walls. Coverage frames the
  sheet: `planFrameBounds` grows the content to take in the rings and
  wedges, at most `COVERAGE_MARGIN_M` (5 m) past it (`coverage: 'full'`
  for all of it); the SVG clips to that rectangle and the DXF trims its
  circles, arcs and lines to it, so both show the same coverage and a
  30 m lens can't blow up the DXF extents. `buildingFrameBounds` unions
  every floor so a whole-building SVG (`buildingToSvg`, floors stacked),
  the whole-building DXF and the every-floor print line their sheets up,
  through the SVG's `bounds` option (#405); `idPrefix` keeps ids unique
  when the print inlines several sheets in one page. Interior-wall
  dimensions take one world-space side, chosen clear of item footprints,
  in both formats. The Export panel's SVG always carries the schedule (a
  floor with nothing placed gets no table), and a multi-storey house adds
  "all floors" SVG and DXF buttons for `buildingToSvg` / `buildingToDxf`.
  The SVG's sheet furniture (title, room size, dimensions, north arrow,
  scale bar) lives in the margin band, so it never changes the sheet
  size; the title block stacks and then ellipsizes on narrow sheets. A
  mirrored door hinges on the other jamb, as in 3D (#386). The DXF is a
  complete AutoCAD 2000 document (#397) — handles on every record,
  owners, subclass markers, `$HANDSEED`, `$EXTMIN`/`$EXTMAX`, all nine
  tables, the layout blocks and the OBJECTS dictionaries — checked by a
  structural validator in `dxf.test.ts` and, during development, by
  ezdxf's audit (zero fixes). Its layers: WALLS, INTERIOR, OPENINGS,
  FURNITURE, LABELS, STAIRWELL, COVERAGE, DIMENSIONS, ZONES; `buildingToDxf`
  lays the floors out side by side on those same layers.
- **Opening chains** (#630). `wallOpeningDimensions` gives one chain per
  exterior wall with an opening, corner to corner, for the SVG and DXF
  downloads. Opt-in (`openingDimensions`) like the schedule: on an SVG sheet
  they take an extra band next to the plan and the room dimensions step out,
  which the print route's fixed margin has no room for. A label takes the
  first row where it clears the one before it, and the band fits the busiest
  storey on every sheet, so a whole-building SVG's storeys still line up.
- **Placement ghost** (#463 d). A click or tap on a catalog tile arms a
  one-shot flag (`armGhostPlacement`, the pointer twin of the keyboard
  placement's), and the wrapped `placeCatalogItem` picks the entry up
  instead of placing it. Nothing enters the layout while it is in hand:
  `use-placement-ghost` moves a faded copy of the item's mesh in 3D
  (`three/placement-ghost.ts`, no shadow, its own userData tag so
  raycasts and the furniture diff ignore it) or an SVG outline over the
  plan, mapped through `clientToWorld2D`'s own inverse — no dispatch per
  move. Presses on the visible canvas are taken in the document's
  capture phase, so the camera controls and selection never see them
  while other document listeners (an open popover's outside click) still
  do; right and middle drags still orbit and pan, and a second finger
  cancels the press, so a pinch places nothing. While held, the ghost
  owns R, Enter, Space and Escape ahead of a focused tile and the window
  shortcuts. The release places through `placeDiscrete` (the snapped spot
  and the ghost's turn), so it is one undo entry with one `place` cue, a
  hard-budget refusal gets its toast and the `refused` cue, and a cancel
  leaves no trace. The collision tint is re-checked when the floor's
  items change; a mode switch or the wall, distance or zone tool puts the
  ghost down. `snapCatalogPlacement` previews openings and cameras on
  their wall and everything else through the drag's snaps. Picking a
  ghost from the drawer folds it away, as zone drawing does. The pad's
  material is shared and kept, so a pick compiles no shader.
- **Free space for sets and Surprise** (#456, #448).
  `placeSetInFreeSpace` probes the preferred centre, then a grid over the
  room nearest-first (0.25 m, coarser past a 10 m room), and accepts the
  first spot where no piece `hasCollisions` with the floor's items, the
  porch and stairwells, or a partition. Surprise keeps
  `keptBySurprise` items (wall-mounted, stairs, outdoor), places its set
  through the same search, rejects decor spots that fail
  `hasCollisions`, and hangs no art across the recess's span of the
  north wall.
- **No native dialogs** (#649, #607). `window.confirm` and `alert` froze
  the render loop and the autosave. Questions go through `askConfirm()`
  (`lib/confirm-dialog.ts`), which queues them for one modal host and
  resolves with the answer; outcomes go through `notify()` or a panel's
  inline status. Callers await the answer, so anything that ran after a
  sync confirm (surprise, `confirmReplace`, the soft-budget buy) is now
  async. The host stops every key but Escape and Tab at the dialog, so the
  window shortcuts can't edit the house a question is about, and the
  placement ghost stands back while a question is open. A soft-budget buy
  returns '' at once and places through `onPlacedAfterConfirm` on a yes.
  A popup print opens its window before anything it awaits. For
  `CONFIRM_GRACE_MS` after opening the dialog ignores Enter, its buttons
  and its backdrop, a held Enter never answers, a destructive question
  starts on Cancel, and a backdrop click counts only when the press began
  there: the gesture that asked can't answer. Handlers read `layoutStore`
  again after the answer (remove a floor by id, not index). A keyboard add
  that asked starts its session through `adoptDeferredPlacement`.
- **A share link opens as a read-only tour** (#722, replacing the
  question of #573). `lib/tour-session.ts` reads the hash on first use, so
  the editor's first render is already in EXPLORE with the tour HUD (name,
  floors, camera, Walk through, Keep a copy, Build your own) and no
  welcome. Nothing saves while touring: no autosave, no flush on pagehide,
  no restore point, no cross-tab notice; the visitor's save is not even
  read. The hash stays, so a reload tours again. EXPLORE (tour or not)
  never drags an item: a 3D press selects only (`selectOnly` in the drag
  handlers), as the 2D plan already did. Keep a copy replaces nothing
  until the visitor's house (one with work, or an unreadable one) is a
  recovered copy, which no save evicts, and the kept house is saved
  (`saveOverStoredHouse`); either failing puts every entry of the saved
  house back as it was and refuses, leaving the tour and the hash. Then a
  restore point of the old house where it fits, `commitNow`, `applyLayout`,
  `markLayoutLoaded`, with hydration re-baselined so that load is no edit
  (no autosave, no point that could evict the visitor's); the history
  starts at the copy, the notice names the recovered copy, and the
  welcome stays away for the page. Build your own opens the visitor's
  house, or a fresh lot. A crash during a tour is the toured house's: the
  error screens drop the link (`leaveCrashedTour`), offer a plain reload
  and never Start fresh, and the next load opens the visitor's house with
  a notice. A link that doesn't open ends the tour and names the reason
  (too large, cut off, from a newer app: a payload version past
  `SHARE_FORMAT_VERSION`).
- **Pure helpers** wherever possible. Snap-to-wall, snap-to-neighbours,
  collisions, bounds, alignment, distribution, achievements predicates,
  theme application, and share-URL codec are all React-free pure
  functions — easy to test, easy to reason about.

## Original bug fixes still in effect

1. Auto-save actually wires live state into `localStorage` (debounced).
2. `requestAnimationFrame` is cancelled on unmount — no orphan loop.
3. `snapToGrid` no longer tears down the scene on toggle.
4. Init effect always returns a cleanup, even on partial failure.
5. Canvas snapshotted at the top of the init effect.
6. No `window.THREE` / `window.OrbitControls` globals.
7. `importLayout` structurally validates JSON before applying it.
8. Floor-plan fit-mode select is exposed in the UI.
9. `URL.revokeObjectURL` after JSON / GLB / PNG / CSV download.
10. Every scene-removal path disposes GPU resources (geometries,
    materials, textures, light shadow maps) via a shared
    `disposeObject` helper — scene rebuilds no longer leak GPU memory.

## Furniture surfaces and grounding

Furniture parts are `softBox` geometry: one chamfer per edge, 44 triangles, with each vertex keeping its face's normal so the normals turn across the chamfer and the edge catches a highlight (#755). UVs are in metres along a face's longer side, which is what lets one shared detail texture keep its scale on every part. A cylinder's UVs are 0 to 1, so round parts take a material class without detail. Static parts of one item that share a material are merged with `mergeParts`, so kitchen doors and handles, a sofa's frame and a three-part plinth add no draw calls per part.

`three/furniture-materials.ts` holds the material classes (#756). A part is a metal (1) or it isn't (0). White goods are `painted`, not metal: bare metal only mirrors the dim room and turned the fridge black. The detail images multiply the item's colour, so colour pickers keep working, and they are `DataTexture`s rather than canvases, so builders still run in Node tests. They are shared (`markSharedTexture`), released when the editor unmounts, and left out of GLB exports, which would otherwise grow by about a megabyte and rely on KHR_texture_transform.

Contact occlusion is baked, because screen-space AO cost 40 to 70 ms a frame (#754). `lib/contact-shadow.ts` plans one storey's map and `three/contact-shadow.ts` paints it on a quad 18 mm over the floor, above the rug's top. Stairs ground like any other solid piece; a shell wall the user hid casts no band. A map costs at most 8 MB of canvas on a desktop and 2 MB on a phone: a big storey gets fewer pixels a metre. A drag repaints the map once without the held items, at the start of the gesture, and once more at the drop with them where they landed (or as the drag turns void); nothing happens per move. Ghosted storeys show none. The GLB is built from the layout and has none either. Placed people and pets get a small soft patch at their feet in the same map (#670). Walkers can't use it, since it is never repainted per move: each walker carries a 0.66 m radial disc (`createFigureContacts`, one shared geometry, texture and material for all of them, freed with the walkers), 22 mm over the floor so it lies on the baked map, and kept on the ground while the walker is lifted into a seat or bobs in its stride (`groundFigureContact`). A second shared patch, a soft streak, stands in for the cast shadow: it lies away from the sun, as long as 1.75 m over the tangent of the sun light's elevation (capped at 3.2 m), and as dark as that light is strong against a clear noon, so it pales with a low sun and under cloud and is gone over twilight (`figureSun`, `walkerSun`). It is aimed once per hour or weather change (`FigureContacts.setSun`), from the walk step, a clock subscription and the weather alike, so reduced motion's standing walkers follow the hour too; as a walker steps it is turned against its heading; nothing is repainted. The streak lies only where the sun could cast one: none indoors or on a storey with no lot (upstairs), where the roof and walls shade the floor and a streak past the slab would hang in the air, and outdoors no further than the house's footprint along it (`streakReach`). On the lot's slope or by a porch step both patches shrink with the ground's rise round the feet (`figureSlopeScale`). The slope samples and the reach are worked out again only when the walker reaches a new 15 cm cell, the sun moves or the floor is re-planned. Walkers cast no shadow at all, so their steps never recompute the 2048² shadow map; placed people still cast, since their shadow is static. Not built yet: gradient strips up the walls and along the ceiling, which belong with the shell rewrite.

## True sun (#1106)

A house may carry a sun site (`RoomLayout.sunSite`: latitude, the bearing the street side faces, a day of the year). Without one, nothing changes: `computeSiteSkyProfile` returns the stylised profile itself, which a test holds to. With one, `lib/solar.ts` places the sun in local solar time (12:00 is the sun's highest; no time zone, longitude or daylight saving), and latitudes are held to ±89° so the hour angle stays defined; days without a sunrise or sunset are polar night or midnight sun. The sky, fills, twilight and lamps come from the stylised profile at the hour whose sun stands as high as the true one (`stylisedHour`), so they follow the real sunrise and sunset without a second set of colours.

The shadow-casting light does not go as low as the true sun. It is held at the stylised arc's own lowest elevation, atan(4/10) ≈ 21.8° (`MIN_LIGHT_ELEVATION`), in the true sun's compass direction. A lower light throws shadows past the shadow camera's far plane, where they are cut off, and grazes walls into acne. Everything else keeps the true sun: the sun disc and sky glow, the sunrise and sunset times, the photo presets, the walk HUD's day and night, and the sun hours. Only directions, colours and intensities change, never the number of lights, so no shader program is recompiled.

Sun hours are approximate on purpose: per room, 96 samples over the day count the sun when it stands in front of a window or glazed door in an outside wall. Eaves, neighbours, trees and sill depth are not ray cast. The results are cached per storey object and keyed on the site, the footprint and the storey's keep-out (stairs below cut the rooms upstairs). With a site, exported north arrows turn to true north and spoken wall sides name the side the wall really faces.

## Free stacking (#1115)

Small decor (vase, books, candles, flowerpot, computer, Wi-Fi point, router; a lamp, plant or cactus only when resized to 0.6 m or less, so a standard lamp and a floor plant stay floor furniture) can stand on a table, desk, counter, island, cabinet, mantel, any board of a bookshelf or ladder shelf, an empty cube or the top of the cube shelving, and a window's sill. All of it lives in `lib/stacking.ts`.

**Data.** An item that stands on something carries `restsOn` (the surface's id, same storey) and, below a shelf's top, `restLevel` (the board's index from the bottom; absent is the top). No height is stored: it is derived from the surface's level table, one entry per surface type read off its builder, like `lib/seat-surface.ts`. A resized table lifts what stands on it, and an old save, with neither field, loads and looks exactly as before (the legacy tabletop items overlapping a desk still stand on the floor; nothing is migrated). The schema validates both fields and `pruneRests` drops a rest on something missing, not a surface, or itself; positions load as stored. Stacking is one level deep: a surface never rests, a stackable item is never a surface.

**Where it stands.** Each level is a height, the clear height up to the board above, and the areas that hold things, all read off the builder: a bookshelf's four boards (no top board, so nothing stands on its bare sides), each ladder board from the back to the rails, the cubes without a bin or books in them plus the cube shelving's top board, the mantel's depth, and a window's outside sill board (8 cm wider than the window, 2.2 times its depth across the wall; a reveal's lining is 3D-only and tier-dependent, so it doesn't count). A child stands on a level (`restsAt`) when its centre and at least 60 % of its footprint are on one of the level's areas, it is no taller than the clear height, it stays 5 cm under the storey's ceiling, and, on a sill, its centre is inside the building. Top-down (2D, placement, the reducer) the highest surface under the centre wins, keeping the level a drag started on; in 3D the pointer's ray, moved by the grab offset, is intersected with every level's plane and the nearest hit the child stands on wins, so pointing at the third shelf picks that shelf. On a sill the drag pulls the whole footprint inside the walls, then the floor's grid, neighbour and wall snap applies wherever the item still stands on that level after it (`snapSpot`).

**Reducer-owned settling.** After every action except `applyLayout`, `withRestsSettled` runs `settleRests(before, after)` on each storey whose items changed, in the same step, so undo is one step and refused edits keep their identity:
- a parent that moved, turned or mirrored while its child was left alone carries the child (same spot on the parent, turned with it). A lock pins a child to its surface, not the room: since every drop locks, a locked child rides too. A locked parent can't move, so nothing is carried.
- a parent that is gone (removed, sold, cleared, replaced) drops its children to the floor where they are;
- a child that no longer stands where it rests (moved off, the parent shrank under it, either one resized so the board above or the ceiling no longer clears it) lands on the level nearest its old height it fits, on the surface under it, or on the floor;
- a new stackable item (catalogue add, paste, duplicate, set) over a surface stands on it.
Explicit choices come in through `bulkSetPositions(positions, rests)` (a drag's drop: a surface level or null for the floor, checked with `restsAt` against where the item is) and `setRest` (the popover's Put on the floor: it changes only the height, so a locked item may go down; a new surface is refused while locked). Small decor on the floor overlapping a surface it could stand on is not a collision, as the tabletop types never were, so the item put down under a table is fine. Paste, storey duplicate and room copy remap `restsOn` to the copied surface (`remapRests`), like switch links; a placed custom set drops the saved rests and its copies settle on what is under them. Arrange (auto-organise) leaves resting items where they are, so the reducer carries them with their surface.

**Drag fast path.** No per-move dispatch. A lone stackable item's group moves to the surface's height on the fast path (`surfaceAlongRay` in 3D, `surfaceUnder` in 2D); a drag lifted off a surface in 3D lands where the ray meets the floor. Alt, or a touch held still (within 6 px) for 500 ms before the drag starts, keeps it on the floor; a slow drag that merely takes long to reach the threshold is not a hold (`trackHold`). The lift-off floor point takes the grab offset and the snap too. A dragged surface's children are "riders": their groups (3D) and plan ghosts (2D) move with it, the drop commits only the members and the reducer carries the riders. Riders and co-selected children keep their height over their surface's group, so a garden table on a slope or a deck keeps its vase on top. Every put-back (void, refused, cancelled) restores riders and heights.

**Everything else reads the derived height.** Collision: a resting item never collides with its own surface and meets anything else only where vertical bands overlap (its level up vs the other's `mountBand`), the hung-decor rule generalised; doors, windows, fittings and rugs stay out of its way. The plan draws a resting item in the tabletop layer, so it paints over its surface and a click picks it first (SVG/DXF/blueprint follow `planDrawOrder`). Scene, item labels, lamp pool lights and the GLB/USDZ add `restElevation`; resting items cast no floor contact patch, count no floor area, and get no walker collider (their surface already blocks). `restsOn`/`restLevel` are placement fields of `furnitureBuildKey`: a rest change moves the kept group, it never rebuilds the mesh.

**Left out.** Stacking on stacked items, outdoor surfaces (picnic table, deck furniture), wall shelves (their ornaments are built in), the TV on a sideboard, shelf choice in 2D beyond keep-or-top, the shapes of round tops (their box holds things), and a snap to the sill's face.

## People: four women and four men

The people are eight Microsoft Rocketbox avatars (MIT): Female_Adult_01, Male_Adult_01, Female_Adult_11, Male_Adult_04, Business_Female_01, Male_Adult_03, Business_Female_02 and Male_Adult_09 (`PERSON_BODIES` in lib/person-measures.ts),
women on the female reference skeleton and men on the male one, one scene
each (scripts/build-people-rocketbox.mjs; provenance and the clip table in
assets/README.md). The first woman and man, with one clip set per skeleton,
are `assets/people-rb.glb` (789 KB, as before); the other six are
`assets/people-rb-more.glb` (1.42 MB, no clips), fetched once the first is
in, so the first people show as soon as before. Bodies on a skeleton share
its clips (the same bone names) and its scale (the reference body's height:
an afro is not a taller man). They replaced the Quaternius mannequin and
its per-person outfits: the avatars wear their own clothes, so a person
shows no colour picker. A seed picks the body from `PERSON_BODIES`: a placed
person's id hash (`hashSeed`), so an old save gets the same people every
time, and a walker's index in the house, so up to eight walkers are all
different. Until the second file is in, a person drawn with one of its
bodies shows the first body on the same skeleton. The load goes in stages
(`peopleModelStage`: 0, 1, 2); a person's build key carries the stage, so
placed people are rebuilt once when each file lands, and the walkers are
dressed once, at stage 2 (both files in, or the second failed or gave no
answer in 20 s, `MORE_PEOPLE_TIMEOUT_MS`; a late arrival is dropped, and an
export waits no longer than that either). The files need
`blob:` in the CSP's `img-src` and `connect-src`: GLTFLoader loads embedded
textures through blob URLs. They carry no meshopt compression, whose
decoder is WebAssembly, which the CSP doesn't allow. The rigs share bone
names; GLTFLoader suffixes every body's after the first in a file
(`Bip01_Pelvis_1`) and `preparePeopleModel` gives them back, clip tracks
included, whatever the order, so exports name the bones alike. The house
GLB writes the people's WebP textures as PNG, so it needs no
`EXT_texture_webp`.

**Seating.** The measures live in `lib/person-measures.ts`, one set per
skeleton, taken at 1.75 m and checked against every body by
`three/people-model.test.ts`: seated, the women's hips are 0.455 m behind
the spot the feet stood on and the seat of the trousers 0.449 m up (the
middle of the four, each within 1.5 cm), with up to 0.165 m of buttocks
behind the hip joint; the men's are 0.442, 0.428 and 0.131 m. A seat with a
backrest (`backrestFace` in `lib/seat-surface.ts`, read off the builders)
puts the hips `HIPS_FROM_BACKREST` (0.187 m: the deepest buttocks at the
tallest walker, plus 1.5 cm) in front of its inner face; a seat without one
keeps the hips 8 % of the depth forward of the centre. An armchair's or a
sofa's upholstered base goes down to the floor (`solidSeatFront`): there
the hips land at most `SEAT_FRONT_REACH` (0.184 m: the nearest shins, 0.212
m ahead of the hips more than 4 cm under the seat, at the shortest walker,
less 1.5 cm) behind its front, so the shins clear it; on the deep 0.9 m
sofa that sits the walker forward of the backrest, as a person whose thighs
are shorter than the seat sits. With under 10 cm to stand in front of the
hips, a chair at a table is pulled out (the walker stands 5 cm clear of its
seat), a bed keeps its places, any other seat keeps the room it has, and
only a seat with none at all is not used (`householdLacks` reads the seats
the same way, so goals agree with the walkers); the stand point also keeps
16 cm inside the outer walls (`SeatGround.inShell`, from `seatGround(nav)`,
which the career's house world uses too). The feet stand the body's
`sitHipBack` in front of the hips, so sit_down_chair lands the hips on the
spot, and the root is lifted by the seat height less the body's
`sitSurfaceHeight` (clamped to −5..+20 cm, so feet never sink: a low bed
leaves a sleeper a little above the mattress). At a table or a desk that
would put the standing walker under the top: `findNpcSeats` measures
`standRoom` (how far in front of the hips the walker keeps 16 cm clear of
everything but the seat, up to `SIT_FEET_FORWARD`), the walker stands there
and is drawn in under the top while it sits down (`sitScoot`), and out again
as it gets up. The mannequin's numbers, for the record: hips 0.23 m behind
the feet, 0.42 m seat, hips 8 % forward of the centre whatever the backrest,
so a Rocketbox body seated by them sat about 10 cm forward of a chair's
backrest and a few centimetres above the seat.

### Setting off, stopping and turning (#1204)

Walkers used to slide into the walk with a quarter-second blend and turn on
the spot by rotating the whole body at 7 rad/s with the idle playing, so a
foot planted on the floor skated: 19 to 24 cm on setting off, 15 to 45 cm on
stopping and 25 to 33 cm on a quarter turn (measured as below, both
skeletons). The library's walk_start, walk_stop, turn_left_90 and
turn_right_90 now play in their place (`people-rb-clips.glb`, one set per
skeleton). Their travel and turn are in the hips: `lib/npc-steps.ts`
`rootTrack` takes a root out of them (the hips' ground track smoothed over
0.6 s, its heading once it turns past 30 degrees), pinned at both ends so
the clip without it starts and ends on the hips of the clip it meets (the
idle's first frame, the walk at the phase where the legs match best). The
walker's group then moves by that root, so the speed follows the clip's
own travel.

The joins were measured on the legs (feet, toes and knees against the
pelvis, heading taken out): a start hands over to the walk 0.03 s into the
women's walk cycle, 0.58 s into the men's; a stop is entered at 0.37 s and
0.82 s of the walk. Before a stop, the last strides (the walk's time
scale, `approachStride`) are stretched or shortened by up to a fifth so the
walk reaches that phase just where the stop's own travel ends on the spot,
and the stop plays its whole travel, past the route's last waypoint (which
the walk counts as reached 15 cm short), so the walker stands on it;
when no fit is found, or the hop is shorter than a start and a stop, the
old blend is used. Quarter turns cover 50 to 130 degrees, scaled to the
angle, their few centimetres of stepping too (never more than a quarter
turn's) and through the colliders like a walk step; smaller turns and
about-turns keep the old rotation. They play
before setting off when the route leaves at more than 35 degrees, when a
walker turns to a seat, to a chat partner or to what it looks at while it
stands.

Even with the root right, the clips' feet drift a little against it, and
a scaled turn drags them. `three/walker-feet.ts` holds them: a foot that
comes down is pinned where it lands (on its ball when the ball is the lower
of the two points within 2.5 cm of where it stands, else on its heel
within 3 cm), each leg's thigh and calf are solved to keep it there (two
bones, the knee bent about its own hinge, the foot keeping its turn), and
it is let go when the clip lifts it or when the clip sweeps it more than
5 cm at walking pace (it is then lifted 4 cm at once and eased down, as a
step). A let-go foot eases back to the clip's place in 0.12 s. After a
step, a standing foot is held for 0.5 s more (the stand clips seldom lift
a foot), or until a small turn on the spot starts. The legs are
put back as the clip had them before every mixer update, since the mixer
writes a bone only when its value changes.

Measured (`three/walker-feet.test.ts` and `hooks/use-npcs.steps.test.ts`,
a foot standing on its ball while the ball is within 2 cm of its lowest,
else on its heel; the slide is how far that point drifts on the floor
until it lifts): the walk, untouched, 3.9 cm for the women and 1.1 cm for
the men; setting off 2.0 and 1.3 cm; stopping 1.0 to 1.2 and 0.1 to 0.9 cm
with the strides a fifth longer or shorter; quarter turns, also at 0.55
and 1.45 of a quarter, under 1 mm. In the walkers' own loop, two 90 s runs
in a 9 by 7 m room: worst 1.8 cm, 13 stops each ending within 1 mm of the
route's end. Eight walkers stepping for 30 s cost 0.10 ms a step of CPU in
Node. The feet are not held for walkers who are parked, sitting or
lying, and reduced motion keeps walkers still as before.

## Known limitations

- The floor-plan image is kept in IndexedDB (#936, `lib/plan-image-store.ts`,
  written with `durability: 'strict'`). A save names it by its SHA-256 ref
  only once it is stored and read back AND storage is persistent
  (`navigator.storage.persisted()`, read only; asking stays with the
  storage-care rule after a real edit): Chromium can evict IndexedDB while localStorage survives. On
  storage that may be evicted the save stays inline, unless only the ref
  fits (a ref beats no save). Without IndexedDB it stays inline as before,
  and a large one can still exhaust the ~5 MB quota. Stored images,
  photos and models are deleted only by the clean-up (#1269,
  `lib/blob-sweep.ts`), once nothing in this browser has named them for 30
  days and no other tab is open: copies, recovered houses, restore points,
  other tabs and older builds may still name one. A browser without the Web
  Locks API can't say whether another tab is open, so nothing is deleted
  there. What only this tab's memory names counts too, read when it is
  compared and again inside the deleting transaction: the house on screen,
  every undo and redo step and the clipboard. What an Undo notice would put
  back (a deleted saved house) can't be read, so a page load that raised one
  deletes nothing. A tab still running a build from before the clean-up holds
  no tab lock and is not seen as open: what only its memory names is covered
  by the 30 days alone. While a saved house waits for
  its image, a whole-house load treats that house as the one it replaces
  (asks, takes its restore point, copies the save aside) and edits of the
  placeholder lot are dropped with a notice. An older build opens a save by
  ref without its image (its schema drops the field) and, by the saved-by
  stamp, asks before saving over it; "Save here anyway" there drops the ref.
- On a desktop the walkthrough needs a click on the canvas to lock the
  pointer (touch screens drag to look instead).
- Rooms are found only on floors with up to 120 interior walls
  (`MAX_ROOM_WALLS`, `lib/room-detect.ts`); past that a floor gets none.
