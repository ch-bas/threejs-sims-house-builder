// Builds the people of the house builder (three/people-model.ts), eight
// Microsoft Rocketbox avatars (MIT), four women and four men, in two files.
// Not part of the app build.
// - components/room-organizer/assets/people-rb.glb: the first woman and man,
//   with the clips every body plays (one set per skeleton), fetched first;
// - components/room-organizer/assets/people-rb-more.glb: the other six,
//   meshes and rigs only, fetched once the first file is in. Each plays the
//   clips of the first body on its skeleton (the same bone names).
//
// The input is the output of the rocketbox-threejs conversion (its `out/`
// folder: `<Name>.low.glb` and `animations/rocketbox-anims-<skeleton>.glb`).
//
//   npm i --no-save @gltf-transform/core@4 @gltf-transform/functions@4 @gltf-transform/extensions@4 meshoptimizer sharp
//   node scripts/build-people-rocketbox.mjs <rocketbox-threejs>/out [people-rb.glb] [people-rb-more.glb] [people-rb-clips.glb]
//
// What it writes, and why:
// - one scene per body (lib/person-measures PERSON_BODIES: 'female', 'male',
//   'female2' …), each the avatar's own rig and its skinned meshes (body,
//   head, hair/lashes; glasses for Business_Female_02), the `low` mesh;
// - no face shapes (morph targets), no normal or roughness maps: at house
//   scale they don't show, and they are most of the bytes;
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
//   costs no bytes: the face shapes would cost about 100 KB a body;
// - no meshopt compression: decoding it needs WebAssembly, which the app's
//   CSP does not allow. Rotations stay 16-bit (core glTF), mesh attributes
//   stay quantized (KHR_mesh_quantization, decoded natively by GLTFLoader).
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, mergeDocuments, prune, textureCompress, unpartition } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

/** Kept in step with PERSON_BODIES in lib/person-measures.ts. `clips`: the body that carries its skeleton's set. */
const BODIES = [
  { body: 'female', avatar: 'Female_Adult_01', skeleton: 'female', clips: true },
  { body: 'male', avatar: 'Male_Adult_01', skeleton: 'male', clips: true },
  { body: 'female2', avatar: 'Female_Adult_11', skeleton: 'female' },
  { body: 'male2', avatar: 'Male_Adult_04', skeleton: 'male' },
  { body: 'female3', avatar: 'Business_Female_01', skeleton: 'female' },
  { body: 'male3', avatar: 'Male_Adult_03', skeleton: 'male' },
  { body: 'female4', avatar: 'Business_Female_02', skeleton: 'female' },
  { body: 'male4', avatar: 'Male_Adult_09', skeleton: 'male' },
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
];
const FPS = 15;
const PELVIS = 'Bip01 Pelvis';
const HEAD = 'Bip01 Head';

const src = process.argv[2];
const output = process.argv[3] ?? 'components/room-organizer/assets/people-rb.glb';
const outputMore = process.argv[4] ?? 'components/room-organizer/assets/people-rb-more.glb';
const outputClips = process.argv[5] ?? 'components/room-organizer/assets/people-rb-clips.glb';
if (!src) {
  console.error('usage: node scripts/build-people-rocketbox.mjs <rocketbox-threejs>/out [people-rb.glb] [people-rb-more.glb]');
  process.exit(1);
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

async function buildBody({ body, avatar, skeleton, clips }) {
  const doc = await io.read(path.join(src, `${avatar}.low.glb`));
  const root = doc.getRoot();
  root.listScenes()[0].setName(body);
  // No face shapes.
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      for (const target of prim.listTargets()) {
        prim.removeTarget(target);
        target.dispose();
      }
    }
    mesh.setWeights([]);
    mesh.setName(`${body}-${mesh.getName()}`);
  }
  for (const material of root.listMaterials()) {
    material.setNormalTexture(null);
    material.setMetallicRoughnessTexture(null);
    material.setRoughnessFactor(0.75);
    material.setMetallicFactor(0);
  }
  const nodes = new Map(root.listNodes().map((n) => [n.getName(), n]));

  const anims = await io.read(path.join(src, 'animations', `rocketbox-anims-${skeleton}.glb`));
  addClips(doc, nodes, anims, skeleton, CLIPS, clips ? body : null);
  return doc;
}

/** Merges the bodies into one document and writes it (see the header). */
async function writeFile(file, specs) {
  const [doc, ...rest] = await Promise.all(specs.map(buildBody));
  for (const other of rest) mergeDocuments(doc, other);
  const root = doc.getRoot();
  root.setDefaultScene(root.listScenes()[0]);
  // Meshopt is decoded on read; write it out plain (see the header).
  for (const extension of root.listExtensionsUsed()) {
    if (extension.extensionName === 'EXT_meshopt_compression') extension.dispose();
  }
  await doc.transform(
    prune(),
    dedup(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', pattern: /opacity/, resize: [256, 256], quality: 80 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', pattern: /^(?!.*opacity)/, resize: [512, 512], quality: 80 }),
    unpartition()
  );
  await io.write(file, doc);
  const anims = root.listAnimations().map((a) => a.getName());
  console.log(`wrote ${file}: ${root.listScenes().map((s) => s.getName()).join(', ')}; ${anims.length} clips`);
}

await writeFile(output, BODIES.filter((spec) => spec.clips));
await writeFile(outputMore, BODIES.filter((spec) => !spec.clips));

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

await writeClips(outputClips);
