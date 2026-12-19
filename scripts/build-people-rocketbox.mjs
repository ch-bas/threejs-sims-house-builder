// Builds the people of the house builder (three/people-model.ts), eight
// Microsoft Rocketbox avatars (MIT), four women and four men, in two files.
// Not part of the app build.
// - components/room-organizer/assets/people-rb.glb: the first woman and man,
//   with the clips every body plays (one set per skeleton), fetched first;
// - components/room-organizer/assets/people-rb-more.glb: the other six,
//   meshes and rigs only, fetched once the first file is in. Each plays the
//   clips of the first body on its skeleton (the same bone names);
// - components/room-organizer/assets/people-rb-work.glb (#1207): people in
//   work clothes, meshes and rigs only, fetched only when one is shown (a
//   career client, a delivery). Each plays the clips of the skeleton its rig
//   is built on, measured here (`rigSkeleton`): some women in uniform are
//   built on the male one;
// - components/room-organizer/assets/people-rb-children.glb (#1197): two
//   children, each on a rig of its own (no reference skeleton's), playing
//   the set of its gender with the hips scaled to its size at run time
//   (three/child-people), fetched only when a child is shown;
// - components/room-organizer/assets/people-rb-sharp-<body>.glb: one per
//   household body (the eight above; not the work clothes or the
//   children), its `mid` mesh with 1024 px textures and no clips, fetched only in
//   photo mode and face to face in EXPLORE (#1208, three/sharp-people.ts),
//   which swaps its geometry and maps onto a person drawn with the light body.
//
// The input is the output of the rocketbox-threejs conversion
// (https://github.com/ch-bas/rocketbox-threejs): a published release (#1213),
// or a local checkout's `out/` folder (`<Name>.low.glb`, `<Name>.mid.glb` and
// `animations/rocketbox-anims-<skeleton>.glb`).
//
//   npm i --no-save @gltf-transform/core@4.5.1 @gltf-transform/functions@4.5.1 @gltf-transform/extensions@4.5.1 meshoptimizer@1.3.0 sharp@0.35.6
//   node scripts/build-people-rocketbox.mjs --release v0.1.1 [people-rb.glb] [people-rb-more.glb] [people-rb-clips.glb] [people-rb-work.glb] [people-rb-children.glb] [people-rb-sharp-<body>.glb …]
//   node scripts/build-people-rocketbox.mjs --release v0.1.1 --check
//   node scripts/build-people-rocketbox.mjs <rocketbox-threejs>/out [people-rb.glb] [people-rb-more.glb] [people-rb-clips.glb] [people-rb-work.glb] [people-rb-children.glb] [people-rb-sharp-<body>.glb …]
//
// With --release, the release's index.json is checked against its SHA-256 in
// assets/people-source.json when that release is the recorded one, else
// against the digest GitHub lists for the asset; the low- and mid-level
// archives and the animations archive against the index, and every file taken out of
// them against its own entry there. Any mismatch stops the build. Nothing
// is taken from an archive but the files named in the index. --check builds
// into a temporary folder and compares with the committed files byte for
// byte (and with the hashes in assets/people-source.json), writing nothing.
// Temporary folders are removed however the build ends; a download that
// fails or stalls (10 min per archive) stops it with one line, not a stack.
// The versions above are the ones the committed files were built with: the
// WebP encoder (sharp's libvips) decides the texture bytes, so another
// version builds a working but different file.
//
// What it writes, and why:
// - one scene per body (lib/person-measures PERSON_BODIES: 'female', 'male',
//   'female2' …), each the avatar's own rig and its skinned meshes (body,
//   head, hair/lashes; glasses for Business_Female_02), the `low` mesh;
// - three face shapes (morph targets: smile, frown, inner brows up; #1209,
//   `FACE_SHAPES`), sparse; the rest dropped. No normal or roughness maps:
//   at house scale they don't show, and they are most of the bytes;
// - colour textures at 512 px (the cut-outs, hair, lashes and glasses, at
//   256 px), WebP;
// - the first two bodies' clips from their own skeleton's set (both
//   reference rigs, so nothing is rescaled), renamed `<body>/<name>`;
// - long loops cut and closed with a short blend back to their first frame,
//   one-shots cut, the walk's forward travel taken out (the walkers move the
//   body themselves), keys thinned to 15 per second;
// - finger and face bones not animated at all: their pose from the first
//   frame of the idle is written into the rig instead (a relaxed hand), so
//   they cost no tracks. The face is moved at run time instead, by its
//   bones (three/person-face.ts: blinks, a talking jaw, a smile), which
//   costs no bytes: the source's dense face shapes would cost about 100 KB a body;
// - no meshopt compression: decoding it needs WebAssembly, which the app's
//   CSP does not allow. Rotations stay 16-bit (core glTF), mesh attributes
//   stay quantized (KHR_mesh_quantization, decoded natively by GLTFLoader).
import { mkdir, readFile, writeFile as writeBytes } from 'node:fs/promises';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, mergeDocuments, prune, textureCompress, unpartition } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { ReleaseError, download, releaseFiles, sha256, unzipEntries, verify, withTemporaryFolders } from './people-release.mjs';

