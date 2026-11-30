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

import { isOcclusionOverlay, isOcclusionOverlayMaterial } from './occlusion-overlays';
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
export function occludes(material: MaterialLike | null | undefined): boolean {
  if (!material) return false;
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
  /**
   * Compile every program the settled frame uses (the scene's normal and
   * mask variants, the occlusion, denoise and blend passes) off the main
   * thread, for the first-frame warm-up on the high tier.
   */
  warm(scene: ThreeNS.Scene, camera: ThreeNS.PerspectiveCamera): Promise<void>;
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

interface MaterialHolder<M> {
  material?: M | ReadonlyArray<M | null | undefined> | null;
}

/**
 * Give every visible object `pick(material, object)` in place of its
 * material (each slot of an array) while `draw` runs, and put every one
 * back afterwards, even when a pick or the draw throws: a scene left with
 * the normal materials on would draw blue for good.
 */
export function withSwappedMaterials<M>(
  root: { traverseVisible(callback: (object: unknown) => void): void },
  pick: (material: M | null | undefined, object: unknown) => M,
  draw: () => void
): void {
  const swapped: Array<{ holder: MaterialHolder<M>; material: NonNullable<MaterialHolder<M>['material']> }> = [];
  try {
    root.traverseVisible((object) => {
      const holder = object as MaterialHolder<M>;
      const material = holder.material;
      if (!material) return;
      // Noted before the swap, so a pick that throws still restores this one.
      swapped.push({ holder, material });
      holder.material = Array.isArray(material)
        ? (material as ReadonlyArray<M | null | undefined>).map((slot) => pick(slot, object))
        : pick(material as M, object);
    });
    draw();
  } finally {
    for (let i = swapped.length - 1; i >= 0; i--) swapped[i]!.holder.material = swapped[i]!.material;
  }
}

/**
 * The blend, with a mask: a pixel whose normal is black was drawn by
 * something tagged as an overlay (glass, the ghost, outlines, labels,
 * camera cones), which then keeps its own colour instead of darkening with
 * the surface behind it. A packed unit normal is never black.
 */
const MASKED_BLEND_FRAGMENT = /* glsl */ `
  uniform float intensity;
  uniform sampler2D tDiffuse;
  uniform sampler2D tNormal;
  varying vec2 vUv;

  // The mask is one texel wider all round: the normal target is in CSS
  // pixels, so a one-pixel outline there covers only part of the device
  // pixels the canvas drew it on.
  float occludedAt( vec2 uv ) {
    vec3 normal = texture2D( tNormal, uv ).rgb;
    return step( 0.004, normal.r + normal.g + normal.b );
  }

  void main() {
    vec4 texel = texture2D( tDiffuse, vUv );
    vec2 texelSize = 1.0 / vec2( textureSize( tNormal, 0 ) );
    float occluded = 1.0;
    for ( int y = -1; y <= 1; y++ ) {
      for ( int x = -1; x <= 1; x++ ) {
        occluded = min( occluded, occludedAt( vUv + vec2( float( x ), float( y ) ) * texelSize ) );
      }
    }
    gl_FragColor = vec4( mix( vec3( 1. ), texel.rgb, intensity * occluded ), texel.a );
  }`;

/** `three`'s NoBlending, kept here so the masks need no new runtime symbol. */
const NO_BLENDING = 0;

interface Overlay {
  isMesh?: boolean;
  isLine?: boolean;
  isSprite?: boolean;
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
  let blend: ThreeNS.ShaderMaterial | null = null;
  // One normal material per side, and one that draws nothing.
  let bySide: ThreeNS.Material[] = [];
  let skip: ThreeNS.Material | null = null;
  // Black masks for what the occlusion leaves out: meshes by side and depth
  // test, lines by depth test, sprites by their own material (the label's
  // shape comes from its map).
  const meshMasks = new Map<number, ThreeNS.Material>();
  const lineMasks = new Map<boolean, ThreeNS.Material>();
  let spriteMasks = new WeakMap<ThreeNS.Material, ThreeNS.Material>();
  const spriteMaskList: ThreeNS.Material[] = [];
  const size = new THREE.Vector2();
  const clearColor = new THREE.Color();
  let width = 0;
  let height = 0;
  let aoValid = false;

  const normalTarget = (gtao: GTAOPassType): ThreeNS.WebGLRenderTarget | undefined =>
    (gtao as unknown as { normalRenderTarget?: ThreeNS.WebGLRenderTarget }).normalRenderTarget;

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
      blend = pass.blendMaterial.clone();
      blend.fragmentShader = MASKED_BLEND_FRAGMENT;
      blend.uniforms.tNormal = { value: pass.normalTexture };
      quad = new FullScreenQuad(blend);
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

  const pickOccluder = (material: ThreeNS.Material | null | undefined): ThreeNS.Material =>
    occludes(material as unknown as MaterialLike | null | undefined) ? (bySide[material!.side] ?? bySide[0]!) : skip!;

  // Only what is tagged as drawn over the world (three/occlusion-overlays.ts)
  // masks: outlines, the ghost, cones, labels and glass. The sky dome draws
  // full-screen with no depth test and contact shadows lie over the whole
  // floor, so "every non-occluder" masked the occlusion away entirely.
  const maskFor = (material: ThreeNS.Material | null | undefined, object: unknown): ThreeNS.Material => {
    if (!material || !material.visible || !material.colorWrite || occludes(material as unknown as MaterialLike)) return skip!;
    if (!isOcclusionOverlayMaterial(material) && !isOcclusionOverlay(object as { parent?: unknown })) return skip!;
    const kind = object as Overlay;
    if (kind.isSprite) {
      let mask = spriteMasks.get(material);
      if (!mask) {
        const source = material as ThreeNS.SpriteMaterial;
        const sprite = new THREE.SpriteMaterial({ color: 0x000000, map: source.map, rotation: source.rotation, sizeAttenuation: source.sizeAttenuation, depthTest: source.depthTest, depthWrite: false, transparent: true, alphaTest: 0.5, fog: false, toneMapped: false });
        sprite.blending = NO_BLENDING;
        mask = sprite;
        spriteMasks.set(material, mask);
        spriteMaskList.push(mask);
      }
      return mask;
    }
    if (kind.isLine) {
      let mask = lineMasks.get(material.depthTest);
      if (!mask) {
        mask = new THREE.LineBasicMaterial({ color: 0x000000, depthTest: material.depthTest, depthWrite: false, transparent: true, fog: false, toneMapped: false });
        mask.blending = NO_BLENDING;
        lineMasks.set(material.depthTest, mask);
      }
      return mask;
    }
    if (kind.isMesh) {
      const key = material.side * 2 + (material.depthTest ? 1 : 0);
      let mask = meshMasks.get(key);
      if (!mask) {
        mask = new THREE.MeshBasicMaterial({ color: 0x000000, side: material.side, depthTest: material.depthTest, depthWrite: false, transparent: true, fog: false, toneMapped: false });
        mask.blending = NO_BLENDING;
        meshMasks.set(key, mask);
      }
      return mask;
    }
    // Points (stars, rain) and anything else: left as they are.
    return skip!;
  };

  // Depth and normals of the occluding surfaces only (`occludes`), then the
  // black masks of what is left out (drawn after, as transparent, so they
  // test against the occluders' depth without writing their own), into the
  // pass's target. `run` draws, or compiles for the warm-up.
  const gbufferPasses = (scene: ThreeNS.Scene, target: ThreeNS.WebGLRenderTarget, run: () => void) => {
    const background = scene.background;
    scene.background = null;
    renderer.getClearColor(clearColor);
    const clearAlpha = renderer.getClearAlpha();
    const autoClear = renderer.autoClear;
    try {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x7777ff, 1);
      renderer.clear();
      renderer.autoClear = false;
      withSwappedMaterials<ThreeNS.Material>(scene, pickOccluder, run);
      withSwappedMaterials<ThreeNS.Material>(scene, maskFor, run);
    } finally {
      scene.background = background;
      renderer.autoClear = autoClear;
      renderer.setClearColor(clearColor, clearAlpha);
      renderer.setRenderTarget(null);
    }
  };

  // The pass denoises once; the occlusion's grain still shows through a
  // single pass, so run the same denoise again, ping-ponging between the
  // pass's two occlusion targets and ending in the one it reads (gtaoMap).
  const denoiseAgain = (gtao: GTAOPassType, passes: number) => {
    if (!quad || !blend || passes <= 0) return;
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
    quad.material = blend;
  };

  return {
    render(scene, camera, strength, computeAo) {
      // The normal frame first, exactly as the loop draws it.
      renderer.render(scene, camera);
      const gtao = ensure(scene, camera);
      const target = normalTarget(gtao);
      if (!target || !blend) return;
      if (computeAo || !aoValid) {
        gbufferPasses(scene, target, () => renderer.render(scene, camera));
        // Output Off: the occlusion and its denoise land in gtaoMap only.
        gtao.render(renderer, gtao.pdRenderTarget, gtao.pdRenderTarget, 0, false);
        denoiseAgain(gtao, EXTRA_DENOISE_PASSES);
        renderer.setRenderTarget(null);
        aoValid = true;
      }
      blend.uniforms.tDiffuse!.value = gtao.gtaoMap;
      blend.uniforms.tNormal!.value = gtao.normalTexture;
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
    async warm(scene, camera) {
      const gtao = ensure(scene, camera);
      const target = normalTarget(gtao);
      if (!target || !blend) return;
      const compiling: Array<Promise<unknown>> = [];
      // The scene's normal and mask variants, against the target they draw to.
      gbufferPasses(scene, target, () => compiling.push(renderer.compileAsync(scene, camera)));
      // The full-screen passes, each against its own target, so the program
      // keys (output colour space, tone mapping) match the real draws.
      // Like FullScreenQuad's triangle, position and uv only: a normal
      // attribute is part of the program key, and a plane with one compiled
      // programs the real draws never used.
      const plane = new THREE.PlaneGeometry(2, 2);
      plane.deleteAttribute('normal');
      const compileQuad = (material: ThreeNS.Material, to: ThreeNS.WebGLRenderTarget | null) => {
        const holder = new THREE.Scene();
        holder.add(new THREE.Mesh(plane, material));
        renderer.setRenderTarget(to);
        compiling.push(renderer.compileAsync(holder, camera));
      };
      try {
        compileQuad(gtao.gtaoMaterial, gtao.gtaoRenderTarget);
        compileQuad(gtao.pdMaterial, gtao.pdRenderTarget);
        compileQuad(blend, null);
      } finally {
        renderer.setRenderTarget(null);
      }
      try {
        await Promise.all(compiling);
      } finally {
        plane.dispose();
      }
    },
    dispose() {
      pass?.dispose();
      quad?.dispose();
      for (const material of bySide) material.dispose();
      for (const material of meshMasks.values()) material.dispose();
      for (const material of lineMasks.values()) material.dispose();
      for (const material of spriteMaskList) material.dispose();
      meshMasks.clear();
      lineMasks.clear();
      spriteMasks = new WeakMap();
      spriteMaskList.length = 0;
      skip?.dispose();
      // The pass doesn't free its blend or occlusion material.
      blend?.dispose();
      pass?.blendMaterial.dispose();
      pass?.gtaoMaterial.dispose();
      pass = null;
      quad = null;
      blend = null;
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
