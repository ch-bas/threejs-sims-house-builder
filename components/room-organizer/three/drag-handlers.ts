import { keepsToFloor, pressHold, trackHold, type PressHold, type StackDragHint } from '../lib/stacking';
import type { Vec2 } from '../lib/types';
import type * as ThreeNS from 'three';
import type { OrbitControls as OrbitControlsType } from 'three/examples/jsm/controls/OrbitControls.js';

type ThreeModule = typeof import('./three-runtime');

export interface HoverInfo {
  id: string;
  clientX: number;
  clientY: number;
}

/**
 * 'replace' / 'toggle' select the clicked item's whole group when it has
 * one; 'single' (Alt+click) picks that one member on its own (#154).
 */
export type SelectionMode = 'replace' | 'toggle' | 'single';

/**
 * The React-side callbacks the canvas event handlers feed into. Read through a
 * `{ current }` box so the latest render's closures are always used without
 * re-attaching DOM listeners.
 */
export interface HeldGesture {
  /** A floor point under the pointer, past the threshold. `free` is Shift. */
  move(x: number, z: number, free: boolean): void;
  /**
   * Over: `commit` only for a release on the scene after a real drag;
   * `clicked` for a release that never left the threshold.
   */
  end(commit: boolean, clicked?: boolean): void;
}

export interface SceneEventHandlers {
  /**
   * When true, first-person walkthrough owns the canvas (PointerLockControls).
   * Select / drag / hover must no-op so the lock-engaging click doesn't select
   * furniture, open a popover or start a zero-distance drag (see #67).
   */
  walkthroughActive?: boolean;
  /**
   * Photo mode (#626): the canvas only orbits. Nothing is selected, dragged
   * or hovered while the HUD that would show it is hidden.
   */
  orbitOnly?: boolean;
  /**
   * EXPLORE, a shared-link tour included (#722): a press on an item selects
   * it and nothing more. No drag or twist is armed, so the house never moves.
   */
  selectOnly?: boolean;
  /**
   * Wall-draw mode: every press is a floor point for onEmptyClick — furniture
   * and walls don't claim it, and furniture shows no hover affordance (#349).
   */
  floorPickOnly?: boolean;
  onItemSelect: (id: string, mode: SelectionMode) => void;
  /**
   * The current selection. A plain press on a member of a multi-selection
   * keeps it so the drag moves the whole set; a release without a drag then
   * narrows to the pressed item, as file managers do (#291).
   */
  selectedIds?: ReadonlySet<string>;
  onItemDragStart?: (id: string) => void;
  /** `hint` (#1115): Alt or a held touch keeps the item on the floor; the ray finds the surface under the pointer. */
  onItemDrag: (id: string, x: number, z: number, hint?: StackDragHint) => void;
  onItemDragEnd?: (id: string) => void;
  /**
   * The gesture was aborted without a commit — the furniture set was rebuilt
   * under the live drag (cross-tab adopt, library load) and the captured
   * group no longer exists (#207 follow-up), or the browser cancelled the
   * pointer (`restore`: move the groups back to where they started, #292).
   * The React side must discard its drag session so nothing is committed.
   */
  onItemDragCancel?: (id: string, options?: { restore?: boolean }) => void;
  /**
   * A second finger on a pressed item (#689): whether the item may turn
   * under a two-finger twist (selected, unlocked, not hung on a wall). When
   * it can't, or this is absent, the two fingers are the camera's pinch.
   */
  canTwistItem?: (id: string) => boolean;
  /**
   * One 15° step of a twist: `radians` is signed, positive turns anticlockwise
   * seen from above. `first` is the gesture's first step, for its one cue.
   */
  onItemTwist?: (id: string, radians: number, first: boolean) => void;
  /** The fingers became a twist, before its first step: one undo entry starts. */
  onItemTwistStart?: (id: string) => void;
  /** The twist let go; `turned` is false when it ended where it began. */
  onItemTwistEnd?: (id: string, turned: boolean) => void;
  onItemHover?: (info: HoverInfo | null) => void;
  onEmptyClick?: (x: number, z: number) => void;
  /**
   * A tap on a walker (#906), by its `userData.walkerId`: a press on one
   * drawn nearer than any item and not behind a wall, roof or floor,
   * released without travel; null for a tap on empty floor. The press stays
   * the item's or the camera's: a drag from it moves the item or orbits.
   */
  onWalkerTap?: (walkerId: number | null, at: { x: number; y: number }) => void;
  /** `from` is where the wall was seen from: the viewer's side is the face clicked (#720). */
  onWallSelect?: (info: { wallId: string; kind: 'exterior' | 'interior'; from: Vec2 }) => void;
  /**
   * A press on the selected interior wall or an end handle (#718): the
   * gesture it holds, or null, which leaves the press to the camera. Asked
   * before onWallSelect, so the first press on a wall still only selects it
   * and a wall in the way never stops an orbit.
   */
  onWallGrab?: (info: { wallId: string; grip: 'body' | 'start' | 'end'; x: number; z: number }) => HeldGesture | null;
  /** A press on the floor in `floorPickOnly`: a room stamp in hand takes it (#724). */
  onFloorGrab?: (x: number, z: number) => HeldGesture | null;
  onFloorPointerMove?: (x: number, z: number) => void;
  onFloorPointerLeave?: () => void;
  snapPosition: (id: string, x: number, z: number) => { x: number; z: number };
  getDragPlaneY?: () => number;
}