/**
 * Kept in step with PERSON_BODIES and WORK_BODIES in lib/person-measures.ts.
 * `clips`: the body that carries its skeleton's set. `file`: which output
 * it goes into (0 people-rb.glb, 1 people-rb-more.glb, 3 people-rb-work.glb,
 * 4 people-rb-children.glb).
 * `skeleton` is checked against the rig (`rigSkeleton`).
 */
const BODIES = [
  { body: 'female', avatar: 'Female_Adult_01', skeleton: 'female', clips: true, file: 0 },
  { body: 'male', avatar: 'Male_Adult_01', skeleton: 'male', clips: true, file: 0 },
  { body: 'female2', avatar: 'Female_Adult_11', skeleton: 'female', file: 1 },
  { body: 'male2', avatar: 'Male_Adult_04', skeleton: 'male', file: 1 },
  { body: 'female3', avatar: 'Business_Female_01', skeleton: 'female', file: 1 },
  { body: 'male3', avatar: 'Male_Adult_03', skeleton: 'male', file: 1 },
  { body: 'female4', avatar: 'Business_Female_02', skeleton: 'female', file: 1 },
  { body: 'male4', avatar: 'Male_Adult_09', skeleton: 'male', file: 1 },
  // #1207: work clothes, each one that sits like the everyday bodies on its skeleton (seat, buttocks, shins).
  { body: 'delivery', avatar: 'Delivery_Male_01', skeleton: 'male', file: 3 },
  { body: 'business', avatar: 'Business_Male_01', skeleton: 'male', file: 3 },
  { body: 'builder', avatar: 'Construction_Female_01', skeleton: 'female', file: 3 },
  { body: 'medic', avatar: 'Medical_Male_02', skeleton: 'male', file: 3 },
  { body: 'pilot', avatar: 'Pilot_Female_01', skeleton: 'female', file: 3 },
  // #1197: children, each on a rig of its own (`child`), playing its gender's set with the hips scaled at run time.
  { body: 'girl', avatar: 'Female_Child_01', skeleton: 'female', child: true, file: 4 },
  { body: 'boy', avatar: 'Male_Child_01', skeleton: 'male', child: true, file: 4 },
];

/**
 * House builder name → Rocketbox clip, and how it is cut. `after`: the clip
 * starts where that one ends. Upstream, sit_down_chair moves the hips back
 * from where the feet stood, but sit_chair_idle and stand_up_chair start
 * with the hips at the origin; the walkers keep the body's origin on the
 * feet's spot for the whole sit, so those two are shifted (x, z) to begin
 * where sit_down_chair ends. `loop` clips are
 * cut at `cut` seconds and blended back to frame 0 over `blend`; one-shots
 * are cut at `cut`. Durations per skeleton differ (separate takes).
 */
const CLIPS = [
  { name: 'idle', from: 'idle_breathe', loop: true },
  { name: 'talk', from: 'talk', loop: true, cut: 9, blend: 0.8 },
  { name: 'walk', from: 'walk', loop: true, inPlace: true },
  { name: 'sitDown', from: 'sit_down_chair', loop: false },
  { name: 'sitIdle', from: 'sit_chair_idle', loop: true, cut: 9, blend: 0.8, after: 'sitDown' },
  { name: 'standUp', from: 'stand_up_chair', loop: false, after: 'sitDown' },
  { name: 'interact', from: 'knock_door', loop: false, cut: 3.2 },
  { name: 'pickUp', from: 'drink', loop: false, cut: 4.5, blend: 0.8, settle: true },
  { name: 'wave', from: 'wave', loop: false, cut: 5.6 },
];
/**
 * The everyday clips (people-rb-clips.glb), per skeleton, fetched later.
 * `fps` thins slow loops further; `start` skips the opening (the phone
 * taken out). `emit: false`: shaped only so that
 * another clip can start where it ends. The seated loops are cut as long as
 * `sitIdle` (9 s), so the run time can join one's legs to another's arms
 * (three/people-model `upperBodyOver`) without a hitch at the loop.
 */
