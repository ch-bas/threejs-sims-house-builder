# Assets

## people-rb.glb

The people: a woman and a man, used for placed people and the walkers.

- **Source:** Microsoft Rocketbox, <https://github.com/microsoft/Microsoft-Rocketbox>,
  converted to glTF by the rocketbox-threejs pipeline (its `low` LOD and its
  per-skeleton clip sets).
- **License:** MIT, Copyright (c) 2020 Microsoft. The notice is in
  `scripts/licenses/microsoft-rocketbox.txt` and in the deployed
  `third-party-licenses.txt`.
- **Contents:** `Female_Adult_01` and `Male_Adult_01` (the two reference
  rigs the Rocketbox clips were made on, so nothing is rescaled), one scene
  each (`female`, `male`) with an 80-bone Biped skin; no face shapes; colour
  textures only (512 px, the hair and lashes cut-out 256 px, WebP); nine
  clips per body, each from its own skeleton's set, named `<body>/<name>`:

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
  from the idle's first frame, baked into the rig, and are never animated;
  keys are thinned to 15 per second.
- **Processing:** no meshopt compression (its decoder is WebAssembly, which
  the CSP doesn't allow); mesh attributes stay quantized
  (`KHR_mesh_quantization`, decoded natively by `GLTFLoader`), rotations
  16-bit. The textures need `blob:` in the CSP's `img-src` and `connect-src`
  (GLTFLoader's embedded images). About 790 KB, fetched only once a layout
  contains a person or the walkers are switched on.

Rebuild with `scripts/build-people-rocketbox.mjs` (instructions in its
header). The people wear their own clothes: a person's colour dresses only
the procedural figure drawn until the file has loaded. Their measures
(where the hips sit, the seat height the sitting pose suits, the walk's
speed) are in `lib/person-measures.ts`; re-measure them when the file is
rebuilt from other avatars or clips (`three/people-model.test.ts` checks
them against the file).
