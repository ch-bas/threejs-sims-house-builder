/**
 * The settled frame (#760): once the camera, the scene and every drag have
 * rested, the high tier draws the same frame once more with ambient
 * occlusion, so corners darken and furniture sits on the floor. Ambient
 * occlusion costs tens of milliseconds a frame, far too slow for an orbit,
 * but an editor rests most of the time and render-on-demand draws nothing
 * then, so one such frame is affordable.
 *
 * The frame is the normal frame, drawn exactly as the loop draws it, with the
 * occlusion multiplied over it (GTAOPass's own blend). No composer, no
 * offscreen colour target and no second tone-mapping path: with the
 * occlusion at zero the settled frame is the normal frame byte for byte, so
 * nothing shifts when it settles, and MSAA stays the canvas's own.
 *
 * Two parts: a pure schedule (when to draw, how strong) and the GPU pipeline,
 * loaded lazily (`loadSettledFrame`) so only a device that rests on the high
 * tier pays for the addon code. The loop owns neither timer nor rAF: it asks
 * the schedule on frames it would otherwise skip, so an idle editor still
 * draws nothing once the blend is done.
 */

import type * as ThreeNS from 'three';
import type { GTAOPass as GTAOPassType } from 'three/examples/jsm/postprocessing/GTAOPass.js';

type ThreeModule = typeof import('./three-runtime');

/** Quiet time after the last frame before the settled frame draws. */
export const SETTLE_QUIET_MS = 150;
/** Frames the occlusion fades in over (one under reduced motion). */
export const SETTLE_BLEND_FRAMES = 6;
/** A settled frame broken this soon by a frame no one asked for doubles the quiet time. */
export const SETTLE_BACKOFF_WINDOW_MS = 1000;
/** Longest quiet time the backoff reaches. */
export const SETTLE_MAX_QUIET_MS = 4000;

/** One settled frame to draw: the occlusion's strength (0–1), and whether it must be computed first. */
export interface SettleStep {
  computeAo: boolean;
  strength: number;
}

export interface SettleSchedule {
  /** A normal frame drew (camera, scene or drag moved): back to the normal path. */
  noteFrame(now: number): void;
  /**
   * The camera still drifts without a frame drawn (an orbit's damping tail
   * below the controls' redraw threshold): not at rest yet.
   */
  noteMotion(now: number): void;
  /** The person pressed, scrolled or typed: the backoff starts over. */
  noteInput(): void;
  /** True when a settled frame is owed now (no state change). */
  isDue(now: number): boolean;
  /** The step to draw now, or null; advances the blend. */
  next(now: number, reducedMotion: boolean): SettleStep | null;
  /** Current quiet time, for tests and the report. */
  readonly quietMs: number;
}

/**
 * When to draw the settled frame. A scene that redraws on its own a little
 * slower than the quiet time (a lamp-pool check, an auto-cycling sun, a
 * walker that pauses) would otherwise pay for a settled frame every time it
 * stops; each one broken within a second doubles the wait, and the next
 * press, wheel or key brings it back to 150 ms.
 */
export function createSettleSchedule(): SettleSchedule {
  let phase: 'moving' | 'blending' | 'settled' = 'moving';
  let lastFrame = Number.NEGATIVE_INFINITY;
  let settledAt = 0;
  let step = 0;
  let quiet = SETTLE_QUIET_MS;
  // Input since this settle started: the frames it causes don't back off.
  let excused = false;
  return {
    get quietMs() {
      return quiet;
    },
    noteFrame(now) {
      if (phase !== 'moving' && !excused && now - settledAt < SETTLE_BACKOFF_WINDOW_MS) quiet = Math.min(quiet * 2, SETTLE_MAX_QUIET_MS);
      phase = 'moving';
      lastFrame = now;
    },
    noteMotion(now) {
      if (phase === 'moving') lastFrame = now;
    },
    noteInput() {
      quiet = SETTLE_QUIET_MS;
      excused = true;
    },
    isDue(now) {
      return phase === 'blending' || (phase === 'moving' && now - lastFrame >= quiet);
    },
    next(now, reducedMotion) {
      if (!this.isDue(now)) return null;
      if (phase === 'moving') {
        phase = 'blending';
        settledAt = now;
        step = 0;
        excused = false;
      }
      step += 1;
      const frames = reducedMotion ? 1 : SETTLE_BLEND_FRAMES;
      const strength = Math.min(1, step / frames);
      if (strength >= 1) phase = 'settled';
      return { computeAo: step === 1, strength };
    },
  };
}