const EXTRA_CLIPS = [
  { name: 'sitDown', from: 'sit_down_chair', loop: false, emit: false },
  { name: 'idleLook', from: 'idle_look_around', loop: true, fps: 12 },
  { name: 'yawn', from: 'yawn', loop: false, cut: 6, blend: 0.8, settle: true, fps: 12 },
  { name: 'listen', from: 'listen', loop: true, cut: 7, blend: 0.8, fps: 10 },
  { name: 'phoneTalk', from: 'phone_talk', loop: true, start: 4, cut: 7, blend: 0.8, fps: 10 },
  { name: 'phoneText', from: 'phone_text', loop: true, start: 3, cut: 9, blend: 0.8, fps: 10 },
  { name: 'work', from: 'work_table', loop: true, cut: 7, blend: 0.8, fps: 12 },
  { name: 'sitTable', from: 'sit_table_idle', loop: true, cut: 9, blend: 0.8, fps: 10, after: 'sitDown' },
  { name: 'stroll', from: 'stroll', loop: true, inPlace: true },
  { name: 'sitDownTable', from: 'sit_down_table', loop: false },
  { name: 'standUpTable', from: 'stand_up_table', loop: false, after: 'sitDown' },
  // #1204: setting off, stopping and quarter turns, their travel and turn kept:
  // the run time takes both out of the hips and moves the walker by them.
  { name: 'walkStart', from: 'walk_start', loop: false },
  { name: 'walkStop', from: 'walk_stop', loop: false },
  { name: 'turnLeft', from: 'turn_left_90', loop: false },
  { name: 'turnRight', from: 'turn_right_90', loop: false },
];
/**
 * The face shapes each body keeps (#1209), each the sum of the ARKit shapes
 * named (both sides in one): enough for a smile, a frown and raised (inner)
 * brows. Tired eyes are the eyelid bones half shut (three/person-face.ts),
 * which costs nothing. Stored sparse (only the vertices a shape moves, a
 * tenth of the head or fewer), positions only: their normal deltas cost
 * three times the bytes and don't show at house scale or in a photo.
 * Floats: glTF Transform 4.5.1 writes a normalized sparse accessor's values
 * as its denormalized floats cast to integers, all zeros.
 * Order matters: the run time reads them by these names (three/person-expression.ts).
 */
const FACE_SHAPES = [
  { name: 'smile', from: ['AK_44_MouthSmileLeft', 'AK_45_MouthSmileRight'] },
  { name: 'frown', from: ['AK_30_MouthFrownLeft', 'AK_31_MouthFrownRight'] },
  { name: 'browsUp', from: ['AK_03_BrowInnerUp'] },
];
const FPS = 15;
const PELVIS = 'Bip01 Pelvis';
const HEAD = 'Bip01 Head';

const ASSETS = 'components/room-organizer/assets';
/**
 * The sharp bodies (#1208): the level they are taken from and their texture
 * sizes (colour, cut-outs). One file per body, so a photo of two people
 * fetches two.
 */
const SHARP = { level: 'mid', texture: 1024, cutout: 512 };
const sharpFile = (body) => `people-rb-sharp-${body}.glb`;
/** The bodies with a sharp file: the household's eight (files 0 and 1). */
const SHARP_BODIES = BODIES.filter((spec) => spec.file <= 1);
const COMMITTED = ['people-rb.glb', 'people-rb-more.glb', 'people-rb-clips.glb', 'people-rb-work.glb', 'people-rb-children.glb', ...SHARP_BODIES.map(({ body }) => sharpFile(body))].map((file) =>
  path.join(ASSETS, file)
);
/** The avatar release the committed files were built from, and their hashes (written by a release build). */
const SOURCE_RECORD = path.join(ASSETS, 'people-source.json');
const REPOSITORY = 'ch-bas/rocketbox-threejs';

