# Assets

## people-rb.glb, people-rb-more.glb, people-rb-clips.glb, people-rb-work.glb and people-rb-children.glb

The people: four women and four men, used for placed people and the
walkers (`PERSON_BODIES` in `lib/person-measures.ts`), and five people in
work clothes for the career's clients and the delivery (`WORK_BODIES`,
#1207), and two children for a career household's children
(`CHILD_BODIES`, #1197).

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
| `delivery` | `Delivery_Male_01` | male | people-rb-work.glb |
| `business` | `Business_Male_01` | male | people-rb-work.glb |
| `builder` | `Construction_Female_01` | female | people-rb-work.glb |
| `medic` | `Medical_Male_02` | male | people-rb-work.glb |
| `pilot` | `Pilot_Female_01` | female | people-rb-work.glb |
| `girl` | `Female_Child_01` | its own (plays female) | people-rb-children.glb |
| `boy` | `Male_Child_01` | its own (plays male) | people-rb-children.glb |

The skeleton column is the rig's, not the name's: the build measures each
rig's leg length against the two reference rigs (within 0.5 %) and stops
when a body is listed on the other one. Some women in uniform
(`Police_Female_01`, `Fire_Female_01` to `03`) are built on the male
skeleton; listed as `female` they would stop the build, so they always
play the clips made for their rig.

- **Source:** Microsoft Rocketbox, <https://github.com/microsoft/Microsoft-Rocketbox>
  (commit `0943055d`), converted to glTF by rocketbox-threejs v0.1.1,
  <https://github.com/ch-bas/rocketbox-threejs/releases/tag/v0.1.1> (its
  `low` archive, its `mid` archive for the sharp bodies and its
  per-skeleton clip sets, the `animations` archive).
  `people-source.json` records that release, the SHA-256 of its index and
  archives, and of the files built from it.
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
  people-rb-more.glb +17,528, +5,207 gzipped; people-rb-work.glb +14,952,
  +4,220 gzipped; people-rb-children.glb +5,068, +1,757 gzipped: the
  client, the delivery and the children are walkers too). Their normal deltas would
  triple that and don't show, at house scale or in a photo, so they are
  left out. Kept dense, as the release has them, the shapes would be some
  100 KB a body. The GLB export leaves them out.
- **people-rb-work.glb** (#1207, 1,057,700 bytes, 700,087 gzipped): the
  five people in work clothes (meshes and rigs, no clips, processed like
  the others, `low` level, 512 px colour textures), fetched only when one
  is shown: a career client at the hand-over, the delivery after a run
  of garden pieces is bought with the walkers on, or the builder beside a
  partition the wall tool adds in 3D with the walkers on. A house that
  never shows one never downloads it. The two skeletons' `interact` takes
  don't keep time: the male one's knock is driven at its end
  (`knockClipTime`), the female one knocks by itself from 0.85 s, so the
  builder (female rig) knocks with its own take (`wallKnock` in
  `lib/builder-visit.ts`, by the rig's skeleton, never the name's). Each plays the clips of the first body on its
  skeleton, and the everyday clips. Picked among 33 work-clothes avatars
  for sitting like the everyday bodies on their skeleton (the seat of the
  trousers within 1.5 cm of `sitSurfaceHeight`, the buttocks no deeper,
  the shins no nearer): skirts, long coats, tool belts and turnout gear
  sink into the seat or the backrest (`Business_Female_03`'s skirt 3.3 cm,
  `Medical_Female_01` 3.7 cm, `Medical_Male_01` 11 cm, `Fire_Female_01`'s
  back 2.4 cm), and `Medical_Male_04` wears a mask. With 256 px textures
  the file would be about 130 KB smaller; most of it is geometry, so the
  textures stay at the other bodies' size.
- **people-rb-children.glb** (#1197, 332,504 bytes, 218,447 gzipped):
  a girl and a boy (meshes and rigs, no clips, processed like the others),
  fetched only when a child is shown: the children of a career household
  at the hand-over. Each child is on a rig of its own (leg length 0.700 m
  for the girl, 0.634 m for the boy, against the reference rigs' 0.834 and
  0.802 m; hips 0.757 and 0.705 m above the toes against 0.921 and
  0.893 m), so it plays the set of its gender with the hips' track scaled
  by its hip height over the rig's (0.82 and 0.79, `three/child-people`):
  played as is, the adult hips would lift it 16 to 19 cm off the ground.
  It is drawn at its own height and its measures (`childMeasures`) are its
  skeleton's scaled the same way; on an adult seat it is lifted to the
  seat and its feet hang. Rocketbox has no child clips: the motion is an
  adult's, on a child's proportions.
- **people-rb-clips.glb** (about 435 KB, 240 KB gzipped): the everyday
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
  | `walkStart` | `walk_start` | whole, its travel kept | setting off (#1204) |
  | `walkStop` | `walk_stop` | whole, its travel kept | stopping on the spot (#1204) |
  | `turnLeft`, `turnRight` | `turn_left_90`, `turn_right_90` | whole, their turn kept | turning a quarter while standing (#1204) |

  The table pair comes in from the sitter's right with a quarter turn and
  0.65 m of travel and leaves to its left: the walker's group stands still
  while each plays and moves at the cuts (lib/table-sit), where the source
  chains its clips pose for pose. Left out: `newspaper` (the source is a
  standing idle with a paper held at the side, not reading; the walkers
  read with `sitTable`'s arms and a paper of their own), and
  `idle` (the breathing idle stands in), `drink` and `knock_door` already
  being in the first file. The start, the stop and the turns move the
  walker by their own travel and turn: the walkers take a root out of the
  hips at run time (`lib/npc-steps`, `three/walker-feet`) and play them in
  place.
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

- **people-rb-sharp-`<body>`.glb** (#1208): each household body's sharp level
  (the eight; the work clothes and the children have none), one file per
  body: the release's `mid` mesh (not simplified, about 1.7 times
  the triangles) with 1024 px colour maps (cut-outs 512 px), WebP, the same
  three face shapes (#1209), no clips. Fetched only in photo mode, for the people in view, and
  in EXPLORE for the people within a few metres (`three/sharp-people.ts`),
  never on phones or the Low tier, and never precached by the offline
  worker (cached on first fetch). A person keeps its light skeleton; the
  sharp file lends its geometry, maps and inverse bind matrices, so the
  build checks that both levels skin to the same joints in the same order.

  | File | Bytes | Gzipped |
  | --- | --- | --- |
  | people-rb-sharp-female.glb | 496,564 | 387,645 |
  | people-rb-sharp-male.glb | 467,848 | 372,830 |
  | people-rb-sharp-female2.glb | 468,900 | 347,836 |
  | people-rb-sharp-male2.glb | 498,724 | 388,901 |
  | people-rb-sharp-female3.glb | 441,988 | 324,702 |
  | people-rb-sharp-male3.glb | 533,804 | 444,118 |
  | people-rb-sharp-female4.glb | 640,420 | 527,387 |
  | people-rb-sharp-male4.glb | 396,372 | 305,356 |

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