export interface DragHandlersOptions {
  THREE: ThreeModule;
  canvas: HTMLCanvasElement;
  camera: ThreeNS.PerspectiveCamera;
  scene: ThreeNS.Scene;
  controls: OrbitControlsType;
  markDirty: () => void;
  /** Recompute the (static) shadow map — the dragged item is a shadow caster. */
  requestShadowUpdate?: () => void;
  handlersRef: { readonly current: SceneEventHandlers };
}

/**
 * `useSceneEffects` bumps this scene-level revision whenever it rebuilds the
 * furniture set, letting the raycast pre-filter cache below rebuild its list
 * only when the set actually changed — not on every pointermove.
 */
export const FURNITURE_REVISION_KEY = 'furnitureRevision';

// A pointerdown that never travels past this radius (in CSS pixels) is a click,
// not a drag: it selects the item without opening a drag session, so a plain
// tap/click never re-locks the item or writes an undo entry. Finger jitter
// routinely exceeds the mouse radius, so touch gets a wider one (#292).
const DRAG_THRESHOLD_PX = 4;
const TOUCH_DRAG_THRESHOLD_PX = 10;
/** A twist turns the item in steps of this, as Shift+R does (#689). */
export const TWIST_STEP = Math.PI / 12;
// Two fingers on an item are undecided until they twist past this while
// their span and midpoint hold nearly still, which makes them a twist, or
// spread, pinch or slide past these, which hands them to the camera. A turn
// that comes with a real span change or slide is a camera pinch: zooming
// fingers rarely move in a straight line.
const TWIST_DECIDE = (10 * Math.PI) / 180;
const TWIST_SPAN_RATIO = 0.08;
const TWIST_SLIDE_PX = 16;
const PINCH_DECIDE_RATIO = 0.15;
const PAN_DECIDE_PX = 24;

/**
 * What two fingers that landed on an item have done since they landed:
 * 'twist' once they turned past the decision angle, 'camera' once they
 * spread, pinched or slid first, else 'undecided'. Points are client pixels.
 */
export function readTwoFingers(
  start: readonly [{ x: number; y: number }, { x: number; y: number }],
  now: readonly [{ x: number; y: number }, { x: number; y: number }]
): { kind: 'twist' | 'camera' | 'undecided'; angle: number } {
  const angle = twistAngle(start, now);
  const span = (pair: typeof start): number => Math.hypot(pair[1].x - pair[0].x, pair[1].y - pair[0].y);
  const spanChange = Math.abs(span(now) / Math.max(span(start), 1) - 1);
  const slide = Math.hypot(
    (now[0].x + now[1].x - start[0].x - start[1].x) / 2,
    (now[0].y + now[1].y - start[0].y - start[1].y) / 2
  );
  if (Math.abs(angle) >= TWIST_DECIDE) {
    // The turn wins only when it clearly dominates.
    return { kind: spanChange < TWIST_SPAN_RATIO && slide < TWIST_SLIDE_PX ? 'twist' : 'camera', angle };
  }
  if (spanChange >= PINCH_DECIDE_RATIO || slide >= PAN_DECIDE_PX) return { kind: 'camera', angle };
  return { kind: 'undecided', angle };
}

/** The turn from the first finger to the second, in screen radians (clockwise positive), within ±π. */
export function twistAngle(
  start: readonly [{ x: number; y: number }, { x: number; y: number }],
  now: readonly [{ x: number; y: number }, { x: number; y: number }]
): number {
  const before = Math.atan2(start[1].y - start[0].y, start[1].x - start[0].x);
  const after = Math.atan2(now[1].y - now[0].y, now[1].x - now[0].x);
  let turn = after - before;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  return turn;
}

/** How far a press reaches for a wall's end handle: a 44 px target under a finger. */
const HANDLE_REACH_PX = 14;
const HANDLE_REACH_TOUCH_PX = 22;

/** Click-vs-drag radius for a pointer type — shared with the 2D plan. */
export function dragThresholdPx(pointerType: string): number {
  return pointerType === 'touch' ? TOUCH_DRAG_THRESHOLD_PX : DRAG_THRESHOLD_PX;
}

/**
 * Whether a client point is on the canvas itself: inside its box and not
 * over a HUD panel drawn on top of it. A captured drag keeps receiving moves
 * over the HUD; mapping those onto the floor dropped the item behind the
 * panel, or far off the lot near the horizon (#511). Moves there hold the
 * item and a release there cancels the drag. Shared with the 2D plan.
 */
export function pointerOnCanvas(canvas: HTMLCanvasElement, clientX: number, clientY: number): boolean {
  const rect = canvas.getBoundingClientRect();
  if (clientX < rect.left || clientX >= rect.right || clientY < rect.top || clientY >= rect.bottom) return false;
  const doc = canvas.ownerDocument;
  // Pass-through overlays (pointer-events: none) don't count: hit testing skips them.
  const hit = typeof doc.elementFromPoint === 'function' ? doc.elementFromPoint(clientX, clientY) : null;
  return hit === null || hit === canvas;
}

/**
 * Whether a press on `id` should keep the current selection instead of
 * selecting on pointerdown (#291): a plain press on a member of a
 * multi-selection. The narrowing click happens on release instead.
 */
export function keepsSelectionOnPress(
  mode: SelectionMode,
  id: string,
  selectedIds: ReadonlySet<string> | undefined
): boolean {
  return mode === 'replace' && selectedIds !== undefined && selectedIds.size > 1 && selectedIds.has(id);
}