/** Longest edge of the occlusion buffers, which a photo's raised pixel ratio would otherwise grow. */
const AO_MAX_EDGE = 2048;

/**
 * The occlusion buffers' size: CSS pixels, not device pixels (a quarter of
 * the work and memory on a 2× display; the denoised occlusion is soft
 * anyway), and at most AO_MAX_EDGE on the long side.
 */
export function aoTargetSize(bufferWidth: number, bufferHeight: number, pixelRatio: number): { width: number; height: number } {
  const ratio = pixelRatio > 1 ? pixelRatio : 1;
  let width = bufferWidth / ratio;
  let height = bufferHeight / ratio;
  const long = Math.max(width, height);
  if (long > AO_MAX_EDGE) {
    width *= AO_MAX_EDGE / long;
    height *= AO_MAX_EDGE / long;
  }
  return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
}

/** Lit, opaque, depth-writing surface materials are the only ones that cast or take occlusion. */
const OCCLUDING_TYPES = new Set(['MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial', 'MeshToonMaterial']);

interface MaterialLike {
  type: string;
  visible: boolean;
  transparent: boolean;
  depthWrite: boolean;
  colorWrite: boolean;
  alphaTest: number;
  side: number;
  alphaMap?: unknown;
  clippingPlanes?: readonly unknown[] | null;
}

/**
 * Whether a material goes into the occlusion's depth and normal pass. Left
 * out: anything unlit (the sky dome, glows, overlays), transparent (glass,
 * ghosts, selection), cut out (alpha test, alpha map: foliage would occlude as
 * solid quads), clipped (the party-wall neighbours' roofs, which the normal
 * material would draw whole) or not drawn at all. What is left out lets the
 * surface behind it decide.
 */
export function occludes(material: MaterialLike): boolean {
  return (
    OCCLUDING_TYPES.has(material.type) &&
    material.visible &&
    !material.transparent &&
    material.depthWrite &&
    material.colorWrite &&
    !(material.alphaTest > 0) &&
    !material.alphaMap &&
    !(material.clippingPlanes && material.clippingPlanes.length > 0)
  );
}

/**
 * GTAO tuning: a 0.3 m reach and 12 samples, tried against 16 samples, a
 * thinner thickness and full-resolution buffers: the grain, not the reach,
 * made the halos round frames and stairs, and the extra denoise rounds
 * removed it.
 */
const GTAO_PARAMETERS = { radius: 0.3, distanceExponent: 1, thickness: 1, distanceFallOff: 1, scale: 1, samples: 12 };
/** Denoise rounds after the pass's own (each is two cheap full-screen passes). */
const EXTRA_DENOISE_PASSES = 2;
/** Full strength of the multiply: it darkens the display-space frame, so less than 1. */
const AO_STRENGTH = 0.75;

export interface SettledPipeline {
  /**
   * Draw the normal frame and, over it, the occlusion at `strength` (0–1),
   * computing it first when `computeAo` (or when the canvas changed size).
   */
  render(scene: ThreeNS.Scene, camera: ThreeNS.PerspectiveCamera, strength: number, computeAo: boolean): void;
  /** Frees every GPU resource. The pipeline is unusable after. */
  dispose(): void;
}

export type SettledPipelineFactory = (THREE: ThreeModule, renderer: ThreeNS.WebGLRenderer) => SettledPipeline;