const args = process.argv.slice(2);
const releaseAt = args.indexOf('--release');
const release = releaseAt >= 0 ? args[releaseAt + 1] : null;
const check = args.includes('--check');
const positional = args.filter((arg, i) => !arg.startsWith('--') && (releaseAt < 0 || i !== releaseAt + 1));
const folder = release ? null : positional.shift();
if (releaseAt >= 0 && !/^v\d+\.\d+\.\d+$/.test(release ?? '')) usage('--release takes a version, vX.Y.Z');
if (!release && !folder) usage();
if (check && (!release || positional.length > 0)) usage('--check takes a release and no file names');
/** The release's files, laid out as a checkout's out/ (set by `main`); else the folder given. */
let src = folder;

function usage(problem) {
  if (problem) console.error(problem);
  console.error(
    'usage: node scripts/build-people-rocketbox.mjs --release vX.Y.Z [--check] [people-rb.glb] [people-rb-more.glb] [people-rb-clips.glb] [people-rb-work.glb] [people-rb-children.glb]\n' +
      '       node scripts/build-people-rocketbox.mjs <rocketbox-threejs>/out [people-rb.glb] [people-rb-more.glb] [people-rb-clips.glb] [people-rb-work.glb] [people-rb-children.glb]',
  );
  process.exit(1);
}

/** The release's index.json, checked (see the header). */
async function releaseIndex(tag) {
  const base = `https://github.com/${REPOSITORY}/releases/download/${tag}`;
  const bytes = await download(`${base}/index.json`, { timeoutMs: 30_000 });
  const record = JSON.parse(await readFile(SOURCE_RECORD, 'utf8').catch(() => '{}'));
  if (record.release === tag) {
    verify(`${tag} index.json`, bytes, record.index);
  } else {
    const listing = JSON.parse((await download(`https://api.github.com/repos/${REPOSITORY}/releases/tags/${tag}`, { timeoutMs: 30_000 })).toString('utf8'));
    const digest = listing.assets?.find((asset) => asset.name === 'index.json')?.digest;
    if (!/^sha256:[0-9a-f]{64}$/.test(digest ?? '')) throw new ReleaseError(`release ${tag} lists no SHA-256 for index.json`);
    verify(`${tag} index.json`, bytes, digest.slice('sha256:'.length));
  }
  const index = JSON.parse(bytes.toString('utf8'));
  if (`v${index.version}` !== tag) throw new ReleaseError(`${tag} index.json is of version ${index.version}`);
  return { base, index, sha256: sha256(bytes) };
}

/**
 * Downloads and checks the release's two archives, and writes the files the
 * build reads into a temporary folder laid out as a checkout's out/.
 */
async function releaseFolder(tag, folder) {
  const { base, index, sha256: indexHash } = await releaseIndex(tag);
  const dir = await folder('people-release-');
  await mkdir(path.join(dir, 'animations'));
  const plan = releaseFiles(index, BODIES.map(({ avatar }) => avatar), ['low', SHARP.level]);
  for (const { archive, files } of plan) {
    const bytes = await download(`${base}/${archive.file}`);
    verify(archive.file, bytes, archive.sha256);
    console.log(`${archive.file}: ${(bytes.length / 1024 / 1024).toFixed(1)} MB, SHA-256 checked`);
    const found = unzipEntries(
      bytes,
      files.map((file) => file.file),
    );
    for (const file of files) {
      const content = found.get(file.file);
      verify(`${archive.file}: ${file.file}`, content, file.sha256);
      await writeBytes(path.join(dir, file.target), content);
    }
  }
  return { dir, index, indexHash };
}


await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

/** Nodes held still: the fingers and everything under the head (face rig). */
function heldStill(node) {
  if (/ Finger\d/.test(node.getName())) return true;
  for (let parent = node.getParentNode(); parent; parent = parent.getParentNode()) {
    if (parent.getName() === HEAD) return true;
  }
  return false;
}

function slerp(a, b, t) {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = dot < 0 ? -1 : 1;
  dot *= sign;
  let wa = 1 - t;
  let wb = t * sign;
  if (dot < 0.9995) {
    const theta = Math.acos(dot);
    const sin = Math.sin(theta);
    wa = Math.sin((1 - t) * theta) / sin;
    wb = (Math.sin(t * theta) / sin) * sign;
  }
  const out = [0, 1, 2, 3].map((i) => wa * a[i] + wb * b[i]);
  const len = Math.hypot(...out);
  return out.map((v) => v / len);
}

const smooth = (t) => t * t * (3 - 2 * t);

