import { useEffect, useRef, useSyncExternalStore, type MutableRefObject } from 'react';
import { CAMERA_TWEEN_MS, type CameraPose } from '../lib/camera-tween';
import { hasFinishedId, loadCareer } from '../lib/career/career-store';
import { householdBodies, householdScales } from '../lib/career/client-bodies';
import { commissionFromRef, commissionTermsBroken } from '../lib/career/commissions';
import { runMoveIn } from '../lib/career/move-in';
import { arrivalSpot, dayPose, frontDoorPose, revealHour, revealKeyAction, revealPhase, revealPlan, landedCount } from '../lib/career/move-in-reveal';
import { wishResults } from '../lib/career/wishes';
import { confirmOpen } from '../lib/confirm-dialog';
import { notify } from '../lib/editor-notices';
import { t } from '../lib/i18n';
import { subscribeHouseReplaced } from '../lib/restore-point';
import { isTourSession } from '../lib/tour-session';
import {
  afterReveal,
  cancelMoveIn,
  playMoveIn,
  readRevealView,
  registerRevealDriver,
  revealDriven,
  setRevealArrival,
  setRevealView,
  skipMoveIn,
  subscribeReveal,
  takeSkipAsked,
  type HandOverOptions,
  type HandOverRefusal,
} from './move-in-reveal-store';
import { glideCameraTo, settleCameraMove } from './use-camera-presets';
import { layoutStore } from './use-layout-store';
import { useReducedMotion } from './use-reduced-motion';
import type { EditorViewStore } from './editor-view-store';
import type { SoundCue } from '../lib/sounds';
import type { GameMode, ViewSettings } from '../lib/types';
import type * as ThreeNS from 'three';

/*
 * The move-in reveal (#1030): handing a house over plays as an event. The
 * camera glides to the front door, the household appears there as walkers
 * and walks in with a chime, the simulated day (07–23) plays accelerated
 * with the scene's clock, then the stars land one by one, each with a cue,
 * and the reasons slide in. A before and after photo goes into the house's
 * album. Reduced motion: no glide, and the stars land at once.
 *
 * Anyone may start one (`playMoveIn`, or `handOverCommission` to run the
 * day first); the editor drives it (`useMoveInReveal`) and the panel shows
 * it (`panels/move-in-reveal.tsx`). While it plays the editor is in EXPLORE,
 * so nothing edits the house; the view it found comes back at the end.
 *
 * This module (the day, the critic, the driver) loads with the career, in
 * game mode only; the reveal's state lives in `move-in-reveal-store.ts`,
 * which the first load carries.
 */

export {
  finishMoveIn,
  mountMoveInDriverForTests,
  playMoveIn,
  resetMoveInRevealForTests,
  skipMoveIn,
  useMoveInArrival,
  useMoveInPlaying,
  useMoveInRevealView,
  type HandedOver,
  type HandOverOptions,
  type HandOverRefusal,
  type MoveInRequest,
  type MoveInSettlement,
  type PlayMoveInInput,
  type RevealTexts,
  type RevealView,
} from './move-in-reveal-store';

/**
 * Hand the house on screen over (the commission card's Hand over): its
 * commission comes from the house (`layout.commission`), the day is run
 * with the clients' wishes (`runMoveIn` with `wishResults`) and the reveal
 * plays it. Refused, with nothing played, when a commission of that id is
 * already in the career history: each commission is paid once, whenever it
 * was started (no `startedAt` replay), and a copy of a handed-over house is
 * the same commission; and while the house is outside the client's terms
 * (`commissionTermsBroken`, #1129). A practice run (a daily brief played again) is never
 * paid, so it is never refused for that. Null when the reveal started.
 */
