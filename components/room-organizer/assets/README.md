# Assets

## people.glb

Rigged, animated mannequin used for placed people and the walking NPCs.

- **Source:** Quaternius, *Universal Animation Library* (Standard/free edition),
  <https://quaternius.itch.io/universal-animation-library>, taken from the
  glTF mirror at <https://github.com/J-Ponzo/gltf-universal-animation-library>.
- **License:** CC0 1.0 — no attribution required; credited anyway in the README.
- **Contents:** the `Mannequin` mesh and its 53-bone skin, plus ten clips:
  `Idle_Loop`, `Idle_Talking_Loop`, `Walk_Loop`, `Dance_Loop`, `Interact`,
  `PickUp_Table`, `Sitting_Enter`, `Sitting_Idle_Loop`, `Sitting_Talking_Loop`,
  `Sitting_Exit` (the other 36 are dropped).
- **Processing:** keyframes resampled, vertex attributes quantized
  (`KHR_mesh_quantization`, decoded natively by `GLTFLoader` — no decoder
  to ship), unused data pruned. About 730 KB, fetched only once a layout
  contains a person or the walkers are switched on.

Rebuild with `scripts/build-people-glb.mjs` (instructions in its header).

At load, `three/people-outfits.ts` sorts the mesh's triangles into body
regions by their strongest bone (head, torso, arms, hands, hips, legs, feet)
so each person can be dressed with one material per region, and builds the
hair meshes once against the rest pose. Nothing about that is baked into the
file.

## people-rb.glb

Two realistic people, a woman and a man, for the `realistic` people style
(a spike: the mannequin stays the default; `?people=realistic` in the page
URL switches, see `three/people-model.ts`).

- **Source:** Microsoft Rocketbox, <https://github.com/microsoft/Microsoft-Rocketbox>,
  converted to glTF by the rocketbox-threejs pipeline (its `low` LOD and its
  per-skeleton clip sets).
- **License:** MIT, Copyright (c) 2020 Microsoft. The notice is in
  `scripts/licenses/microsoft-rocketbox.txt` and in the deployed
  `third-party-licenses.txt`.
- **Contents:** `Female_Adult_01` and `Male_Adult_01` (the two reference
  rigs the Rocketbox clips were made on, so nothing is rescaled), one scene
  each with an 80-bone Biped skin; no face shapes; colour textures only
  (512 px, the hair and lashes cut-out 256 px, WebP); nine clips per body,
  each from its own skeleton's set, named `<body>/<name>`:

  | House builder clip | Rocketbox clip | Cut |
  | --- | --- | --- |
  | `Idle_Loop` | `idle_breathe` | whole (2.7 s) |
  | `Idle_Talking_Loop` | `talk` | first 9 s, closed with a 0.8 s blend |
  | `Walk_Loop` | `walk` | whole, forward travel removed (in place) |
  | `Sitting_Enter` | `sit_down_chair` | whole |
  | `Sitting_Idle_Loop` (also stands in for `Sitting_Talking_Loop`) | `sit_chair_idle` | first 9 s, closed |
  | `Sitting_Exit` | `stand_up_chair` | whole |
  | `Interact` | `knock_door` | whole |
  | `PickUp_Table` | `drink` | first 4.5 s, settled back to the first frame |
  | `Dance_Loop` | `wave` (Rocketbox has no dance) | whole, played once |

  Rocketbox has no lying clip either: a sleeper sits on the bed, as the
  mannequin does. Fingers and the face rig take their pose from the idle's first frame, baked into the rig, and are never animated; keys are thinned
  to 15 per second.
- **Processing:** no meshopt compression (its decoder is WebAssembly, which
  the CSP doesn't allow); mesh attributes stay quantized
  (`KHR_mesh_quantization`), rotations 16-bit. The textures need `blob:` in
  the CSP's `img-src` and `connect-src` (GLTFLoader's embedded images).
  About 790 KB, fetched only in the realistic style, once a layout contains
  a person or the walkers are switched on.

Rebuild with `scripts/build-people-rocketbox.mjs` (instructions in its
header). The avatars wear their own clothes: the outfits of
`three/people-outfits.ts` don't apply to them, and a person's colour doesn't
tint them.