/**
 * One clip's channel as plain float keys: times and per-key values, decoded
 * from normalized int16 where needed.
 */
function readChannel(channel) {
  const sampler = channel.getSampler();
  const input = sampler.getInput();
  const output = sampler.getOutput();
  const times = Array.from(input.getArray());
  const size = output.getElementSize();
  const values = [];
  const el = [];
  for (let i = 0; i < output.getCount(); i++) values.push([...output.getElement(i, el)]);
  return { node: channel.getTargetNode(), path: channel.getTargetPath(), times, values, size };
}

/** Cut, close, thin and flatten one clip's channels (see the header). */
function shapeClip(channels, spec) {
  // `start`: the clip begins this far in (a phone already in hand).
  const start = spec.start ?? 0;
  const end = channels[0].times[channels[0].times.length - 1] - start;
  const cut = Math.min(spec.cut ?? end, end);
  const blend = spec.blend ?? 0;
  const step = 1 / (spec.fps ?? FPS);
  const times = [];
  for (let t = 0; t < cut - 1e-4; t += step) times.push(Number(t.toFixed(5)));
  times.push(Number(cut.toFixed(5)));
  const sample = (ch, t) => {
    const ts = ch.times;
    if (t <= ts[0]) return ch.values[0];
    if (t >= ts[ts.length - 1]) return ch.values[ts.length - 1];
    let i = 1;
    while (ts[i] < t) i++;
    const f = (t - ts[i - 1]) / (ts[i] - ts[i - 1]);
    const a = ch.values[i - 1];
    const b = ch.values[i];
    return ch.path === 'rotation' ? slerp(a, b, f) : a.map((v, k) => v + (b[k] - v) * f);
  };
  return channels.map((ch) => {
    let values = times.map((t) => sample(ch, start + t));
    // The walk travels forward: keep the sway, drop the drift (x and z).
    if (spec.inPlace && ch.path === 'translation') {
      const first = values[0];
      const last = values[values.length - 1];
      values = values.map((v, i) => {
        const f = i / (values.length - 1);
        return [v[0] - (last[0] - first[0]) * f, v[1], v[2] - (last[2] - first[2]) * f];
      });
    }
    // Close a cut loop (or settle a cut one-shot) back onto frame 0.
    if ((spec.loop || spec.settle) && blend > 0 && cut < end - 1e-3) {
      const target = values[0];
      values = values.map((v, i) => {
        const t = times[i];
        if (t <= cut - blend) return v;
        const f = smooth(Math.min(1, (t - (cut - blend)) / blend));
        return ch.path === 'rotation' ? slerp(v, target, f) : v.map((x, k) => x + (target[k] - x) * f);
      });
    }
    return { ...ch, times, values };
  });
}

/**
 * Shapes `specs` from a skeleton's set (`anims`) into `doc`, named
 * `<prefix>/<name>`, on the nodes of `nodes` (by bone name), the prefix
 * stored in the clip's extras as `owner`. With no prefix, only the held pose (fingers and face) is taken from the idle.
 */
