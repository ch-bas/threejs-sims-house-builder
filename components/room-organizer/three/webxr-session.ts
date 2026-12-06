import { t, type MessageId } from '../lib/i18n';
import { AR_TURN_STEP, arSessionInit, isUpwardSurface, placeAt, type ArItemPick, type ArMode, type ArPoint } from '../lib/webxr-ar';
import { disposeObject } from './builder-utils';
import { pauseDecorativeSteps } from './frame-budget';
import type { RoomLayout } from '../lib/types';
import type * as ThreeNS from 'three';

type ThreeModule = typeof import('./three-runtime');

/** What the hint line says. */
export type ArHint = 'preparing' | 'searching' | 'tapToPlace' | 'placed';

export interface ArSessionOptions {
  layout: RoomLayout;
  mode: ArMode;
  /** The item of a 1:1 session (`arItemFor`); ignored for the house. */
  pick: ArItemPick | null;
  /** The model couldn't be built: the session has ended. */
  onModelFailed(error: unknown): void;
  /** The session ended, however it ended (Close, back, an error). */
  onEnded(): void;
}

/** A running session: `end()` closes it from outside (the editor unmounting). */
export interface ArSessionHandle {
  end(): void;
}

const HINT_KEYS: Record<ArHint, MessageId> = {
  preparing: 'aTools.preparing',
  searching: 'webxr.searching',
  tapToPlace: 'webxr.tapToPlace',
  placed: 'webxr.placed',
};

/**
 * The DOM overlay: a hint at the bottom, Turn and Close at the top. Taps on
 * its buttons don't also place the model (`beforexrselect`). Inline styles:
 * it exists only while a session runs, and the CSS budget is tight.
 */
function buildOverlay(doc: Document, mode: ArMode): { root: HTMLElement; hint: HTMLElement; turn: HTMLButtonElement; close: HTMLButtonElement } {
  const root = doc.createElement('div');
  root.dataset.arOverlay = mode;
  root.style.cssText = 'display:none;position:fixed;inset:0;pointer-events:none;font:500 15px/1.35 system-ui,sans-serif;color:#fff';
  const bar = doc.createElement('div');
  bar.style.cssText = 'position:absolute;top:max(12px,env(safe-area-inset-top));left:12px;right:12px;display:flex;justify-content:space-between;gap:8px';
  const button = (label: string): HTMLButtonElement => {
    const element = doc.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.style.cssText = 'pointer-events:auto;min-height:44px;padding:0 16px;border-radius:22px;border:0;background:rgba(15,23,42,.82);color:#fff;font:inherit';
    // A tap on a button is the button's, not a placement.
    element.addEventListener('beforexrselect', (event) => event.preventDefault());
    return element;
  };
  const turn = button(t('aItem.rotate'));
  turn.disabled = true;
  const close = button(t('common.close'));
  bar.append(turn, close);
  const hint = doc.createElement('p');
  hint.setAttribute('role', 'status');
  hint.style.cssText =
    'position:absolute;left:16px;right:16px;bottom:max(20px,env(safe-area-inset-bottom));margin:0 auto;max-width:28em;padding:10px 14px;border-radius:12px;background:rgba(15,23,42,.82);text-align:center';
  root.append(bar, hint);
  return { root, hint, turn, close };
}

/**
 * Start an `immersive-ar` session (#1119) and run it until it ends. Call it
 * from the button's press, before anything slow: Chrome lets a page start a
 * session only shortly after the player's tap, so the session is asked for
 * first and the model is built while it runs ("Getting the model ready…").
 *
 * The session draws with its own renderer (alpha, no shadows, a sky light
 * and a sun) into the XR framebuffer; the editor's renderer and its
 * render-on-demand loop are left alone. A hit test from the viewer's ray
 * moves a reticle over upward surfaces; a tap places the model there, turned
 * to face the player; another tap moves it; Turn turns it by an eighth.
 * Everything built is disposed when the session ends.
 *
 * The model's code (the building and furniture builders) loads only once
 * the session is granted: nothing slow stands between the tap and
 * `requestSession`. The editor's decorative steps (walkers, weather) pause
 * while the session runs: nobody sees them.
 *
 * Rejects when the session doesn't start (no activation, refused, no hit
 * test): nothing is left behind. A player who leaves while it starts (the
 * system back) gets no error: the session simply ends.
 */
