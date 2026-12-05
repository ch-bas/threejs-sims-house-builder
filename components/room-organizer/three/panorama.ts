/**
 * 360° panorama (#1120): the scene seen all round from one eye point, as an
 * equirectangular JPEG with its Photo Sphere metadata. Six cube faces
 * (a CubeCamera's own cameras), drawn one per task so the progress shows
 * and a phone stays responsive, into a half-float cube target; then one
 * shader pass maps the cube onto the 2:1 picture, drawn on the canvas
 * itself, so tone mapping and the sRGB output are a normal frame's, and
 * read back as a JPEG in the same task (no preserveDrawingBuffer).
 *
 * Loaded on demand, with the shutter's button. No React.
 */

import { PANORAMA_QUALITY, panoramaSize, panoramaXmp, withXmp } from '../lib/panorama-xmp';
import { disposeObject } from './builder-utils';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

export interface PanoramaInput {
  THREE: ThreeModule;
  renderer: ThreeNS.WebGLRenderer;
  scene: ThreeNS.Scene;
  /** The eye point (world). */
  eye: { x: number; y: number; z: number };
  /** Where the picture's centre looks, on the ground plane (need not be unit length). */
  heading: { x: number; z: number };
  near: number;
  far: number;
  /** A phone draws the Low size. */
  phone: boolean;
  /**
   * Owe the editor a frame: a face drawn off screen still leaves the canvas
   * with nothing to show, so the scene blanks until the loop draws again.
   */
  repaint(): void;
  /** 0..1 as the faces and the pass are drawn. */
  onProgress(fraction: number): void;
  /** True once the panorama should stop (photo mode ended). */
  stopped(): boolean;
}

export interface Panorama {
  blob: Blob;
  width: number;
  height: number;
}

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Longitude runs left to right round the eye, the heading in the middle;
// latitude from the nadir at the bottom to the zenith at the top. A cube
// a CubeCamera drew is looked up with the world direction itself.
const FRAGMENT = /* glsl */ `
uniform samplerCube cube;
uniform vec3 forward;
uniform vec3 right;
varying vec2 vUv;
void main() {
  float lon = (vUv.x - 0.5) * 6.283185307179586;
  float lat = (vUv.y - 0.5) * 3.141592653589793;
  vec3 dir = cos(lat) * (cos(lon) * forward + sin(lon) * right) + vec3(0.0, sin(lat), 0.0);
  gl_FragColor = vec4(textureCube(cube, dir).rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** A macrotask: the page paints the progress and the frame loop runs in between. */
function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** The panorama, or null when it was stopped or the browser couldn't encode it. */
export async function renderPanorama(input: PanoramaInput): Promise<Panorama | null> {
  const { THREE, renderer, scene, eye, phone, onProgress, stopped } = input;
  const size = panoramaSize(phone, renderer.capabilities.maxTextureSize);
  const target = new THREE.WebGLCubeRenderTarget(size.face, { type: THREE.HalfFloatType, generateMipmaps: false });
  const cube = new THREE.CubeCamera(input.near, input.far, target);
  cube.position.set(eye.x, eye.y, eye.z);
  // Its cameras' orientation follows the renderer's clip space.
  cube.coordinateSystem = renderer.coordinateSystem;
  cube.updateCoordinateSystem();
  cube.updateMatrixWorld(true);
  const pass = new THREE.Scene();
  const forward = new THREE.Vector3(input.heading.x, 0, input.heading.z);
  if (forward.lengthSq() < 1e-8) forward.set(0, 0, -1);
  forward.normalize();
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
  const material = new THREE.ShaderMaterial({
    uniforms: { cube: { value: target.texture }, forward: { value: forward }, right: { value: right } },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  pass.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
  const passCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const previous = renderer.getRenderTarget();
  try {
    const faces = cube.children as ThreeNS.PerspectiveCamera[];
    for (let face = 0; face < faces.length; face++) {
      renderer.setRenderTarget(target, face);
      try {
        renderer.render(scene, faces[face]!);
      } finally {
        // The frame loop may draw before the next face: never into the cube.
        renderer.setRenderTarget(previous);
      }
      input.repaint();
      onProgress((face + 1) / (faces.length + 1));
      await nextTask();
      if (stopped()) return null;
    }
    const encoded = drawPass(renderer, pass, passCamera, size.width, size.height);
    const jpeg = await encoded;
    if (!jpeg || stopped()) return null;
    onProgress(1);
    const tagged = withXmp(new Uint8Array(await jpeg.arrayBuffer()), panoramaXmp(size.width, size.height));
    return { blob: tagged ? new Blob([tagged], { type: 'image/jpeg' }) : jpeg, width: size.width, height: size.height };
  } finally {
    renderer.setRenderTarget(previous);
    target.dispose();
    disposeObject(pass);
  }
}

/**
 * The shader pass at `width` × `height` on the canvas, read back as a JPEG
 * now, then the canvas back at its own size (its next frame is owed).
 */
function drawPass(
  renderer: ThreeNS.WebGLRenderer,
  pass: ThreeNS.Scene,
  camera: ThreeNS.OrthographicCamera,
  width: number,
  height: number,
): Promise<Blob | null> {
  const canvas = renderer.domElement;
  const cssWidth = canvas.clientWidth;
  const cssHeight = canvas.clientHeight;
  const ratio = renderer.getPixelRatio();
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.render(pass, camera);
    // toBlob copies the canvas now; the drawing buffer is still this frame.
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', PANORAMA_QUALITY));
  } finally {
    renderer.setPixelRatio(ratio);
    renderer.setSize(cssWidth, cssHeight, false);
  }
}