/**
 * Wires the canvas pointer events for select / drag / hover / wall-pick /
 * empty-click. Pointer events unify mouse, touch and pen — the same code path
 * drives desktop and touch. Pure Three.js + DOM — no React. Returns a cleanup
 * that removes every listener.
 */
export function attachDragHandlers({
  THREE,
  canvas,
  camera,
  scene,
  controls,
  markDirty,
  requestShadowUpdate,
  handlersRef,
}: DragHandlersOptions): () => void {
  const raycaster = new THREE.Raycaster();
  // three's default 1 m line threshold turns any line under a furniture group
  // into a metre-wide pick target (#333); lines are never meant to be picked.
  raycaster.params.Line.threshold = 0;
  const pointer = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const intersection = new THREE.Vector3();

  // Raycast pre-filter cache. `scene.children.filter(...)` allocated a fresh
  // array on every pointermove (hover) and every pointerdown. The furniture set
  // only changes when the furniture effect runs, which bumps
  // scene.userData[FURNITURE_REVISION_KEY]; rebuild the cached list lazily
  // when that revision moves.
  const furnitureRevision = (): number => (scene.userData[FURNITURE_REVISION_KEY] as number | undefined) ?? 0;
  let furnitureCache: ThreeNS.Object3D[] = [];
  let furnitureCacheRevision = Number.NaN;
  const furnitureList = (): ThreeNS.Object3D[] => {
    const revision = furnitureRevision();
    if (revision !== furnitureCacheRevision) {
      // Ghosted furniture on inactive floors (show-all-floors mode) is
      // scenery, not a pointer target: clicking it silently dropped the
      // current selection and the hover cursor reacted to it (#122).
      furnitureCache = scene.children.filter(
        (obj) => obj.userData.type === 'furniture' && obj.userData.ghostFloor !== true
      );
      furnitureCacheRevision = revision;
    }
    return furnitureCache;
  };

  // A "pending" drag is a pointerdown that landed on a movable item but hasn't
  // yet travelled past DRAG_THRESHOLD_PX. Until it does, no drag session is
  // opened (see #65) — a release while still pending is a select-only click.
  let dragTarget: ThreeNS.Object3D | null = null;
  let dragStarted = false;
  let activePointerId: number | null = null;
  let downClientX = 0;
  let downClientY = 0;
  let dragThreshold = DRAG_THRESHOLD_PX;
  // Item position minus the floor point under the press: added to every
  // move so the item keeps its place under the pointer (#292).
  let grabOffsetX = 0;
  let grabOffsetZ = 0;
  // The height of the plane the drag moves on, set at the grab (#665).
  let grabPlaneY = 0;
  // The armed press, watched for a still hold, and whether the drag it became stays on the floor (#1115).
  let hold: PressHold = pressHold(0, 0, 0);
  let floorHold = false;
  // The press kept a multi-selection (#291); a release without a drag
  // narrows it to the pressed item.
  let selectOnRelease = false;
  // The furniture revision when the press armed the drag. The furniture
  // effect keeps unchanged groups across a state change (#404), so a
  // surviving parent no longer proves the state under the drag is unchanged.
  let dragRevision = 0;
  // The pressed pointer's latest position, for replaying it to the controls
  // when a second finger turns the gesture into a pinch.
  let lastClientX = 0;
  let lastClientY = 0;
  // True while that replayed press is being dispatched.
  let replaying = false;

  // A wall or room gesture: the same press, threshold and capture as an item
  // drag, with the moves handed over instead of moving a mesh here.
  let held: { gesture: HeldGesture; started: boolean } | null = null;

  // Two fingers on an item (#689). `ids` are the two pointers, `start` where
  // they were when the second landed, `last` where they are, `turn` the
  // accumulated screen turn and `steps` the 15° steps already applied.
  type Point = { x: number; y: number };
  let twist: {
    itemId: string;
    ids: [number, number];
    start: [Point, Point];
    last: [Point, Point];
    turn: number;
    steps: number;
    decided: boolean;
    /** A step has been applied: the next one plays no cue. */
    stepped: boolean;
  } | null = null;

  // #906: a press on a walker (or, id null, on empty floor), a tap if
  // released within the threshold. The press is still the item's or the
  // camera's: a drag from it moves the item or orbits, and opens nothing.
  let walkerPress: { id: number | null; pointerId: number; x: number; y: number; threshold: number } | null = null;
  const armTap = (id: number | null, event: PointerEvent): void => {
    walkerPress = { id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, threshold: dragThresholdPx(event.pointerType) };
  };
  /** A walker drawn under the pointer, nearer than `nearest` and not behind a wall, roof or floor: armed. */
  const pressWalker = (event: PointerEvent, nearest: number): boolean => {
    walkerPress = null;
    if (!handlersRef.current.onWalkerTap || event.button !== 0) return false;
    const walkers = scene.children.filter((obj) => obj.userData.type === 'npc' && obj.visible);
    if (walkers.length === 0) return false;
    const hit = raycaster.intersectObjects(walkers, true).find((entry) => drawn(entry.object));
    if (!hit || hit.distance >= nearest) return false;
    const occluders = scene.children.filter((obj) => WALKER_OCCLUDERS.has(obj.userData.type as string));
    if (raycaster.intersectObjects(occluders, true).some((entry) => entry.distance < hit.distance && drawn(entry.object))) return false;
    let root: ThreeNS.Object3D = hit.object;
    while (root.parent && root.userData.type !== 'npc') root = root.parent;
    const id = root.userData.walkerId as number | undefined;
    if (id === undefined) return false;
    armTap(id, event);
    return true;
  };

  const setPointerFromEvent = (event: { clientX: number; clientY: number }): void => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  };

  const resetDragState = (): void => {
    held = null;
    dragTarget = null;
    dragStarted = false;
    activePointerId = null;
    selectOnRelease = false;
  };

  const floorPoint = (): ThreeNS.Vector3 | null => {
    dragPlane.constant = -(handlersRef.current.getDragPlaneY?.() ?? 0);
    return raycaster.ray.intersectPlane(dragPlane, intersection);
  };

  const holdGesture = (gesture: HeldGesture, event: PointerEvent): void => {
    held = { gesture, started: false };
    controls.enabled = false;
    activePointerId = event.pointerId;
    downClientX = event.clientX;
    downClientY = event.clientY;
    lastClientX = event.clientX;
    lastClientY = event.clientY;
    dragThreshold = dragThresholdPx(event.pointerType);
  };

  /** A press within reach of a selected wall's end handle grabs that end. */
  const pressWallHandle = (event: PointerEvent): boolean => {
    if (event.button !== 0) return false;
    const rect = canvas.getBoundingClientRect();
    const reach = event.pointerType === 'touch' ? HANDLE_REACH_TOUCH_PX : HANDLE_REACH_PX;
    for (const handle of scene.children) {
      if (handle.userData.type !== 'interior-wall-handle') continue;
      const onScreen = intersection.copy(handle.position).project(camera);
      const x = rect.left + ((onScreen.x + 1) / 2) * rect.width;
      const y = rect.top + ((1 - onScreen.y) / 2) * rect.height;
      if (Math.hypot(event.clientX - x, event.clientY - y) > reach) continue;
      const point = floorPoint();
      const gesture = point && handlersRef.current.onWallGrab?.({
        wallId: handle.userData.wallId as string,
        grip: handle.userData.grip as 'start' | 'end',
        x: point.x,
        z: point.z,
      });
      if (!gesture) return false;
      holdGesture(gesture, event);
      return true;
    }
    return false;
  };

  const beginDragSession = (event: PointerEvent): void => {
    if (!dragTarget) return;
    dragStarted = true;
    walkerPress = null;
    // Take pointer capture so moves/up keep flowing to us even if the pointer
    // slides off the canvas mid-drag (important for touch), and stop
    // OrbitControls from panning/rotating the camera under the drag.
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Capture can throw if the pointer is already gone; safe to ignore.
    }
    controls.enabled = false;
    // A touch held still before it moved keeps the item on the floor (#1115).
    hold = trackHold(hold, event.clientX, event.clientY, event.timeStamp);
    floorHold = keepsToFloor(false, event.pointerType, hold);
    handlersRef.current.onItemDragStart?.(dragTarget.userData.id as string);
  };

  const onPointerDown = (event: PointerEvent): void => {
    // In walkthrough mode the canvas click only engages pointer lock — it must
    // not select furniture, open a popover or start a drag (see #67).
    if (handlersRef.current.walkthroughActive || handlersRef.current.orbitOnly) return;
    // The synthetic press below, replaying the first finger to the controls.
    if (replaying) return;
    // A third finger on a twist changes nothing.
    if (twist) return;
    // A second finger while the first one is on an item: a twist of an item
    // that can turn, decided by what the fingers do next, or a pinch: hand
    // both fingers to the camera.
    if (activePointerId !== null) {
      if (event.pointerId === activePointerId) return;
      if (!startTwist(event)) handOverToPinch(event);
      return;
    }
    // A later finger of a multi-touch gesture the camera already owns (a
    // pinch that started on the floor) never selects or arms a drag: that
    // would switch the controls off under the pinch.
    if (event.isPrimary === false) {
      walkerPress = null;
      return;
    }

    walkerPress = null;
    setPointerFromEvent(event);
    raycaster.setFromCamera(pointer, camera);
    const floorPickOnly = handlersRef.current.floorPickOnly === true;
    if (!floorPickOnly && pressWallHandle(event)) return;
    const furniture = furnitureList();
    const hits = floorPickOnly ? [] : raycaster.intersectObjects(furniture, true);
    // A walker in front of everything is a tap on it; in front of an item,
    // the press still selects and drags the item, and a tap opens the card too.
    const onWalker = !floorPickOnly && pressWalker(event, hits[0]?.distance ?? Number.POSITIVE_INFINITY);
    if (onWalker && hits.length === 0) return;
    if (hits.length === 0) {
      // Walls get a chance to claim the click before we fall through to the
      // floor's onEmptyClick handler. Required for "pick a wall to
      // paint it" interaction.
      if (!floorPickOnly && handlersRef.current.onWallSelect) {
        const wallObjects = scene.children.filter(
          (obj) =>
            obj.userData.type === 'wall' || obj.userData.type === 'interior-wall'
        );
        const wallHits = raycaster.intersectObjects(wallObjects, false);
        const wallHit = wallHits.find((h) => h.object.visible);
        if (wallHit) {
          const id = wallHit.object.userData.wallId as string | undefined;
          if (id) {
            const interior = wallHit.object.userData.type === 'interior-wall';
            const point = interior && event.button === 0 ? floorPoint() : null;
            const gesture = point && handlersRef.current.onWallGrab?.({ wallId: id, grip: 'body', x: point.x, z: point.z });
            handlersRef.current.onWallSelect({
              wallId: id,
              kind: interior ? 'interior' : 'exterior',
              from: { x: raycaster.ray.origin.x, z: raycaster.ray.origin.z },
            });
            if (gesture) holdGesture(gesture, event);
            return;
          }
        }
      }
      // The right button pans the camera: it places nothing and drops nothing.
      if (floorPickOnly && event.button !== 0) return;
      if (floorPickOnly && handlersRef.current.onFloorGrab) {
        const point = floorPoint();
        const gesture = point && handlersRef.current.onFloorGrab(point.x, point.z);
        if (gesture) {
          holdGesture(gesture, event);
          return;
        }
      }
      // A tap on empty floor closes the walker card (#906).
      if (!floorPickOnly && event.button === 0 && handlersRef.current.onWalkerTap) armTap(null, event);
      if (handlersRef.current.onEmptyClick) {
        dragPlane.constant = -(handlersRef.current.getDragPlaneY?.() ?? 0);
        if (raycaster.ray.intersectPlane(dragPlane, intersection)) {
          handlersRef.current.onEmptyClick(intersection.x, intersection.z);
        }
      }
      return;
    }

    const target = pickFurniture(hits);
    if (!target) return;

    const mode: SelectionMode = event.altKey
      ? 'single'
      : event.ctrlKey || event.metaKey
        ? 'toggle'
        : 'replace';
    const itemId = target.userData.id as string;
    const locked = target.userData.locked === true;
    const keepSelection = !locked && keepsSelectionOnPress(mode, itemId, handlersRef.current.selectedIds);
    if (!keepSelection) handlersRef.current.onItemSelect(itemId, mode);

    if (locked || mode === 'toggle' || handlersRef.current.selectOnly) return;

    // Arm a potential drag, but don't open the session yet: the drag only
    // begins once the pointer travels past the threshold (see onPointerMove).
    // The camera stays still from the press on: this listener runs before
    // OrbitControls' (capture phase), so with the controls off it never
    // takes the press, and the moves under the threshold can't orbit or
    // leave a damping glide running through the drag.
    controls.enabled = false;
    dragTarget = target;
    dragStarted = false;
    dragRevision = furnitureRevision();
    activePointerId = event.pointerId;
    downClientX = event.clientX;
    downClientY = event.clientY;
    lastClientX = event.clientX;
    lastClientY = event.clientY;
    dragThreshold = dragThresholdPx(event.pointerType);
    selectOnRelease = keepSelection;
    hold = pressHold(event.clientX, event.clientY, event.timeStamp);
    grabOffsetX = 0;
    grabOffsetZ = 0;
    // At the height the item stands: its storey's floor, or the ground under
    // a garden item on a slope (#665), so it stays under the pointer. Held
    // for the whole drag: a plane that followed the item would jump with it
    // where it crosses the footprint's edge and fling it away.
    grabPlaneY = target.position.y;
    dragPlane.constant = -grabPlaneY;
    if (raycaster.ray.intersectPlane(dragPlane, intersection)) {
      grabOffsetX = target.position.x - intersection.x;
      grabOffsetZ = target.position.z - intersection.z;
    }
  };

  let lastHoverId: string | null = null;
  const updateHover = (event: PointerEvent): void => {
    // No hover affordance while walkthrough owns the camera (see #67).
    if (handlersRef.current.walkthroughActive || handlersRef.current.orbitOnly) return;
    const hoverCallback = handlersRef.current.onItemHover;
    if (!hoverCallback) return;
    setPointerFromEvent(event);
    raycaster.setFromCamera(pointer, camera);
    const furniture = furnitureList();
    const hits = handlersRef.current.floorPickOnly ? [] : raycaster.intersectObjects(furniture, true);
    const target = pickFurniture(hits);
    const id = target ? (target.userData.id as string) : null;

    // Only notify on hover changes — a fresh payload per move would
    // re-render React for every pixel of travel. The tooltip anchors at the
    // point where the hover began.
    if (id === lastHoverId) return;
    lastHoverId = id;
    canvas.style.cursor = id ? 'pointer' : '';
    hoverCallback(id ? { id, clientX: event.clientX, clientY: event.clientY } : null);
  };

  const onPointerMove = (event: PointerEvent): void => {
    if (walkerPress && event.pointerId === walkerPress.pointerId && Math.hypot(event.clientX - walkerPress.x, event.clientY - walkerPress.y) > walkerPress.threshold) {
      walkerPress = null;
    }
    if (twist) {
      moveTwist(event);
      return;
    }
    if (event.pointerId === activePointerId) {
      lastClientX = event.clientX;
      lastClientY = event.clientY;
    }
    if (held) {
      if (event.pointerId !== activePointerId) return;
      if (!held.started) {
        const dx = event.clientX - downClientX;
        const dy = event.clientY - downClientY;
        if (dx * dx + dy * dy < dragThreshold * dragThreshold) return;
        held.started = true;
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Capture can throw if the pointer is already gone; safe to ignore.
        }
      }
      if (!pointerOnCanvas(canvas, event.clientX, event.clientY)) return;
      setPointerFromEvent(event);
      raycaster.setFromCamera(pointer, camera);
      const point = floorPoint();
      if (point) held.gesture.move(point.x, point.z, event.shiftKey);
      return;
    }
    if (!dragTarget) {
      // Hover + tooltip is a mouse/pen affordance only. Skipping it for touch
      // avoids per-frame React re-renders while a finger drags.
      if (event.pointerType !== 'touch') {
        updateHover(event);
      }
      if (handlersRef.current.onFloorPointerMove) {
        setPointerFromEvent(event);
        raycaster.setFromCamera(pointer, camera);
        dragPlane.constant = -(handlersRef.current.getDragPlaneY?.() ?? 0);
        if (raycaster.ray.intersectPlane(dragPlane, intersection)) {
          handlersRef.current.onFloorPointerMove(intersection.x, intersection.z);
        }
      }
      return;
    }

    // A drag is armed on this item but the session hasn't opened yet: wait for
    // the pointer to travel past the threshold before treating it as a drag.
    if (!dragStarted) {
      if (event.pointerId !== activePointerId) return;
      const dx = event.clientX - downClientX;
      const dy = event.clientY - downClientY;
      if (dx * dx + dy * dy < dragThreshold * dragThreshold) {
        hold = trackHold(hold, event.clientX, event.clientY, event.timeStamp);
        return;
      }
      beginDragSession(event);
    }

    // The furniture set can change under a live drag despite the keyboard
    // gate (#245): a cross-tab adopt, library load, or any other state-driven
    // update. A rebuild disposes the captured group and detaches it; a kept
    // group is re-placed at its stored position (#404). Either way the
    // release would commit stale in-flight positions over the fresh state —
    // abort the gesture; state is already authoritative.
    if (dragTarget.parent === null || furnitureRevision() !== dragRevision) {
      abortGesture(false, event.pointerId);
      return;
    }

    // Over the HUD (or off the canvas) the item holds its last place; a
    // release there undoes the drag (endGesture, #511).
    if (!pointerOnCanvas(canvas, event.clientX, event.clientY)) return;
    setPointerFromEvent(event);
    raycaster.setFromCamera(pointer, camera);
    // Where the item stood at the grab (#665).
    dragPlane.constant = -grabPlaneY;
    // A ray at or above the horizon misses the plane — hold the last frame.
    if (!raycaster.ray.intersectPlane(dragPlane, intersection)) return;

    const itemId = dragTarget.userData.id as string;
    const snapped = handlersRef.current.snapPosition(
      itemId,
      intersection.x + grabOffsetX,
      intersection.z + grabOffsetZ
    );

    dragTarget.position.x = snapped.x;
    dragTarget.position.z = snapped.z;
    markDirty();
    // The item is a shadow caster; recompute the static shadow map so its cast
    // shadow tracks the drag instead of freezing at the drag-start position.
    requestShadowUpdate?.();
    // The ray moved by the grab offset: where it meets a surface is where the
    // item's centre goes, as on the grab plane (#1115).
    const { origin, direction } = raycaster.ray;
    handlersRef.current.onItemDrag(itemId, snapped.x, snapped.z, {
      floorOnly: floorHold || event.altKey,
      ray: { origin: { x: origin.x + grabOffsetX, y: origin.y, z: origin.z + grabOffsetZ }, direction: { x: direction.x, y: direction.y, z: direction.z } },
      snap: (x, z) => handlersRef.current.snapPosition(itemId, x, z),
    });
  };

  // A drag aborted while its button is still down (`heldPointerId`) keeps
  // OrbitControls off until that pointer lifts: the controls saw the same
  // press and would turn the rest of the gesture into an orbit. The release
  // may land off the canvas once capture is gone, so listen on the document,
  // as OrbitControls does.
  const doc = canvas.ownerDocument;
  let heldPointerId: number | null = null;
  // An armed press that never became a drag gives the camera back, unless
  // walkthrough took it meanwhile (it re-enables orbit on exit).
  const handBackControls = (): void => {
    if (!handlersRef.current.walkthroughActive) controls.enabled = true;
  };
  const releaseHeldControls = (): void => {
    if (heldPointerId === null) return;
    heldPointerId = null;
    doc.removeEventListener('pointerup', onHeldPointerEnd);
    doc.removeEventListener('pointercancel', onHeldPointerEnd);
    // Walkthrough took the camera meanwhile; it re-enables orbit on exit.
    if (!handlersRef.current.walkthroughActive) controls.enabled = true;
  };
  function onHeldPointerEnd(event: PointerEvent): void {
    if (event.pointerId === heldPointerId) releaseHeldControls();
  }

  // Like endGesture, but for a gesture that died under us: no commit — the
  // React side is told to throw its session away instead. `restore` moves
  // the dragged groups back (a pointercancel); a rebuilt set needs nothing.
  // `heldPointer` is the pointer still pressed, when there is one.
  const abortGesture = (restore: boolean, heldPointer: number | null = null): void => {
    const target = dragTarget;
    const started = dragStarted;
    const gesture = held?.gesture;
    if (activePointerId !== null) {
      try {
        canvas.releasePointerCapture(activePointerId);
      } catch {
        // Ignore if capture was never held or already released.
      }
    }
    resetDragState();
    gesture?.end(false);
    if (started && heldPointer !== null) {
      heldPointerId = heldPointer;
      doc.addEventListener('pointerup', onHeldPointerEnd);
      doc.addEventListener('pointercancel', onHeldPointerEnd);
    } else {
      controls.enabled = true;
    }
    if (!target || !started) return;
    handlersRef.current.onItemDragCancel?.(target.userData.id as string, { restore });
    if (restore) {
      markDirty();
      requestShadowUpdate?.();
    }
  };

  /**
   * A second pointer went down while the first armed or drove an item drag:
   * a pinch that happened to start on furniture. Cancel the drag (the item
   * goes back, nothing is committed) and give the camera both pointers. The
   * controls never saw the first press (the press switched them off), so it
   * is replayed to them from where that finger is now; the second press then
   * reaches them as usual, after this capture-phase listener, and they start
   * a two-finger dolly/pan. A mouse has one pointer, so it never gets here.
   */
  const handOverToPinch = (second: PointerEvent): void => {
    const firstId = activePointerId;
    if (firstId === null) return;
    abortGesture(true);
    if (handlersRef.current.walkthroughActive) return;
    controls.enabled = true;
    replaying = true;
    try {
      canvas.dispatchEvent(
        new PointerEvent('pointerdown', {
          pointerId: firstId,
          pointerType: second.pointerType,
          isPrimary: true,
          clientX: lastClientX,
          clientY: lastClientY,
          button: 0,
          buttons: 1,
          bubbles: true,
          cancelable: true,
        })
      );
    } finally {
      replaying = false;
    }
  };

  /**
   * Two fingers on an item that can turn: hold them, undecided, until they
   * twist (the item turns in 15° steps) or pinch, spread or slide (the camera
   * gets both, as before). A drag the first finger had started goes back
   * first. False leaves the second finger to the pinch hand-over.
   */
  const startTwist = (second: PointerEvent): boolean => {
    if (held || !dragTarget || second.pointerType !== 'touch') return false;
    const itemId = dragTarget.userData.id as string;
    if (!handlersRef.current.onItemTwist || handlersRef.current.canTwistItem?.(itemId) !== true) return false;
    const firstId = activePointerId;
    if (firstId === null) return false;
    const first = { x: lastClientX, y: lastClientY };
    if (dragStarted) abortGesture(true);
    else resetDragState();
    controls.enabled = false;
    const at = { x: second.clientX, y: second.clientY };
    twist = { itemId, ids: [firstId, second.pointerId], start: [first, at], last: [first, at], turn: 0, steps: 0, decided: false, stepped: false };
    for (const id of twist.ids) {
      try {
        canvas.setPointerCapture(id);
      } catch {
        // Capture can throw if the pointer is already gone; safe to ignore.
      }
    }
    return true;
  };

  const moveTwist = (event: PointerEvent): void => {
    if (!twist) return;
    const index = twist.ids.indexOf(event.pointerId);
    if (index < 0) return;
    const now: [Point, Point] = [twist.last[0], twist.last[1]];
    now[index] = { x: event.clientX, y: event.clientY };
    twist.turn += twistAngle(twist.last, now);
    twist.last = now;
    if (!twist.decided) {
      const read = readTwoFingers(twist.start, now);
      if (read.kind === 'camera') {
        handTwistToCamera(event.pointerType);
        return;
      }
      if (read.kind !== 'twist') return;
      twist.decided = true;
      handlersRef.current.onItemTwistStart?.(twist.itemId);
    }
    // One step per call, so a fast flick still turns by whole steps in order.
    const steps = Math.round(twist.turn / TWIST_STEP);
    while (twist.steps !== steps) {
      const direction = Math.sign(steps - twist.steps);
      twist.steps += direction;
      // A clockwise turn on screen is clockwise seen from above: negative about +Y.
      handlersRef.current.onItemTwist?.(twist.itemId, -direction * TWIST_STEP, !twist.stepped);
      twist.stepped = true;
    }
  };

  /**
   * Let go of both fingers. One may still be down: the controls never saw
   * its press, so its later moves don't orbit.
   */
  const endTwist = (): void => {
    if (!twist) return;
    if (twist.decided) handlersRef.current.onItemTwistEnd?.(twist.itemId, twist.steps !== 0);
    for (const id of twist.ids) {
      try {
        canvas.releasePointerCapture(id);
      } catch {
        // Ignore if capture was never held or already released.
      }
    }
    twist = null;
    handBackControls();
  };

  /**
   * The two fingers pinched or slid before they turned: the camera's gesture
   * after all. Both presses are replayed to the controls from where the
   * fingers are now, as handOverToPinch does for the first.
   */
  const handTwistToCamera = (pointerType: string): void => {
    if (!twist) return;
    const { ids, last } = twist;
    endTwist();
    if (handlersRef.current.walkthroughActive) return;
    controls.enabled = true;
    replaying = true;
    try {
      ids.forEach((pointerId, index) => {
        canvas.dispatchEvent(
          new PointerEvent('pointerdown', {
            pointerId,
            pointerType,
            isPrimary: index === 0,
            clientX: last[index]!.x,
            clientY: last[index]!.y,
            button: 0,
            buttons: 1,
            bubbles: true,
            cancelable: true,
          })
        );
      });
    } finally {
      replaying = false;
    }
  };

  const endGesture = (event: PointerEvent): void => {
    if (twist) {
      // Either finger up ends the twist; its steps are already in.
      if (twist.ids.includes(event.pointerId)) endTwist();
      return;
    }
    if (event.pointerId !== activePointerId && activePointerId !== null) return;
    if (held) {
      const { gesture, started: moved } = held;
      const onScene = pointerOnCanvas(canvas, event.clientX, event.clientY);
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore if capture was never held or already released.
      }
      resetDragState();
      handBackControls();
      gesture.end(moved && onScene, !moved);
      return;
    }
    // The furniture effect ran between the last move and the release: the
    // same stale-commit hazard as in onPointerMove, so abort, don't commit.
    if (dragStarted && dragTarget && (dragTarget.parent === null || furnitureRevision() !== dragRevision)) {
      abortGesture(false);
      return;
    }
    // Released over the HUD or off the canvas: the drop has no place on the
    // floor, so the drag is undone, not committed (#511).
    if (dragStarted && dragTarget && !pointerOnCanvas(canvas, event.clientX, event.clientY)) {
      abortGesture(true);
      return;
    }
    const started = dragStarted;
    const target = dragTarget;
    if (activePointerId !== null) {
      try {
        canvas.releasePointerCapture(activePointerId);
      } catch {
        // Ignore if capture was never held or already released.
      }
    }
    const narrow = selectOnRelease;
    resetDragState();
    if (!target) return;
    // A pointerup that never crossed the drag threshold was a select-only
    // click: no session was opened, so there is nothing to end (see #65).
    // A press that kept a multi-selection selects the item now (#291).
    if (!started) {
      handBackControls();
      if (narrow) handlersRef.current.onItemSelect(target.userData.id as string, 'replace');
      return;
    }
    controls.enabled = true;
    handlersRef.current.onItemDragEnd?.(target.userData.id as string);
  };

  const onPointerUp = (event: PointerEvent): void => {
    const tap = walkerPress && event.pointerId === walkerPress.pointerId ? walkerPress : null;
    walkerPress = null;
    if (tap) handlersRef.current.onWalkerTap?.(tap.id, { x: event.clientX, y: event.clientY });
    endGesture(event);
  };

  // The browser took the pointer (OS gesture, palm rejection, a system
  // dialog): undo the drag rather than commit and lock it (#292).
  const onPointerCancel = (event: PointerEvent): void => {
    walkerPress = null;
    if (twist) {
      if (twist.ids.includes(event.pointerId)) endTwist();
      return;
    }
    if (activePointerId === null || event.pointerId !== activePointerId) return;
    abortGesture(true);
  };

  const onPointerLeave = (event: PointerEvent): void => {
    walkerPress = null;
    // Hover teardown is a mouse affordance; touch never sets hover state.
    if (event.pointerType !== 'touch') {
      handlersRef.current.onItemHover?.(null);
      lastHoverId = null;
      canvas.style.cursor = '';
    }
    handlersRef.current.onFloorPointerLeave?.();
    // If a real drag is under way we keep it alive: pointer capture routes the
    // remaining move/up events back to us even outside the canvas. Only a
    // still-armed (not yet started) drag is abandoned here.
    if (dragTarget && !dragStarted) {
      resetDragState();
      handBackControls();
    }
    if (held && !held.started) abortGesture(false);
  };

  // Capture phase: at the canvas itself, capture listeners run before
  // OrbitControls' (bubble) pointerdown, so a press on an item can switch
  // the controls off before they see it.
  // A pointerup the page never sees (the window lost focus mid-gesture) must
  // not leave a wall held or an item stuck to the pointer. Called off, as on
  // the plan; a moved item goes back, as a release over the HUD does (#779).
  const onWindowBlur = (): void => {
    if (twist) endTwist();
    else if (held) abortGesture(false);
    else if (dragTarget) abortGesture(dragStarted);
  };
  doc.defaultView?.addEventListener('blur', onWindowBlur);

  canvas.addEventListener('pointerdown', onPointerDown, true);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerleave', onPointerLeave);

  return () => {
    endTwist();
    releaseHeldControls();
    doc.defaultView?.removeEventListener('blur', onWindowBlur);
    canvas.removeEventListener('pointerdown', onPointerDown, true);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerCancel);
    canvas.removeEventListener('pointerleave', onPointerLeave);
  };
}

