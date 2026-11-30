import { useEffect, useRef, useSyncExternalStore, type MutableRefObject } from 'react';
import { CAMERA_TWEEN_MS, type CameraPose } from '../lib/camera-tween';
import { hasFinishedId, loadCareer } from '../lib/career/career-store';
import { commissionFromRef } from '../lib/career/commissions';
import { runMoveIn } from '../lib/career/move-in';
import { arrivalSpot, dayPose, frontDoorPose, revealHour, revealKeyAction, revealPhase, revealPlan, landedCount, type RevealPlan } from '../lib/career/move-in-reveal';
import { wishResults } from '../lib/career/wishes';
import { confirmOpen } from '../lib/confirm-dialog';
import { createChannel, notify } from '../lib/editor-notices';
import { t } from '../lib/i18n';
import { subscribeHouseReplaced } from '../lib/restore-point';
import { isTourSession } from '../lib/tour-session';
import { glideCameraTo, settleCameraMove } from './use-camera-presets';
import { markCareerStep } from './use-first-steps';
import { layoutStore } from './use-layout-store';
import { useReducedMotion } from './use-reduced-motion';
import type { EditorViewStore } from './editor-view-store';
import type { NpcArrival } from './use-npcs';
import type { Commission, CommissionRef, HouseFinding, MoveInResult, Resident, WishId } from '../lib/career/types';
import type { SoundCue } from '../lib/sounds';
import type { GameMode, RoomLayout, ViewSettings } from '../lib/types';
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
 */

/**
 * Names and reasons as the other career modules say them, read at render
 * time (a language switch re-reads them). Each falls back to a plain line
 * of this module's own when absent.
 */
export interface RevealTexts {
  resident?(resident: Resident): string;
  household?(householdKey: string): string;
  finding?(finding: HouseFinding): string;
  wish?(id: WishId): string;
}

export interface MoveInRequest {
  /** Unique per reveal in this tab. */
  readonly id: number;
  readonly commission: Commission;
  readonly result: MoveInResult;
  readonly texts: RevealTexts;
  /** The house it is for (`layout.id`): another house loaded ends the reveal. */
  readonly houseId: string | undefined;
  readonly onDone?: (result: MoveInResult) => void;
}

/** What the panel shows: the reveal under way and how far it is. */
export interface RevealView {
  readonly request: MoveInRequest | null;
  readonly plan: RevealPlan | null;
  /** Ms of the reveal played (paused while the tab is hidden). */
  readonly elapsed: number;
}

const IDLE: RevealView = { request: null, plan: null, elapsed: 0 };
let view: RevealView = IDLE;
let arrival: NpcArrival | null = null;
let nextId = 1;
/** Whether an editor is mounted to drive a reveal. */
let drivers = 0;
/** Set by Skip; the driver jumps to the rating on its next tick. */
let skipAsked = false;
const changed = createChannel<void>();

function subscribe(listener: () => void): () => void {
  return changed.subscribe(listener);
}

function setView(next: RevealView): void {
  view = next;
  changed.emit();
}

function setArrival(next: NpcArrival | null): void {
  arrival = next;
  changed.emit();
}

export interface PlayMoveInInput {
  readonly commission: Commission;
  readonly result: MoveInResult;
  readonly texts?: RevealTexts;
  /** After Continue: settle the career, show the rating card, … */
  readonly onDone?: (result: MoveInResult) => void;
}

/**
 * Play the reveal for a result. False (nothing happens) while one is
 * already playing or no editor is mounted.
 */
export function playMoveIn({ commission, result, texts = {}, onDone }: PlayMoveInInput): boolean {
  if (view.request || drivers === 0) return false;
  skipAsked = false;
  markCareerStep('handOver');
  setView({ request: { id: nextId++, commission, result, texts, houseId: layoutStore.getState().layout.id, ...(onDone ? { onDone } : {}) }, plan: null, elapsed: 0 });
  return true;
}

/** The house handed over, as it stood when the day began: what the career settles. */
export interface HandedOver {
  readonly layout: RoomLayout;
  readonly commission: Commission;
  readonly ref: CommissionRef;
}

/** Why a hand-over didn't start: one playing, no editor, no commission, paid before, a tour. */
export type HandOverRefusal = 'busy' | 'noCommission' | 'already' | 'touring';