function addClips(doc, nodes, anims, skeleton, specs, prefix, owner = 'body') {
  const byName = new Map(anims.getRoot().listAnimations().map((a) => [a.getName(), a]));
  const inputs = new Map();
  const timeAccessor = (times) => {
    const key = `${times.length}:${times[times.length - 1]}`;
    let accessor = inputs.get(key);
    if (!accessor) {
      accessor = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(times));
      inputs.set(key, accessor);
    }
    return accessor;
  };
  const ends = new Map();
  for (const spec of specs) {
    const source = byName.get(spec.from);
    if (!source) throw new Error(`${skeleton} set has no ${spec.from}`);
    const channels = source
      .listChannels()
      .map(readChannel)
      // No scale tracks exist; only the pelvis translates.
      .filter((ch) => ch.path === 'rotation' || (ch.path === 'translation' && ch.node.getName() === PELVIS));
    // Fingers and the face: posed once from the idle (below), never animated.
    const moving = channels.filter((ch) => !(ch.path === 'rotation' && heldStill(ch.node)));
    if (spec.name === 'idle') {
      for (const ch of channels) {
        if (ch.path === 'rotation' && heldStill(ch.node)) nodes.get(ch.node.getName())?.setRotation(ch.values[0]);
      }
    }
    // A body without its own set only takes the held pose from the idle.
    if (!prefix) continue;
    const shaped = shapeClip(moving, spec);
    const pelvis = shaped.find((ch) => ch.path === 'translation');
    if (pelvis) ends.set(spec.name, pelvis.values[pelvis.values.length - 1]);
    if (pelvis && spec.after) {
      const end = ends.get(spec.after);
      if (!end) throw new Error(`${spec.name} must come after ${spec.after}`);
      const [dx, , dz] = pelvis.values[0].map((v, k) => end[k] - v);
      pelvis.values = pelvis.values.map(([x, y, z]) => [x + dx, y, z + dz]);
    }
    if (spec.emit === false) continue;
    const anim = doc.createAnimation(`${prefix}/${spec.name}`);
    anim.setExtras({ [owner]: prefix, loop: spec.loop, source: spec.from });
    for (const ch of shaped) {
      const target = nodes.get(ch.node.getName());
      if (!target) continue;
      let output;
      if (ch.path === 'rotation') {
        const array = new Int16Array(ch.values.length * 4);
        ch.values.forEach((q, i) => q.forEach((v, k) => (array[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, v)) * 32767))));
        output = doc.createAccessor().setType('VEC4').setArray(array).setNormalized(true);
      } else {
        output = doc.createAccessor().setType('VEC3').setArray(new Float32Array(ch.values.flat()));
      }
      const sampler = doc.createAnimationSampler().setInput(timeAccessor(ch.times)).setOutput(output).setInterpolation('LINEAR');
      anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(target).setTargetPath(ch.path).setSampler(sampler));
    }
  }
}

/**
 * The rest-pose leg length (pelvis to left foot, m) of a rig, from its
 * nodes' transforms: the reference rigs' tell the skeletons apart.
 */
function legLength(doc) {
  const nodes = new Map(doc.getRoot().listNodes().map((n) => [n.getName(), n]));
  const at = (name) => {
    const node = nodes.get(name);
    if (!node) throw new Error(`no ${name} bone`);
    const m = node.getWorldMatrix();
    return [m[12], m[13], m[14]];
  };
  const [a, b] = [at(PELVIS), at('Bip01 L Foot')];
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

const referenceLegs = new Map();
/**
 * The skeleton a rig is built on (#1207): the reference rig's whose leg
 * length it has within 0.5 %, else null (the children). Some women in
 * uniform are built on the male one, so a name or a gender doesn't say.
 */
async function rigSkeleton(doc) {
  const legs = legLength(doc);
  for (const [skeleton, avatar] of [['female', 'Female_Adult_01'], ['male', 'Male_Adult_01']]) {
    if (!referenceLegs.has(skeleton)) referenceLegs.set(skeleton, legLength(await io.read(path.join(src, `${avatar}.low.glb`))));
    if (Math.abs(legs / referenceLegs.get(skeleton) - 1) <= 0.005) return skeleton;
  }
  return null;
}

async function buildBody({ body, avatar, skeleton, clips, child }, level = 'low') {
  const doc = await io.read(path.join(src, `${avatar}.${level}.glb`));
  const rig = await rigSkeleton(doc);
  // A child is on a rig of its own and plays its gender's set (`skeleton`).
  const expected = child ? null : skeleton;
  if (rig !== expected) throw new Error(`${avatar} is built on the ${rig ?? 'no reference'} skeleton, not ${expected ? `the ${expected} one` : 'one of its own'}`);
  const root = doc.getRoot();
  root.listScenes()[0].setName(body);
  // A few face shapes (#1209), the rest dropped.
  for (const mesh of root.listMeshes()) {
    keepFaceShapes(doc, mesh, avatar);
    mesh.setName(`${body}-${mesh.getName()}`);
  }
  for (const material of root.listMaterials()) {
    material.setNormalTexture(null);
    material.setMetallicRoughnessTexture(null);
    material.setRoughnessFactor(0.75);
    material.setMetallicFactor(0);
  }
  const nodes = new Map(root.listNodes().map((n) => [n.getName(), n]));
  // A sharp body lends only its geometry, skins and maps (three/sharp-people).
  if (level !== 'low') return doc;

  const anims = await io.read(path.join(src, 'animations', `rocketbox-anims-${skeleton}.glb`));
  addClips(doc, nodes, anims, skeleton, CLIPS, clips ? body : null);
  return doc;
}

/**
 * Replaces a mesh's face shapes with `FACE_SHAPES` (each the sum of its
 * sources), sparse, positions only (no normal deltas).
 * A mesh with no shapes (the body) keeps none.
 */
function keepFaceShapes(doc, mesh, avatar) {
  const names = mesh.getExtras()?.targetNames ?? [];
  const prims = mesh.listPrimitives();
  const hasTargets = prims.some((prim) => prim.listTargets().length > 0);
  for (const prim of prims) {
    const sources = prim.listTargets();
    if (hasTargets) {
      for (const shape of FACE_SHAPES) {
        const indices = shape.from.map((name) => names.indexOf(name));
        if (indices.some((i) => i < 0 || !sources[i])) throw new Error(`${avatar} has no ${shape.from.join(' or ')}`);
        const target = doc.createPrimitiveTarget(shape.name);
        target.setAttribute('POSITION', summed(doc, indices.map((i) => sources[i].getAttribute('POSITION'))));
        prim.addTarget(target);
      }
    }
    for (const target of sources) {
      prim.removeTarget(target);
      target.dispose();
    }
  }
  mesh.setWeights(hasTargets ? FACE_SHAPES.map(() => 0) : []);
  const extras = { ...mesh.getExtras() };
  if (hasTargets) extras.targetNames = FACE_SHAPES.map((shape) => shape.name);
  else delete extras.targetNames;
  mesh.setExtras(extras);
}

/**
 * The sum of some accessors' elements, as a sparse float accessor. Deltas
 * under a hundredth of a millimetre (the source's 16-bit steps) are none.
 */
function summed(doc, accessors) {
  const count = accessors[0].getCount();
  const size = accessors[0].getElementSize();
  const array = new Float32Array(count * size);
  const el = [];
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < size; k++) {
      let sum = 0;
      for (const accessor of accessors) sum += accessor.getElement(i, el)[k];
      array[i * size + k] = Math.abs(sum) < 1e-5 ? 0 : Math.fround(sum);
    }
  }
  return doc.createAccessor().setType(accessors[0].getType()).setArray(array).setSparse(true);
}