export async function startArSession(THREE: ThreeModule, xr: XRSystem, options: ArSessionOptions): Promise<ArSessionHandle> {
  const doc = document;
  const overlay = buildOverlay(doc, options.mode);
  doc.body.append(overlay.root);
  let session: XRSession;
  try {
    session = await xr.requestSession('immersive-ar', arSessionInit(overlay.root));
  } catch (error) {
    overlay.root.remove();
    throw error;
  }
  // The tap's activation was spent on the request above; the rest may take its time.
  const models = import('./webxr-model');
  // Awaited below; a failure before that point must not be an unhandled rejection.
  models.catch(() => {});

  let ended = false;
  // The session is over; the clean-up follows.
  let over = false;
  // The session was given to three, whose own 'end' handler then runs before the clean-up.
  let handed = false;
  let renderer: ThreeNS.WebGLRenderer | null = null;
  let hitSource: XRHitTestSource | undefined;
  let model: ThreeNS.Group | null = null;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.01, 40);
  let hint: ArHint | null = null;
  let turns = 0;
  let lastHit: Float32Array | null = null;
  let viewer: ArPoint = { x: 0, y: 0, z: 0 };
  const resumeDecoration = pauseDecorativeSteps();

  const setHint = (next: ArHint) => {
    if (next === hint) return;
    hint = next;
    overlay.hint.textContent = t(HINT_KEYS[next]);
  };

  const cleanUp = () => {
    if (ended) return;
    ended = true;
    hitSource?.cancel();
    hitSource = undefined;
    if (renderer) {
      renderer.setAnimationLoop(null);
    }
    disposeObject(scene);
    scene.clear();
    model = null;
    if (renderer) {
      renderer.dispose();
      // The GL context goes with the session: a second one on a phone is memory it needs back.
      renderer.forceContextLoss();
      renderer = null;
    }
    overlay.root.remove();
    resumeDecoration();
    options.onEnded();
  };
  const end = () => {
    if (ended || over) return;
    // `end` fires and cleans up; a session that already ended rejects.
    session.end().catch(() => cleanUp());
  };
  // After three's own `end` handler, which still talks to the renderer.
  session.addEventListener('end', () => {
    over = true;
    setTimeout(cleanUp, 0);
  });
  overlay.close.addEventListener('click', end);
  overlay.turn.addEventListener('click', () => {
    if (!model?.visible) return;
    turns += 1;
    model.rotation.y += AR_TURN_STEP;
  });

  let reticle: ThreeNS.Mesh;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local');
    handed = true;
    await renderer.xr.setSession(session);
    const { buildArLights, buildReticle } = await models;
    reticle = buildReticle(THREE);
    scene.add(reticle, ...buildArLights(THREE));
    const viewerSpace = await session.requestReferenceSpace('viewer');
    if (!session.requestHitTestSource) throw new Error('No hit test');
    hitSource = await session.requestHitTestSource({ space: viewerSpace });
  } catch (error) {
    // The player left while it started (the system back): nothing went wrong.
    if (over || ended) return { end };
    end();
    // Before three has the session, nothing else will clean up; after, its
    // 'end' handler runs first and the deferred clean-up follows.
    if (!handed) cleanUp();
    throw error;
  }
  if (ended || over) return { end };

  overlay.root.style.display = 'block';
  setHint('preparing');

  session.addEventListener('select', () => {
    if (!model) return;
    const placement = placeAt(lastHit, viewer, options.mode, turns);
    if (!placement) return;
    model.position.set(placement.x, placement.y, placement.z);
    model.rotation.y = placement.yaw;
    model.visible = true;
    overlay.turn.disabled = false;
    setHint('placed');
  });

  const activeRenderer = renderer;
  activeRenderer.setAnimationLoop((_time: number, frame?: XRFrame) => {
    if (ended || over) return;
    const space = activeRenderer.xr.getReferenceSpace();
    if (frame && space && hitSource) {
      const pose = frame.getViewerPose(space);
      if (pose) {
        const { x, y, z } = pose.transform.position;
        viewer = { x, y, z };
      }
      const hit = frame.getHitTestResults(hitSource)[0]?.getPose(space);
      const matrix = hit?.transform.matrix ?? null;
      lastHit = matrix && isUpwardSurface(matrix) ? matrix : null;
      if (lastHit) reticle.matrix.fromArray(lastHit);
      reticle.visible = lastHit !== null;
      if (model && !model.visible) setHint(lastHit ? 'tapToPlace' : 'searching');
    }
    activeRenderer.render(scene, camera);
  });

  models
    .then((module) => module.buildArModel(THREE, options.layout, options.mode, options.pick))
    .then(
      (built) => {
        if (ended || over) {
          disposeObject(built);
          return;
        }
        model = built;
        scene.add(built);
        setHint(lastHit ? 'tapToPlace' : 'searching');
      },
      (error: unknown) => {
        if (ended || over) return;
        end();
        options.onModelFailed(error);
      }
    );

  return { end };
}
