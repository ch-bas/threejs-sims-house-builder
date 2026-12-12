# Assets

## people-rb.glb and people-rb-more.glb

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

- **Source:** Microsoft Rocketbox, <https://github.com/microsoft/Microsoft-Rocketbox>,
  converted to glTF by the rocketbox-threejs pipeline (its `low` LOD and its
  per-skeleton clip sets).
- **License:** MIT, Copyright (c) 2020 Microsoft. The notice is in
  `scripts/licenses/microsoft-rocketbox.txt` and in the deployed
  `third-party-licenses.txt`.
- **Contents:** one scene per body with an 80-bone Biped skin; no face
  shapes; colour textures only (512 px, the cut-outs, hair, lashes and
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
  from the idle's first frame, baked into the rig, and are never animated;
  keys are thinned to 15 per second.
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

Rebuild both with `scripts/build-people-rocketbox.mjs` (instructions in its
header; its body list and `PERSON_BODIES` go together). The people wear
their own clothes, so a person has no colour to pick. Their measures, per
skeleton (where the hips sit, the seat height the sitting pose suits, the
buttocks and shins, the walk's speed), are in `lib/person-measures.ts`;
re-measure them when the files are rebuilt from other avatars or clips
(`three/people-model.test.ts` checks every body against them).