/** Merges the bodies into one document and writes it (see the header). */
async function writeFile(file, specs, level = 'low') {
  const [doc, ...rest] = await Promise.all(specs.map((spec) => buildBody(spec, level)));
  for (const other of rest) mergeDocuments(doc, other);
  const root = doc.getRoot();
  root.setDefaultScene(root.listScenes()[0]);
  // Meshopt is decoded on read; write it out plain (see the header).
  for (const extension of root.listExtensionsUsed()) {
    if (extension.extensionName === 'EXT_meshopt_compression') extension.dispose();
  }
  const [texture, cutout] = level === 'low' ? [512, 256] : [SHARP.texture, SHARP.cutout];
  await doc.transform(
    prune(),
    dedup(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', pattern: /opacity/, resize: [cutout, cutout], quality: 80 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', pattern: /^(?!.*opacity)/, resize: [texture, texture], quality: 80 }),
    unpartition()
  );
  await io.write(file, doc);
  if (level !== 'low') await sameSkins(specs[0], doc);
  const anims = root.listAnimations().map((a) => a.getName());
  console.log(`wrote ${file}: ${root.listScenes().map((s) => s.getName()).join(', ')}; ${anims.length} clips`);
}


/**
 * A sharp body's meshes must skin to the light body's joints in the same
 * order: the run time keeps the light skeleton and swaps only the geometry
 * (three/sharp-people.ts). Matched by material, which names each part.
 */
async function sameSkins({ avatar }, sharpDoc) {
  const joints = (doc) => {
    const byMaterial = new Map();
    for (const node of doc.getRoot().listNodes()) {
      const skin = node.getSkin();
      const mesh = node.getMesh();
      if (!skin || !mesh) continue;
      const names = skin.listJoints().map((joint) => joint.getName()).join('|');
      for (const prim of mesh.listPrimitives()) byMaterial.set(prim.getMaterial()?.getName(), names);
    }
    return byMaterial;
  };
  const light = joints(await io.read(path.join(src, `${avatar}.low.glb`)));
  const sharpJoints = joints(sharpDoc);
  const same = light.size === sharpJoints.size && [...light].every(([material, names]) => sharpJoints.get(material) === names);
  if (!same) throw new Error(`${avatar}: the ${SHARP.level} level doesn't skin like the low one`);
}