export interface HandOverOptions {
  /** The reveal's words for the commission handed over. */
  readonly texts?: (commission: Commission) => RevealTexts;
  /** After the rating's Continue: settle the career with the result (`finishCommission`). */
  readonly onDone?: (result: MoveInResult, handed: HandedOver) => void;
}

/**
 * Hand the house on screen over (the commission card's Hand over): its
 * commission comes from the house (`layout.commission`), the day is run
 * with the clients' wishes (`runMoveIn` with `wishResults`) and the reveal
 * plays it. Refused, with nothing played, when a commission of that id is
 * already in the career history: each commission is paid once, whenever it
 * was started (no `startedAt` replay), and a copy of a handed-over house is
 * the same commission. Null when the reveal started.
 */
export function handOverCommission(options: HandOverOptions = {}): HandOverRefusal | null {
  if (view.request || drivers === 0) return 'busy';
  if (isTourSession()) return 'touring';
  const layout = layoutStore.getState().layout;
  const ref = layout.commission;
  if (!ref) return 'noCommission';
  if (hasFinishedId(loadCareer(), ref.id)) return 'already';
  const commission = commissionFromRef(ref);
  const result = runMoveIn(layout, commission, { wishes: wishResults });
  const { onDone } = options;
  const started = playMoveIn({
    commission,
    result,
    ...(options.texts ? { texts: options.texts(commission) } : {}),
    ...(onDone ? { onDone: (rated: MoveInResult) => onDone(rated, { layout, commission, ref }) } : {}),
  });
  return started ? null : 'busy';
}

/** Skip the rest of the day: straight to the rating. */
export function skipMoveIn(): void {
  if (!view.request) return;
  skipAsked = true;
  changed.emit();
}

/** Continue after the rating: the reveal ends and `onDone` runs. */
export function finishMoveIn(): void {
  const request = view.request;
  if (!request) return;
  setView(IDLE);
  markCareerStep('rated');
  request.onDone?.(request.result);
}

/** End the reveal without `onDone`: another house was loaded over it. */
function cancelMoveIn(): void {
  if (view.request) setView(IDLE);
}

function readView(): RevealView {
  return view;
}

function readArrival(): NpcArrival | null {
  return arrival;
}

export function useMoveInRevealView(): RevealView {
  return useSyncExternalStore(subscribe, readView, () => IDLE);
}

/** Whether a reveal is playing (other HUD steps aside meanwhile). */
export function useMoveInPlaying(): boolean {
  return useSyncExternalStore(subscribe, () => view.request !== null, () => false);
}

/** The household walking in, for the walkers (`useNpcs`'s `arrival`). */
export function useMoveInArrival(): NpcArrival | null {
  return useSyncExternalStore(subscribe, readArrival, () => null);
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
    drivers++;
    return () => {
      drivers--;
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

  const request = useSyncExternalStore(subscribe, () => view.request, () => null);
  useEffect(() => {
    if (!request) return undefined;
    const reduced = reducedRef.current;
    const plan = revealPlan(request.result, { quick: request.commission.quick === true, reducedMotion: reduced });
    setView({ ...view, plan });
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
      if (skipAsked) {
        skipAsked = false;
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
      if (view.request?.id === request.id) setView({ ...view, elapsed });
      if (elapsed >= plan.settledMs && afterTaken) window.clearInterval(interval);
    };

    const arrive = () => {
      if (stopped) return;
      beforeShot = capture();
      setArrival({ key: request.id, count: Math.max(1, request.commission.residents.length), at: arrivalSpot(layout) });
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
      setArrival(null);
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
 * without asking, and a question mid-reveal would cut in), and says so.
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
    if (result.kind === 'saved') notify(t('careerReveal.photoKept'), 'success');
    else if (result.kind === 'declined' || result.kind === 'full') notify(t('careerReveal.photoAlbumFull'), 'info');
  } catch {
    // No photo is no reason to spoil the hand-over.
  }
}

/** Tests only: no reveal, no driver. */
export function resetMoveInRevealForTests(): void {
  view = IDLE;
  arrival = null;
  drivers = 0;
  skipAsked = false;
}

/** Tests only: pretend an editor drives reveals. */
export function mountMoveInDriverForTests(): () => void {
  drivers++;
  return () => {
    drivers--;
  };
}
