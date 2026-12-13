# Assets

## people-rb.glb, people-rb-more.glb and people-rb-clips.glb

The people: four women and four men, used for placed people and the
walkers (`PERSON_BODIES` in `lib/person-measures.ts`).

| Body | Rocketbox avatar | Skeleton | File |
| --- | --- | --- | --- |
| `female` | `Female_Adult_01` | female | people-rb.glb |
| `male` | `Male_Adult_01` | male | people-rb.glb |
| `female2` | `Female_Adult_11` | female | people-rb-more.glb |
| `male2` | `Male_Adult_04` | male | people-rb-more.glb |
| `female3` | `Business_Female_01` | female | people-rb-more.glb |
| `male3` | `Male_Adult_03` | male | people-rb-more.glb |
| `female4` | `Business_Female_02` | female | people-rb-more.glb |
| `male4` | `Male_Adult_09` | male | people-rb-more.glb |

- **Source:** Microsoft Rocketbox, <https://github.com/microsoft/Microsoft-Rocketbox>
  (commit `0943055d`), converted to glTF by rocketbox-threejs v0.1.1,
  <https://github.com/ch-bas/rocketbox-threejs/releases/tag/v0.1.1> (its
  `low` archive, its `mid` archive for the sharp bodies and its
  per-skeleton clip sets, the `animations` archive).
  `people-source.json` records that release, the SHA-256 of its index and
  archives, and of the three files built from it.
- **License:** MIT, Copyright (c) 2020 Microsoft. The notice is in
  `scripts/licenses/microsoft-rocketbox.txt` and in the deployed
  `third-party-licenses.txt`.