/**
 * The everyday clips (see EXTRA_CLIPS): a bare rig, one node per bone the
 * clips move, named as on the bodies (both skeletons name them alike), and
 * one set per skeleton, `<skeleton>/<name>`.
 */
async function writeClips(file) {
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene('clips-rig');
  const nodes = new Map();
  const reference = await io.read(path.join(src, 'Female_Adult_01.low.glb'));
  for (const node of reference.getRoot().listNodes()) {
    if (node.getMesh() || node.getSkin() || heldStill(node)) continue;
    const bone = doc.createNode(node.getName());
    scene.addChild(bone);
    nodes.set(node.getName(), bone);
  }
  for (const skeleton of ['female', 'male']) {
    const anims = await io.read(path.join(src, 'animations', `rocketbox-anims-${skeleton}.glb`));
    addClips(doc, nodes, anims, skeleton, EXTRA_CLIPS, skeleton, 'skeleton');
  }
  // Bones no clip moves (the fingers have no node here already).
  for (const [name, node] of nodes) {
    if (node.listParents().filter((p) => p.propertyType === 'AnimationChannel').length === 0) {
      nodes.delete(name);
      node.dispose();
    }
  }
  await doc.transform(prune(), dedup(), unpartition());
  await io.write(file, doc);
  console.log(`wrote ${file}: ${doc.getRoot().listAnimations().length} clips`);
}

/** The build, in temporary folders removed however it ends (see the header). */
async function main(folder) {
  const source = release ? await releaseFolder(release, folder) : null;
  if (source) src = source.dir;
  const checkDir = check ? await folder('people-check-') : null;
  const outputs = checkDir ? COMMITTED.map((file) => path.join(checkDir, path.basename(file))) : COMMITTED.map((file, i) => positional[i] ?? file);
  const [output, outputMore, outputClips, outputWork, outputChildren, ...outputSharp] = outputs;
  await writeFile(output, BODIES.filter((spec) => spec.file === 0));
  await writeFile(outputMore, BODIES.filter((spec) => spec.file === 1));
  await writeClips(outputClips);
  await writeFile(outputWork, BODIES.filter((spec) => spec.file === 3));
  await writeFile(outputChildren, BODIES.filter((spec) => spec.file === 4));
  for (const [i, spec] of SHARP_BODIES.entries()) await writeFile(outputSharp[i], [spec], SHARP.level);
  if (checkDir) {
    // --check: the rebuild against the committed files and the recorded hashes.
    const record = JSON.parse(await readFile(SOURCE_RECORD, 'utf8'));
    let same = record.release === release;
    if (!same) console.log(`${SOURCE_RECORD} records ${record.release}, not ${release}`);
    for (const [i, file] of outputs.entries()) {
      const built = await readFile(file);
      const committed = await readFile(COMMITTED[i]);
      const name = path.basename(COMMITTED[i]);
      const match = Buffer.compare(built, committed) === 0 && record.files?.[name] === sha256(built);
      same &&= match;
      console.log(`${name}: ${match ? 'the same' : `DIFFERS (rebuilt ${built.length} bytes, ${sha256(built)}; committed ${committed.length} bytes, ${sha256(committed)})`}`);
    }
    if (!same) return 1;
    console.log(`The committed people files are a rebuild of rocketbox-threejs ${release}.`);
  } else if (source && outputs.every((file, i) => path.resolve(file) === path.resolve(COMMITTED[i]))) {
    // A release build of the committed files records where they came from.
    const files = {};
    for (const file of outputs) files[path.basename(file)] = sha256(await readFile(file));
    const upstream = source.index.upstream ?? {};
    const record = {
      release,
      url: `https://github.com/${REPOSITORY}/releases/tag/${release}`,
      index: source.indexHash,
      upstream: { repository: upstream.repository, commit: upstream.commit },
      archives: Object.fromEntries(releaseFiles(source.index, BODIES.map(({ avatar }) => avatar), ['low', SHARP.level]).map(({ archive }) => [archive.file, archive.sha256])),
      files,
    };
    await writeBytes(SOURCE_RECORD, `${JSON.stringify(record, null, 2)}\n`);
    console.log(`wrote ${SOURCE_RECORD}`);
  }
  return 0;
}

try {
  process.exitCode = await withTemporaryFolders(main);
} catch (error) {
  // A refused or unreachable release: one line, not a stack trace.
  if (!(error instanceof ReleaseError)) throw error;
  console.error(error.message);
  process.exitCode = 1;
}