export function handOverCommission(options: HandOverOptions = {}): HandOverRefusal | null {
  if (readRevealView().request || !revealDriven()) return 'busy';
  if (isTourSession()) return 'touring';
  const layout = layoutStore.getState().layout;
  const ref = layout.commission;
  if (!ref) return 'noCommission';
  if (!ref.practice && hasFinishedId(loadCareer(), ref.id)) return 'already';
  const commission = commissionFromRef(ref);
  // Outside the client's terms nothing is handed over, or paid (#1129).
  if (commissionTermsBroken(layout, commission) !== null) return 'terms';
  const result = runMoveIn(layout, commission, { wishes: wishResults });
  const handed = { layout, commission, ref };
  // Recorded before anything plays (#1130): the reveal only shows it.
  const settled = options.settle ? options.settle(result, handed) : undefined;
  if (settled === null) return 'refused';
  const { onDone } = options;
  const started = playMoveIn({
    commission,
    result,
    ...(options.texts ? { texts: options.texts(commission) } : {}),
    ...(onDone ? { onDone: (rated) => onDone(rated, handed) } : {}),
    ...(settled ? { settled } : {}),
  });
  return started ? null : 'busy';
}

/** How often the reveal's clock ticks: the scene's hour and the panel follow it. */
const TICK_MS = 250;
/** A tick longer than this (a sleeping laptop) counts as this. */
const MAX_TICK_MS = 1000;
/** Smallest hour change worth writing to the view (a lighting update). */
const HOUR_STEP = 0.05;

export interface UseMoveInRevealOptions {
  viewStore: EditorViewStore;
  rendererRef: MutableRefObject<ThreeNS.WebGLRenderer | null>;
  sceneRef: MutableRefObject<ThreeNS.Scene | null>;
  cameraRef: MutableRefObject<ThreeNS.PerspectiveCamera | null>;
  controlsRef: MutableRefObject<{ target: ThreeNS.Vector3; update(): void } | null>;
  invalidate: () => void;
  /** The editor's one cue site: the sound and the buzz. */
  playCue: (cue: SoundCue) => void;
  /** As the reveal starts: drop the selection, the hover and anything armed. */
  onEnter?: () => void;
}

/** The attribute on `<html>` that hides the HUD while the reveal plays (app/globals.css). */
const REVEAL_ATTRIBUTE = 'data-reveal';
/** The reveal's card, whose buttons keep their keys. */
const CARD_SELECTOR = '.pc-move-in-reveal';
/** The after photo waits this long once due: the hour, the walls and a camera glide land first. */
const AFTER_SETTLE_MS = CAMERA_TWEEN_MS + 200;

interface ViewBefore {
  view: Pick<ViewSettings, 'timeOfDay' | 'view2D' | 'walkthroughMode' | 'wallDisplay'>;
  gameMode: GameMode;
  autoCycle: boolean;
}

/**
 * Drives a reveal in the editor: once per editor, in the orchestrator.
 * Takes the view over while it plays (EXPLORE, 3D, no walk, the clock
 * from 07:00) and gives it back when it ends, however it ends.
 */
