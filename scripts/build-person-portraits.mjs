// Renders the eight people's portraits (#1201) from the committed people
// files into one WebP strip, components/room-organizer/assets/person-portraits.webp:
// a square cell per body, in PERSON_BODIES order (lib/person-measures.ts),
// head and shoulders in the idle pose on a transparent ground. The picker
// (panels/person-portrait.tsx) shows one cell at a time. Not part of the app
// build: the output is committed. Rerun it when the people files change.
//
//   npm i --no-save playwright && npx playwright install chromium
//   node scripts/build-person-portraits.mjs
//
// Headless Chromium draws the scene with three from node_modules, served
// with the people files from a local server only this script talks to.
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'components/room-organizer/assets');
const OUT = path.join(ASSETS, 'person-portraits.webp');

/** PERSON_BODIES order: women and men alternating. */
export const BODIES = ['female', 'male', 'female2', 'male2', 'female3', 'male3', 'female4', 'male4'];
/** Pixels per cell: shown at 40 CSS px or less, so sharp up to 2x. */
export const CELL = 96;

const PAGE = `<!doctype html><html><body style="margin:0;background:transparent">
<canvas id="c" width="${CELL * BODIES.length}" height="${CELL}"></canvas>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const BODIES = ${JSON.stringify(BODIES)};
const CELL = ${CELL};
const loader = new GLTFLoader();
const [first, more] = await Promise.all(['people-rb.glb', 'people-rb-more.glb'].map((f) => loader.loadAsync('/assets/' + f)));
const scenes = [...first.scenes, ...more.scenes];
const idle = (skeleton) => first.animations.find((clip) => clip.name === skeleton + '/idle');
const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setScissorTest(true);
renderer.clear();
for (const [index, name] of BODIES.entries()) {
  const body = scenes.find((scene) => scene.name === name);
  if (!body) throw new Error('no body ' + name);
  // GLTFLoader keeps names unique per file with a _<n> suffix: one body's
  // bones and its skeleton's clip get their plain names back.
  const plain = (name) => name.replace(/_[0-9]+$/, '');
  const clip = idle(name.startsWith('female') ? 'female' : 'male').clone();
  for (const track of clip.tracks) {
    const dot = track.name.lastIndexOf('.');
    track.name = plain(track.name.slice(0, dot)) + track.name.slice(dot);
  }
  body.traverse((node) => {
    if (node !== body) node.name = plain(node.name);
  });
  const scene = new THREE.Scene();
  scene.add(body);
  const mixer = new THREE.AnimationMixer(body);
  mixer.clipAction(clip).play();
  mixer.update(0.6);
  body.updateMatrixWorld(true);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(1.2, 2.5, 3);
  scene.add(key);
  const head = new THREE.Vector3();
  let headBone = null;
  body.traverse((node) => {
    if (!headBone && node.name === 'Bip01_Head') headBone = node;
  });
  headBone.getWorldPosition(head);
  const height = new THREE.Box3().setFromObject(body).max.y;
  // Head and shoulders, the face a little above the middle, from just above eye level.
  const unit = height / 1.75;
  const camera = new THREE.PerspectiveCamera(18, 1, 0.1, 100);
  const target = head.clone().add(new THREE.Vector3(0, -0.03 * unit, 0));
  camera.position.copy(target).add(new THREE.Vector3(0.19 * unit, 0.06 * unit, 1.85 * unit));
  camera.lookAt(target);
  renderer.setViewport(index * CELL, 0, CELL, CELL);
  renderer.setScissor(index * CELL, 0, CELL, CELL);
  renderer.render(scene, camera);
}
window.portraits = document.getElementById('c').toDataURL('image/webp', 0.86);
</script></body></html>`;

const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.html': 'text/html' };

async function serve(request, response) {
  const url = new URL(request.url ?? '/', 'http://localhost');
  let file = null;
  if (url.pathname === '/') {
    response.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
    return;
  }
  if (url.pathname.startsWith('/three/')) file = path.join(ROOT, 'node_modules', url.pathname);
  else if (url.pathname.startsWith('/assets/')) file = path.join(ASSETS, url.pathname.slice('/assets/'.length));
  // Only those two folders, nothing above them.
  if (!file || !(file.startsWith(path.join(ROOT, 'node_modules/three/')) || file.startsWith(ASSETS + path.sep))) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(file);
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    response.writeHead(404).end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = createServer((request, response) => void serve(request, response));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
  const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage();
    let failed = null;
    page.on('pageerror', (error) => {
      failed = error;
    });
    await page.goto(`http://127.0.0.1:${port}/`);
    for (let waited = 0; ; waited += 200) {
      if (failed) throw failed;
      if (await page.evaluate(() => typeof window.portraits === 'string')) break;
      if (waited > 60_000) throw new Error('The portraits took too long');
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    const dataUrl = await page.evaluate(() => window.portraits);
    if (!dataUrl.startsWith('data:image/webp')) throw new Error('The browser made no WebP');
    const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
    await writeFile(OUT, bytes);
    console.warn(`${path.relative(ROOT, OUT)}: ${bytes.length} bytes`);
  } finally {
    await browser.close();
    server.close();
  }
}