/**
 * The item under the pointer: the nearest one drawn. A door or window hidden
 * with its wall stays selectable, but only when nothing drawn lies along the
 * ray, so it can't block what is behind it (#659).
 */
/** What hides a walker from a tap: walls, porch boxes, the roof and dormers, ceilings, floors. */
const WALKER_OCCLUDERS: ReadonlySet<string> = new Set(['wall', 'interior-wall', 'roof', 'attic-ceiling', 'walkthrough-ceiling', 'floor']);

/** Drawn: it and every parent visible (a hidden roof group hides its meshes). */
function drawn(node: ThreeNS.Object3D | null): boolean {
  for (let current = node; current; current = current.parent) if (!current.visible) return false;
  return true;
}

export function pickFurniture(hits: ReadonlyArray<{ object: ThreeNS.Object3D }>): ThreeNS.Object3D | null {
  let hidden: ThreeNS.Object3D | null = null;
  for (const hit of hits) {
    const root = ascendToFurniture(hit.object);
    if (root?.visible) return root;
    hidden ??= root;
  }
  return hidden;
}

function ascendToFurniture(node: ThreeNS.Object3D | undefined): ThreeNS.Object3D | null {
  let current: ThreeNS.Object3D | null = node ?? null;
  while (current && current.userData?.type !== 'furniture') {
    current = current.parent;
  }
  return current && current.userData?.type === 'furniture' ? current : null;
}