export function useMoveInReveal({ viewStore, rendererRef, sceneRef, cameraRef, controlsRef, invalidate, playCue, onEnter }: UseMoveInRevealOptions): void {
  const onEnterRef = useRef(onEnter);
  onEnterRef.current = onEnter;
  const reducedMotion = useReducedMotion();
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;
  const cueRef = useRef(playCue);
  cueRef.current = playCue;
  const invalidateRef = useRef(invalidate);
  invalidateRef.current = invalidate;

  useEffect(() => {
    const unregister = registerRevealDriver();
    return () => {
      unregister();
      cancelMoveIn();
    };
  }, []);

  // Another house loaded over the one handed over ends the reveal.
  useEffect(
    () =>
      subscribeHouseReplaced(() => {
        cancelMoveIn();
      }),
    []
  );

  const request = useSyncExternalStore(subscribeReveal, () => readRevealView().request, () => null);
  useEffect(() => {
    if (!request) return undefined;
    const reduced = reducedRef.current;
    const plan = revealPlan(request.result, { quick: request.commission.quick === true, reducedMotion: reduced });
    setRevealView({ ...readRevealView(), plan });
    const { actions } = viewStore.getState();
    const state = viewStore.getState();
    const before: ViewBefore = {
      view: { timeOfDay: state.view.timeOfDay, view2D: state.view.view2D, walkthroughMode: state.view.walkthroughMode, wallDisplay: state.view.wallDisplay },
      gameMode: state.gameMode,
      autoCycle: state.autoCycleLighting,
    };
    const layout = layoutStore.getState().layout;
    const floorBefore = layoutStore.getState().activeFloorIndex;
    settleCameraMove(controlsRef.current);
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    // Where the player had the camera: it goes back there at the end.
    const poseBefore: CameraPose | null =
      camera && controls
        ? { position: [camera.position.x, camera.position.y, camera.position.z], target: [controls.target.x, controls.target.y, controls.target.z] }
        : null;
    onEnterRef.current?.();
    actions.setAutoCycleLighting(false);
    // EXPLORE: nothing edits the house while it is lived in, and the
    // mode switch's armed tools go (useSetGameMode's semantics).
    actions.setGameMode('live');
    // Walls up for the arrival, so the front door shows; cut away for the day.
    actions.setView((v) => ({
      ...v,
      view2D: false,
      walkthroughMode: false,
      drawWallMode: false,
      drawZoneMode: false,
      measurementMode: false,
      wallDisplay: 'up',
    }));
    const dayWalls = before.view.wallDisplay === 'up' ? 'cutaway' : before.view.wallDisplay;
    let dayShown = false;
    // The household comes in on the ground storey (review #3).
    if (floorBefore !== 0) layoutStore.getState().actions.setActiveFloorIndex(0);

    // The reveal owns the screen (review #1, #2): the HUD hides, the
    // house's keys stop, the mode and the view hold, and another house
    // (or a step back in history to one) ends it.
    const root = document.documentElement;
    root.setAttribute(REVEAL_ATTRIBUTE, '');
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (confirmOpen()) {
        if (event.key === 'Escape' || event.key === 'Tab' || target?.closest('[data-confirm-dialog]')) return;
        event.stopPropagation();
        event.preventDefault();
        return;
      }
      const onButton = target?.tagName === 'BUTTON' && target.closest(CARD_SELECTOR) !== null;
      const playing = revealPhase(plan, elapsed) !== 'rating';
      const action = revealKeyAction(event, { onButton, playing });
      if (action === 'pass') return;
      event.stopPropagation();
      event.preventDefault();
      if (action === 'skip' && !event.repeat) skipMoveIn();
    };
    window.addEventListener('keydown', onKeyDown, true);
    const stopHold = viewStore.subscribe((now) => {
      if (now.gameMode !== 'live') now.actions.setGameMode('live');
      if (now.view.view2D || now.view.walkthroughMode) now.actions.setView((v) => ({ ...v, view2D: false, walkthroughMode: false }));
    });
    const stopHouseWatch = layoutStore.subscribe((now) => {
      if (now.layout.id !== request.houseId) cancelMoveIn();
    });

    let stopped = false;
    const timers: number[] = [];
    let frame = 0;
    let interval = 0;
    let elapsed = 0;
    let last = 0;
    let hourShown = Number.NaN;
    let starsCued = 0;
    let beforeShot: Promise<Blob | null> = Promise.resolve(null);
    let afterTaken = false;
    let afterDue = false;
    // A Skip before the after photo holds the day at the photo's hour until
    // it is taken, then lands the rating (round 2 nit: not a 23:00 photo).
    let skipHold = false;
    const aspect = () => {
      const lens = cameraRef.current;
      return lens && Number.isFinite(lens.aspect) && lens.aspect > 0 ? lens.aspect : 16 / 10;
    };
    const capture = () => captureScene(rendererRef.current, sceneRef.current, cameraRef.current, invalidateRef.current);

    const takeAfter = () => {
      if (afterTaken) return;
      afterTaken = true;
      const after = capture();
      const hour = viewStore.getState().view.timeOfDay;
      const weather = viewStore.getState().view.weather;
      // Kept however the reveal ends from here: the album keeps every hand-over.
      void keepBeforeAfter(beforeShot, after, request.houseId, hour, weather);
      if (skipHold && !stopped) {
        skipHold = false;
        elapsed = Math.max(elapsed, plan.dayEndMs);
        tick();
      }
    };

    const tick = () => {
      const now = performance.now();
      const delta = Math.min(MAX_TICK_MS, Math.max(0, now - last));
      last = now;
      if (!skipHold && (typeof document === 'undefined' || !document.hidden)) elapsed += delta;
      if (takeSkipAsked()) {
        if (afterTaken) {
          elapsed = Math.max(elapsed, plan.dayEndMs);
        } else {
          // The after photo first, at its afternoon hour.
          skipHold = true;
          elapsed = Math.max(elapsed, plan.afterPhotoMs);
        }
      }
      if (!dayShown && elapsed >= plan.dayStartMs) {
        dayShown = true;
        actions.setView((v) => ({ ...v, wallDisplay: dayWalls }));
        const pose = dayPose(layout, aspect());
        if (!glideCameraTo(controlsRef.current, pose, !reduced)) placeCamera(cameraRef.current, controlsRef.current, pose);
        invalidateRef.current();
      }
      const hour = revealHour(plan, elapsed);
      if (!(Math.abs(hour - hourShown) < HOUR_STEP)) {
        hourShown = hour;
        actions.setView((v) => ({ ...v, timeOfDay: hour }));
      }
      // Once due, the photo waits for the scene to show it (a Skip lands
      // the day's end, the walls and the camera first, review #6).
      if (elapsed >= plan.afterPhotoMs && !afterDue) {
        afterDue = true;
        timers.push(window.setTimeout(takeAfter, AFTER_SETTLE_MS));
      }
      const landed = landedCount(plan.starMs, elapsed);
      if (landed > starsCued) {
        // One cue per star as it lands; all at once (reduced motion) is one landing.
        starsCued = landed;
        cueRef.current('place');
      }
      if (readRevealView().request?.id === request.id) setRevealView({ ...readRevealView(), elapsed });
      if (elapsed >= plan.settledMs && afterTaken) window.clearInterval(interval);
    };

    const arrive = () => {
      if (stopped) return;
      beforeShot = capture();
      // #1207: the brief's own faces, the client in work clothes.
      setRevealArrival({
        key: request.id,
        count: Math.max(1, request.commission.residents.length),
        at: arrivalSpot(layout),
        bodies: householdBodies(request.commission),
        scales: householdScales(request.commission),
      });
      // The household is at the door: a short chime.
      cueRef.current('success');
      last = performance.now();
      interval = window.setInterval(tick, TICK_MS);
      tick();
    };

    // Two frames: the 3D view is back on screen (the plan leaves a 0×0
    // canvas) before the camera moves.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (stopped) return;
        const pose = frontDoorPose(layout, aspect());
        const eased = !reduced;
        if (!glideCameraTo(controlsRef.current, pose, eased)) placeCamera(cameraRef.current, controlsRef.current, pose);
        invalidateRef.current();
        timers.push(window.setTimeout(arrive, eased ? CAMERA_TWEEN_MS + 100 : 50));
      });
    });

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      for (const timer of timers) window.clearTimeout(timer);
      window.clearInterval(interval);
      window.removeEventListener('keydown', onKeyDown, true);
      stopHold();
      stopHouseWatch();
      root.removeAttribute(REVEAL_ATTRIBUTE);
      // A reveal ended before the rating still keeps its photo, if the day got that far.
      if (elapsed > plan.dayStartMs && !afterTaken) takeAfter();
      setRevealArrival(null);
      const back = viewStore.getState().actions;
      back.setView((v) => ({ ...v, ...before.view }));
      back.setGameMode(before.gameMode);
      back.setAutoCycleLighting(before.autoCycle);
      // The storey and the camera the player had (review #3, #8), on the same house only.
      const house = layoutStore.getState();
      const sameHouse = house.layout.id === request.houseId;
      if (sameHouse && floorBefore !== house.activeFloorIndex && floorBefore < house.layout.floors.length) {
        house.actions.setActiveFloorIndex(floorBefore);
      }
      // The camera and controls of the scene the reveal started in.
      if (sameHouse && poseBefore) {
        settleCameraMove(controls);
        if (!glideCameraTo(controls, poseBefore, !reduced)) placeCamera(camera, controls, poseBefore);
      }
      invalidateRef.current();
    };
  }, [request, viewStore, rendererRef, sceneRef, cameraRef, controlsRef]);
}