/**
 * The GPU part, loaded on first rest. Not in `prefetchEngine`: the low and
 * medium tiers never fetch it.
 */
export async function loadSettledFrame(): Promise<SettledPipelineFactory> {
  const [{ GTAOPass }, { FullScreenQuad }] = await Promise.all([
    import('three/examples/jsm/postprocessing/GTAOPass.js'),
    import('three/examples/jsm/postprocessing/Pass.js'),
  ]);
  return (THREE, renderer) => createPipeline(THREE, renderer, GTAOPass, FullScreenQuad);
}

type GTAOPassCtor = typeof GTAOPassType;
type FullScreenQuadCtor = typeof import('three/examples/jsm/postprocessing/Pass.js').FullScreenQuad;

interface Swapped {
  object: { material: ThreeNS.Material | ThreeNS.Material[] };
  material: ThreeNS.Material | ThreeNS.Material[];
}

function createPipeline(
  THREE: ThreeModule,
  renderer: ThreeNS.WebGLRenderer,
  GTAOPass: GTAOPassCtor,
  FullScreenQuad: FullScreenQuadCtor
): SettledPipeline {
  // The camera and scene are set per render: the pass reads them as fields.
  let pass: GTAOPassType | null = null;
  let quad: InstanceType<FullScreenQuadCtor> | null = null;
  // One normal material per side, and one that draws nothing.
  let bySide: ThreeNS.Material[] = [];
  let skip: ThreeNS.Material | null = null;
  const size = new THREE.Vector2();
  const clearColor = new THREE.Color();
  let width = 0;
  let height = 0;
  let aoValid = false;

  const ensure = (scene: ThreeNS.Scene, camera: ThreeNS.PerspectiveCamera): GTAOPassType => {
    renderer.getDrawingBufferSize(size);
    const target = aoTargetSize(size.x, size.y, renderer.getPixelRatio());
    if (!pass) {
      pass = new GTAOPass(scene, camera, target.width, target.height);
      pass.output = GTAOPass.OUTPUT.Off;
      pass.updateGtaoMaterial(GTAO_PARAMETERS);
      // Our own depth and normal pass fills the pass's own target, which
      // its setSize and dispose keep looking after.
      pass.setGBuffer(pass.depthTexture, pass.normalTexture);
      quad = new FullScreenQuad(pass.blendMaterial);
      bySide = [0, 1, 2].map((side) => {
        const material = pass!.normalMaterial.clone();
        material.side = side as ThreeNS.Side;
        return material;
      });
      skip = pass.normalMaterial.clone();
      skip.visible = false;
      width = target.width;
      height = target.height;
      aoValid = false;
    }
    pass.scene = scene;
    pass.camera = camera;
    if (target.width !== width || target.height !== height) {
      width = target.width;
      height = target.height;
      pass.setSize(width, height);
      aoValid = false;
    }
    return pass;
  };

  // Depth and normals of the occluding surfaces only (`occludes`), into the
  // pass's target, with every material put back before returning.
  const renderGBuffer = (gtao: GTAOPassType, scene: ThreeNS.Scene, camera: ThreeNS.PerspectiveCamera) => {
    const target = (gtao as unknown as { normalRenderTarget?: ThreeNS.WebGLRenderTarget }).normalRenderTarget;
    if (!target || !skip) return;
    const swapped: Swapped[] = [];
    const pick = (material: ThreeNS.Material): ThreeNS.Material =>
      occludes(material as unknown as MaterialLike) ? (bySide[material.side] ?? bySide[0]!) : skip!;
    scene.traverseVisible((object) => {
      const holder = object as unknown as Partial<Swapped['object']>;
      const material = holder.material;
      if (!material) return;
      swapped.push({ object: holder as Swapped['object'], material });
      holder.material = Array.isArray(material) ? material.map(pick) : pick(material);
    });
    const background = scene.background;
    scene.background = null;
    renderer.getClearColor(clearColor);
    const clearAlpha = renderer.getClearAlpha();
    try {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x7777ff, 1);
      renderer.clear();
      renderer.render(scene, camera);
    } finally {
      for (let i = swapped.length - 1; i >= 0; i--) swapped[i]!.object.material = swapped[i]!.material;
      scene.background = background;
      renderer.setClearColor(clearColor, clearAlpha);
      renderer.setRenderTarget(null);
    }
  };

  // The pass denoises once; the occlusion's grain still shows through a
  // single pass, so run the same denoise again, ping-ponging between the
  // pass's two occlusion targets and ending in the one it reads (gtaoMap).
  const denoiseAgain = (gtao: GTAOPassType, passes: number) => {
    if (!quad || passes <= 0) return;
    const pd = gtao.pdMaterial;
    const raw = gtao.gtaoRenderTarget;
    const out = gtao.pdRenderTarget;
    for (let i = 0; i < passes; i++) {
      // pd → raw, then raw → pd: each round ends in gtaoMap.
      for (const [from, to] of [[out, raw], [raw, out]] as const) {
        pd.uniforms.tDiffuse!.value = from.texture;
        if (pd.uniforms.index) pd.uniforms.index.value = (i * 2 + (to === out ? 1 : 0) + 1) % 4;
        quad.material = pd;
        renderer.setRenderTarget(to);
        quad.render(renderer);
      }
    }
    pd.uniforms.tDiffuse!.value = raw.texture;
    if (pd.uniforms.index) pd.uniforms.index.value = 0;
    quad.material = gtao.blendMaterial;
  };

  return {
    render(scene, camera, strength, computeAo) {
      // The normal frame first, exactly as the loop draws it.
      renderer.render(scene, camera);
      const gtao = ensure(scene, camera);
      if (computeAo || !aoValid) {
        renderGBuffer(gtao, scene, camera);
        // Output Off: the occlusion and its denoise land in gtaoMap only.
        gtao.render(renderer, gtao.pdRenderTarget, gtao.pdRenderTarget, 0, false);
        denoiseAgain(gtao, EXTRA_DENOISE_PASSES);
        renderer.setRenderTarget(null);
        aoValid = true;
      }
      const blend = gtao.blendMaterial;
      blend.uniforms.tDiffuse!.value = gtao.gtaoMap;
      blend.uniforms.intensity!.value = Math.max(0, Math.min(1, strength)) * AO_STRENGTH;
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      try {
        renderer.setRenderTarget(null);
        quad?.render(renderer);
      } finally {
        renderer.autoClear = autoClear;
      }
    },
    dispose() {
      pass?.dispose();
      quad?.dispose();
      for (const material of bySide) material.dispose();
      skip?.dispose();
      // The pass doesn't free its blend material.
      pass?.blendMaterial.dispose();
      pass?.gtaoMaterial.dispose();
      pass = null;
      quad = null;
      bySide = [];
      skip = null;
      aoValid = false;
    },
  };
}

// ── Stills ──────────────────────────────────────────────────────────────────
// PNG capture and photo mode render a fresh frame right before reading the
// canvas. On a renderer whose settled frame is live they take it too, with
// the occlusion at full strength; anywhere else, the normal frame.

const stills = new WeakMap<ThreeNS.WebGLRenderer, SettledPipeline>();

export function registerStill(renderer: ThreeNS.WebGLRenderer, pipeline: SettledPipeline | null): void {
  if (pipeline) stills.set(renderer, pipeline);
  else stills.delete(renderer);
}

/** Render one still frame: the settled one when this renderer has it. */
export function renderStill(renderer: ThreeNS.WebGLRenderer, scene: ThreeNS.Scene, camera: ThreeNS.Camera): void {
  const pipeline = stills.get(renderer);
  if (pipeline && (camera as ThreeNS.PerspectiveCamera).isPerspectiveCamera) {
    pipeline.render(scene, camera as ThreeNS.PerspectiveCamera, 1, true);
    return;
  }
  renderer.render(scene, camera);
}
