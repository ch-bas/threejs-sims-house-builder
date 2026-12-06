/**
 * 360° panorama (#1120): the scene seen all round from one eye point, as an
 * equirectangular JPEG with its Photo Sphere metadata. Six cube faces
 * (a CubeCamera's own cameras), drawn one per task so the progress shows
 * and a phone stays responsive, into a half-float cube target; then one
 * shader pass maps the cube onto the 2:1 picture in a plain (no MSAA)
 * render target, tone mapped and turned sRGB in the shader as a normal
 * frame is, and read back. The canvas itself is never resized.
 *
 * A lost context reads back black: it is reported, never saved.
 *
 * Loaded on demand, with the shutter's button. No React.
 */

import { PANORAMA_QUALITY, hasPicture, panoramaSize, panoramaXmp, withXmp } from '../lib/panorama-xmp';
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

export type PanoramaResult =
  | { kind: 'done'; blob: Blob; width: number; height: number }
  | { kind: 'stopped' }
  /** The GPU context was lost: nothing to save. */
  | { kind: 'lost' }
  | { kind: 'failed' };

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

// Longitude runs left to right round the eye, the heading in the middle;
// latitude from the nadir at the bottom to the zenith at the top. A cube
// a CubeCamera drew is looked up with the world direction itself. The
// pass draws into a render target, where three applies no tone mapping or
// output transfer: the shader does both, as the canvas's frame gets them.
const FRAGMENT = /* glsl */ `
#include <tonemapping_pars_fragment>
uniform samplerCube cube;
uniform vec3 forward;
uniform vec3 right;
varying vec2 vUv;
void main() {
  float lon = (vUv.x - 0.5) * 6.283185307179586;
  float lat = (vUv.y - 0.5) * 3.141592653589793;
  vec3 dir = cos(lat) * (cos(lon) * forward + sin(lon) * right) + vec3(0.0, sin(lat), 0.0);
  vec3 color = textureCube(cube, dir).rgb;
  #ifdef NEUTRAL_TONE
  color = NeutralToneMapping(color);
  #else
  color = LinearToneMapping(color);
  #endif
  gl_FragColor = sRGBTransferOETF(vec4(color, 1.0));
}
`;

/** A macrotask: the page paints the progress and the frame loop runs in between. */
function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function limitsOf(renderer: ThreeNS.WebGLRenderer) {
  const gl = renderer.getContext();
  const viewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as ArrayLike<number> | null;
  const renderbuffer = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number | null;
  const cubemap = gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE) as number | null;
  return {
    maxTextureSize: renderer.capabilities.maxTextureSize,
    maxRenderbufferSize: renderbuffer ?? 0,
    maxViewport: [viewport?.[0] ?? 0, viewport?.[1] ?? 0] as const,
    maxCubemapSize: cubemap ?? 0,
  };
}

/** Bottom-up RGBA rows into a canvas, encoded as a JPEG. */
function encodeJpeg(pixels: Uint8Array, width: number, height: number): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return Promise.resolve(null);
  const image = context.createImageData(width, height);
  const row = width * 4;
  for (let y = 0; y < height; y++) image.data.set(pixels.subarray((height - 1 - y) * row, (height - y) * row), y * row);
  context.putImageData(image, 0, 0);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', PANORAMA_QUALITY));
}

export async function renderPanorama(input: PanoramaInput): Promise<PanoramaResult> {
  const { THREE, renderer, scene, eye, phone, onProgress, stopped } = input;
  const gl = renderer.getContext();
  const canvas = renderer.domElement;
  let lost = gl.isContextLost();
  const onLost = () => {
    lost = true;
  };
  canvas.addEventListener('webglcontextlost', onLost);
  if (lost) {
    canvas.removeEventListener('webglcontextlost', onLost);
    return { kind: 'lost' };
  }
  const size = panoramaSize(phone, limitsOf(renderer));
  const cubeTarget = new THREE.WebGLCubeRenderTarget(size.face, { type: THREE.HalfFloatType, generateMipmaps: false });
  const flatTarget = new THREE.WebGLRenderTarget(size.width, size.height, { depthBuffer: false, generateMipmaps: false });
  const cube = new THREE.CubeCamera(input.near, input.far, cubeTarget);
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
    uniforms: {
      cube: { value: cubeTarget.texture },
      forward: { value: forward },
      right: { value: right },
      toneMappingExposure: { value: renderer.toneMappingExposure },
    },
    defines: renderer.toneMapping === THREE.NeutralToneMapping ? { NEUTRAL_TONE: '' } : {},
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
      renderer.setRenderTarget(cubeTarget, face);
      try {
        renderer.render(scene, faces[face]!);
      } finally {
        // The frame loop may draw before the next face: never into the cube.
        renderer.setRenderTarget(previous);
      }
      input.repaint();
      onProgress((face + 1) / (faces.length + 1));
      await nextTask();
      if (lost || gl.isContextLost()) return { kind: 'lost' };
      if (stopped()) return { kind: 'stopped' };
    }
    const pixels = new Uint8Array(size.width * size.height * 4);
    renderer.setRenderTarget(flatTarget);
    try {
      renderer.render(pass, passCamera);
      renderer.readRenderTargetPixels(flatTarget, 0, 0, size.width, size.height, pixels);
    } finally {
      renderer.setRenderTarget(previous);
    }
    if (lost || gl.isContextLost()) return { kind: 'lost' };
    // Never a black 360: a context lost between the check and the read reads back zeros.
    if (!hasPicture(pixels)) return { kind: 'failed' };
    const jpeg = await encodeJpeg(pixels, size.width, size.height);
    if (stopped()) return { kind: 'stopped' };
    if (!jpeg) return { kind: 'failed' };
    onProgress(1);
    const tagged = withXmp(new Uint8Array(await jpeg.arrayBuffer()), panoramaXmp(size.width, size.height));
    return { kind: 'done', blob: tagged ? new Blob([tagged], { type: 'image/jpeg' }) : jpeg, width: size.width, height: size.height };
  } finally {
    canvas.removeEventListener('webglcontextlost', onLost);
    renderer.setRenderTarget(previous);
    cubeTarget.dispose();
    flatTarget.dispose();
    disposeObject(pass);
  }
}