/** Put the camera on a pose at once, where no camera hook drives it. */
function placeCamera(camera: ThreeNS.PerspectiveCamera | null, controls: UseMoveInRevealOptions['controlsRef']['current'], pose: CameraPose): void {
  if (!camera) return;
  camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
  if (controls) {
    controls.target.set(pose.target[0], pose.target[1], pose.target[2]);
    controls.update();
  } else {
    camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);
  }
}

/** The scene as it stands, as a PNG; null with no 3D view on screen. */
function captureScene(
  renderer: ThreeNS.WebGLRenderer | null,
  scene: ThreeNS.Scene | null,
  camera: ThreeNS.PerspectiveCamera | null,
  invalidate: () => void
): Promise<Blob | null> {
  if (!renderer || !scene || !camera) return Promise.resolve(null);
  // A lost context draws nothing: no blank photo (review #7).
  if (renderer.getContext().isContextLost()) return Promise.resolve(null);
  const canvas = renderer.domElement;
  if (canvas.width === 0 || canvas.height === 0) return Promise.resolve(null);
  // The drawing buffer isn't kept between frames: draw one and copy it now.
  renderer.render(scene, camera);
  const shot = new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  invalidate();
  return shot;
}

/** The before and after shots side by side, each labelled; null when either is missing. */
async function composeBeforeAfter(before: Blob, after: Blob): Promise<Blob | null> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null;
  const [left, right] = await Promise.all([createImageBitmap(before), createImageBitmap(after)]);
  try {
    const height = Math.min(1080, left.height, right.height);
    const leftWidth = Math.round((left.width * height) / left.height);
    const rightWidth = Math.round((right.width * height) / right.height);
    const canvas = document.createElement('canvas');
    canvas.width = leftWidth + rightWidth;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(left, 0, 0, leftWidth, height);
    context.drawImage(right, leftWidth, 0, rightWidth, height);
    context.fillStyle = 'rgba(255,255,255,0.9)';
    context.fillRect(leftWidth - 1, 0, 2, height);
    const size = Math.max(14, Math.round(height / 28));
    label(context, t('careerReveal.photoBefore'), size, size, size);
    label(context, t('careerReveal.photoAfter'), leftWidth + size, size, size);
    return await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  } finally {
    left.close();
    right.close();
  }
}