- **Contents:** one scene per body with an 80-bone Biped skin; three face
  shapes (#1209, below); colour textures only (512 px, the cut-outs, hair, lashes and
  `Business_Female_02`'s glasses, 256 px, WebP). people-rb.glb holds
  `Female_Adult_01` and `Male_Adult_01`, the two reference rigs the
  Rocketbox clips were made on (so nothing is rescaled), and nine clips for
  each, from its own skeleton's set, named `<body>/<name>`; every other body
  on that skeleton plays them (the same bone names), so people-rb-more.glb
  carries no clips:

  | Clip | Rocketbox clip | Cut |
  | --- | --- | --- |
  | `idle` | `idle_breathe` | whole (2.7 s) |
  | `talk` | `talk` | first 9 s, closed with a 0.8 s blend |
  | `walk` | `walk` | whole, forward travel removed (in place) |
  | `sitDown` | `sit_down_chair` | whole |
  | `sitIdle` | `sit_chair_idle` | first 9 s, closed; moved to start where `sitDown` ends |
  | `standUp` | `stand_up_chair` | whole; moved to start where `sitDown` ends |
  | `interact` | `knock_door` | whole |
  | `pickUp` | `drink` | first 4.5 s, settled back to the first frame |
  | `wave` | `wave` | whole, played once |

  Rocketbox has no dance (the wave stands in), no seated talk and no lying
  clip: a sleeper sits on the bed. Fingers and the face rig take their pose
  from the idle's first frame, baked into the rig, and no clip animates
  them; keys are thinned to 15 per second. The face is moved at run time
  by its bones instead (`three/person-face.ts`: blinks, a talking jaw, a
  smile), which costs no bytes. For the walkers' expressions (#1209) each
  body keeps three face shapes, each the sum of the ARKit shapes of both
  sides: `smile` (MouthSmileLeft + Right), `frown` (MouthFrownLeft +
  Right) and `browsUp` (BrowInnerUp); tired eyes are the eyelid bones half
  down. They are stored sparse (only the vertices a shape moves, a tenth of
  the head or fewer), positions only as floats, on the head and its
  cut-outs (a glTF mesh's parts share their shapes): about 3 KB a body, under
  1 KB gzipped (people-rb.glb +5,860 bytes, +1,492 gzipped;
  people-rb-more.glb +17,528, +5,207 gzipped). Their normal deltas would
  triple that and don't show, at house scale or in a photo, so they are
  left out. Kept dense, as the release has them, the shapes would be some
  100 KB a body. The GLB export leaves them out.
- **people-rb-clips.glb** (about 350 KB, 200 KB gzipped): the everyday
  clips, one set per skeleton named `<skeleton>/<name>`, on a bare rig (one
  node per animated bone, no mesh, no texture), fetched beside
  people-rb-more.glb; every body on a skeleton plays them. Until it is in, or
  if it fails, the walkers keep to the nine above.

  | Clip | Rocketbox clip | Cut | Used for |
  | --- | --- | --- | --- |
  | `idleLook` | `idle_look_around` | whole, 12 keys/s | looking round at a stop; placed people's poses |
  | `yawn` | `yawn` | first 6 s, settled | tired or late, at a stop |
  | `listen` | `listen` | first 7 s, closed, 10 keys/s | the other side of a chat |
  | `phoneTalk` | `phone_talk` | 7 s from 4 s in, closed | a call at a stop |
  | `phoneText` | `phone_text` | 9 s from 3 s in, closed | a look at the phone; its arms over `sitIdle`'s legs on the sofa |
  | `work` | `work_table` | first 7 s, closed | cooking at the stove or the oven |
  | `sitTable` | `sit_table_idle` | first 9 s, closed; moved to start where `sitDown` ends | the meal at the table, the desk |
  | `stroll` | `stroll` | whole, in place | walking in the garden |
  | `sitDownTable` | `sit_down_table` | whole, its travel kept | sitting down at a table from the side (#1203) |
  | `standUpTable` | `stand_up_table` | whole, its travel kept, moved to start where `sitDown` ends | getting up from a table to the side |

  The table pair comes in from the sitter's right with a quarter turn and
  0.65 m of travel and leaves to its left: the walker's group stands still
  while each plays and moves at the cuts (lib/table-sit), where the source
  chains its clips pose for pose. Left out: `newspaper` (the source is a
  standing idle with a paper held at the side, not reading; the walkers
  read with `sitTable`'s arms and a paper of their own),
  `walk_start`, `walk_stop` and the turns
  (their travel would have to drive the walker to keep the feet from
  sliding; the walk's 0.35 s blend and the turn rate read well enough), and
  `idle` (the breathing idle stands in), `drink` and `knock_door` already
  being in the first file.
- **Processing:** no meshopt compression (its decoder is WebAssembly, which
  the CSP doesn't allow); mesh attributes stay quantized
  (`KHR_mesh_quantization`, decoded natively by `GLTFLoader`), rotations
  16-bit. The textures need `blob:` in the CSP's `img-src` and `connect-src`
  (GLTFLoader's embedded images). people-rb.glb is about 790 KB (510 KB
  gzipped), fetched only once a layout contains a person or the walkers are
  switched on; people-rb-more.glb about 1.42 MB (950 KB gzipped), fetched
  once the first is in. Until then a person drawn with one of its bodies
  shows the first body on the same skeleton. Male_Adult_04's afro shows
  faint card seams up close, from the source; at house scale they don't.

- **people-rb-sharp-`<body>`.glb** (#1208): each body's sharp level, one
  file per body: the release's `mid` mesh (not simplified, about 1.7 times
  the triangles) with 1024 px colour maps (cut-outs 512 px), WebP, no face
  shapes, no clips. Fetched only in photo mode, for the people in view, and
  in EXPLORE for the people within a few metres (`three/sharp-people.ts`),
  never on phones or the Low tier, and never precached by the offline
  worker (cached on first fetch). A person keeps its light skeleton; the
  sharp file lends its geometry, maps and inverse bind matrices, so the
  build checks that both levels skin to the same joints in the same order.

  | File | Bytes | Gzipped |
  | --- | --- | --- |
  | people-rb-sharp-female.glb | 491,800 | 386,387 |
  | people-rb-sharp-male.glb | 463,136 | 371,576 |
  | people-rb-sharp-female2.glb | 464,340 | 346,763 |
  | people-rb-sharp-male2.glb | 494,240 | 387,604 |
  | people-rb-sharp-female3.glb | 437,404 | 323,478 |
  | people-rb-sharp-male3.glb | 528,940 | 442,818 |
  | people-rb-sharp-female4.glb | 635,608 | 526,128 |
  | people-rb-sharp-male4.glb | 391,644 | 304,170 |

Rebuild all of them with `scripts/build-people-rocketbox.mjs --release v0.1.1`
(instructions in its header; its body list and `PERSON_BODIES` go
together). It downloads the release's three archives, checks them and every
file it takes from them against the release's index (and the index against
`people-source.json`, or GitHub's digest for another release), and stops at
any mismatch. With the tool versions named in its header, a rebuild from
v0.1.1 reproduces the committed files byte for byte:
`node scripts/build-people-rocketbox.mjs --release v0.1.1 --check` says so
and writes nothing. A local checkout's `out/` folder still works in place
of `--release`. Building from another release rewrites `people-source.json`. The people wear
their own clothes, so a person has no colour to pick. Their measures, per
skeleton (where the hips sit, the seat height the sitting pose suits, the
buttocks and shins, the walk's speed), are in `lib/person-measures.ts`;
re-measure them when the files are rebuilt from other avatars or clips
(`three/people-model.test.ts` checks every body against them).

## person-portraits.webp

The eight bodies' portraits for the person picker and the catalogue card
(#1201): one 96 px square per body, in `PERSON_BODIES` order, head and
shoulders in the idle pose on a transparent ground. Rendered from
people-rb.glb and people-rb-more.glb (so the same Microsoft Rocketbox MIT
licence applies) by `scripts/build-person-portraits.mjs`; rerun it when
those files change.