function label(context: CanvasRenderingContext2D, text: string, x: number, y: number, size: number): void {
  context.font = `600 ${size}px system-ui, sans-serif`;
  const width = context.measureText(text).width;
  const pad = Math.round(size * 0.5);
  context.fillStyle = 'rgba(15, 23, 42, 0.78)';
  context.fillRect(x, y, width + pad * 2, size + pad * 2);
  context.fillStyle = '#ffffff';
  context.textBaseline = 'top';
  context.fillText(text, x + pad, y + pad);
}

/**
 * Keep the before/after photo in the house's album (#912). The album is
 * loaded on demand; a full album is left as it is (nothing old goes
 * without asking, and a question mid-reveal would cut in), and says so,
 * once the reveal has ended.
 */
async function keepBeforeAfter(
  beforeShot: Promise<Blob | null>,
  afterShot: Promise<Blob | null>,
  houseId: string | undefined,
  hour: number,
  weather: ViewSettings['weather']
): Promise<void> {
  if (!houseId) return;
  try {
    const [before, after] = await Promise.all([beforeShot, afterShot]);
    if (!before || !after) return;
    const [album, composed] = await Promise.all([import('../lib/photo-album'), composeBeforeAfter(before, after)]);
    if (!composed) return;
    const copy = await album.encodeForAlbum(composed);
    const takenAt = Date.now();
    const result = await album.keepInAlbum({ id: album.newPhotoId(takenAt), houseId, takenAt, hour, weather, ...copy }, () => Promise.resolve(false));
    // The photo is kept as the day ends, under the rating card: its notice
    // waits until the card closes (on a phone it would sit on the card).
    await afterReveal();
    if (result.kind === 'saved') notify(t('careerReveal.photoKept'), 'success');
    else if (result.kind === 'declined' || result.kind === 'full') notify(t('careerReveal.photoAlbumFull'), 'info');
  } catch {
    // No photo is no reason to spoil the hand-over.
  }
}
