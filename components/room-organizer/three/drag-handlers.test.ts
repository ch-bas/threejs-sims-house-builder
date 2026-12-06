// @vitest-environment jsdom
import * as THREE from 'three';
import { OrbitControls as RealOrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FURNITURE_REVISION_KEY, TWIST_STEP, attachDragHandlers, dragThresholdPx, keepsSelectionOnPress, pickFurniture, pointerOnCanvas, readTwoFingers, twistAngle, type SceneEventHandlers } from './drag-handlers';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const SIZE = 200;

function pointer(type: string, clientX: number, clientY: number, init: { pointerType?: string; ctrlKey?: boolean } = {}): MouseEvent {
  const event = new MouseEvent(type, { clientX, clientY, button: 0, bubbles: true, ctrlKey: init.ctrlKey ?? false });
  Object.defineProperty(event, 'pointerId', { value: 1 });
  Object.defineProperty(event, 'pointerType', { value: init.pointerType ?? 'mouse' });
  return event;
}

/** A top-down camera over two 1 m boxes: 'a' at the origin, 'b' at x = 2. */
function setup(selected: string[], { realControls = false }: { realControls?: boolean } = {}) {
  const canvas = document.createElement('canvas');
  document.body.appendChild(canvas);
  // jsdom has no pointer capture; OrbitControls calls it on every press.
  canvas.setPointerCapture = () => undefined;
  canvas.releasePointerCapture = () => undefined;
  // OrbitControls scales rotation by the element's height (0 in jsdom).
  Object.defineProperty(canvas, 'clientWidth', { value: SIZE });
  Object.defineProperty(canvas, 'clientHeight', { value: SIZE });
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: SIZE, height: SIZE, right: SIZE, bottom: SIZE, x: 0, y: 0, toJSON: () => ({}) });
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  // OrbitControls can't orbit a camera that looks straight down its up axis.
  camera.position.set(0, 10, realControls ? 0.5 : 0);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const scene = new THREE.Scene();
  const groups = new Map<string, THREE.Group>();
  for (const [id, x] of [['a', 0], ['b', 2]] as const) {
    const group = new THREE.Group();
    group.userData = { type: 'furniture', id };
    group.position.set(x, 0, 0);
    group.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 1)));
    scene.add(group);
    groups.set(id, group);
  }
  scene.updateMatrixWorld(true);
  const handlers: SceneEventHandlers = {
    selectedIds: new Set(selected),
    onItemSelect: vi.fn(),
    onItemDragStart: vi.fn(),
    onItemDrag: vi.fn(),
    onItemDragEnd: vi.fn(),
    onItemDragCancel: vi.fn(),
    snapPosition: (_id, x, z) => ({ x, z }),
  };
  // Registered before the drag handlers, as in use-three-scene, so its own
  // pointerdown sees the press first.
  const controls = realControls
    ? new RealOrbitControls(camera, canvas)
    : ({ enabled: true } as unknown as OrbitControls);
  const detachHandlers = attachDragHandlers({
    THREE,
    canvas,
    camera,
    scene,
    controls,
    markDirty: vi.fn(),
    handlersRef: { current: handlers },
  });
  const detach = (): void => {
    detachHandlers();
    if (controls instanceof RealOrbitControls) controls.dispose();
    canvas.remove();
  };
  // World floor point under a client position, for checking the grab offset.
  const raycaster = new THREE.Raycaster();
  const worldAt = (clientX: number, clientY: number): THREE.Vector3 => {
    raycaster.setFromCamera(new THREE.Vector2((clientX / SIZE) * 2 - 1, -(clientY / SIZE) * 2 + 1), camera);
    const hit = new THREE.Vector3();
    raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit);
    return hit;
  };
  return { canvas, camera, scene, handlers, groups, controls, detach, worldAt };
}

describe('drag-handlers selection on press (#291)', () => {
  let detach: (() => void) | null = null;
  afterEach(() => detach?.());

  it('keepsSelectionOnPress only for a plain press on a multi-selection member', () => {
    const both = new Set(['a', 'b']);
    expect(keepsSelectionOnPress('replace', 'a', both)).toBe(true);
    expect(keepsSelectionOnPress('replace', 'c', both)).toBe(false);
    expect(keepsSelectionOnPress('toggle', 'a', both)).toBe(false);
    expect(keepsSelectionOnPress('single', 'a', both)).toBe(false);
    expect(keepsSelectionOnPress('replace', 'a', new Set(['a']))).toBe(false);
    expect(keepsSelectionOnPress('replace', 'a', undefined)).toBe(false);
  });

  it('a press on a selected member keeps the multi-selection and arms a group drag', () => {
    const t = setup(['a', 'b']);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    expect(t.handlers.onItemSelect).not.toHaveBeenCalled();
    t.canvas.dispatchEvent(pointer('pointermove', 120, 100));
    expect(t.handlers.onItemDragStart).toHaveBeenCalledWith('a');
    t.canvas.dispatchEvent(pointer('pointerup', 120, 100));
    expect(t.handlers.onItemDragEnd).toHaveBeenCalledWith('a');
    // The drag never collapsed the selection.
    expect(t.handlers.onItemSelect).not.toHaveBeenCalled();
  });

  it('a click without movement on a selected member narrows on release', () => {
    const t = setup(['a', 'b']);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointerup', 101, 100));
    expect(t.handlers.onItemSelect).toHaveBeenCalledWith('a', 'replace');
    expect(t.handlers.onItemDragStart).not.toHaveBeenCalled();
  });

  it('an unselected item still selects on press', () => {
    const t = setup(['b']);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    expect(t.handlers.onItemSelect).toHaveBeenCalledWith('a', 'replace');
    t.canvas.dispatchEvent(pointer('pointerup', 100, 100));
    expect(t.handlers.onItemSelect).toHaveBeenCalledTimes(1);
  });
});

describe('drag-handlers in EXPLORE (#722)', () => {
  let detach: (() => void) | null = null;
  afterEach(() => detach?.());

  it('a press selects and a drag moves nothing', () => {
    const t = setup([]);
    detach = t.detach;
    t.handlers.selectOnly = true;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    expect(t.handlers.onItemSelect).toHaveBeenCalledWith('a', 'replace');
    t.canvas.dispatchEvent(pointer('pointermove', 140, 100));
    t.canvas.dispatchEvent(pointer('pointerup', 140, 100));
    expect(t.handlers.onItemDragStart).not.toHaveBeenCalled();
    expect(t.handlers.onItemDrag).not.toHaveBeenCalled();
    expect(t.handlers.onItemDragEnd).not.toHaveBeenCalled();
    expect(t.groups.get('a')!.position.x).toBe(0);
    // The camera is left to orbit.
    expect(t.controls.enabled).toBe(true);
  });
});

describe('drag-handlers cancel, grab offset and touch threshold (#292)', () => {
  let detach: (() => void) | null = null;
  afterEach(() => detach?.());

  it('pointercancel aborts with restore instead of committing', () => {
    const t = setup([]);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 130, 100));
    t.canvas.dispatchEvent(pointer('pointercancel', 130, 100));
    expect(t.handlers.onItemDragCancel).toHaveBeenCalledWith('a', { restore: true });
    expect(t.handlers.onItemDragEnd).not.toHaveBeenCalled();
    expect(t.controls.enabled).toBe(true);
    // A later pointerup is a no-op.
    t.canvas.dispatchEvent(pointer('pointerup', 130, 100));
    expect(t.handlers.onItemDragEnd).not.toHaveBeenCalled();
  });

  it('pointercancel before the threshold neither selects nor drags', () => {
    const t = setup(['a', 'b']);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointercancel', 100, 100));
    expect(t.handlers.onItemSelect).not.toHaveBeenCalled();
    expect(t.handlers.onItemDragCancel).not.toHaveBeenCalled();
  });

  it('keeps the grab offset: the item moves by the pointer delta, not to the pointer', () => {
    const t = setup([]);
    detach = t.detach;
    // Press near the box's corner, well off its centre.
    const down = t.worldAt(108, 108);
    expect(Math.abs(down.x)).toBeGreaterThan(0.2);
    t.canvas.dispatchEvent(pointer('pointerdown', 108, 108));
    t.canvas.dispatchEvent(pointer('pointermove', 140, 108));
    const moved = t.worldAt(140, 108);
    const group = t.groups.get('a')!;
    expect(group.position.x).toBeCloseTo(moved.x - down.x, 6);
    expect(group.position.z).toBeCloseTo(moved.z - down.z, 6);
    expect(t.handlers.onItemDrag).toHaveBeenLastCalledWith('a', group.position.x, group.position.z, expect.objectContaining({ floorOnly: false }));
  });

  it('touch needs a wider radius than the mouse before a drag starts', () => {
    expect(dragThresholdPx('touch')).toBeGreaterThan(dragThresholdPx('mouse'));
    const t = setup([]);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100, { pointerType: 'touch' }));
    t.canvas.dispatchEvent(pointer('pointermove', 106, 100, { pointerType: 'touch' }));
    expect(t.handlers.onItemDragStart).not.toHaveBeenCalled();
    t.canvas.dispatchEvent(pointer('pointerup', 106, 100, { pointerType: 'touch' }));
    expect(t.handlers.onItemDragEnd).not.toHaveBeenCalled();

    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 106, 100));
    expect(t.handlers.onItemDragStart).toHaveBeenCalledTimes(1);
  });
});

describe('drag-handlers under a furniture update (#245, #404)', () => {
  let detach: (() => void) | null = null;
  afterEach(() => detach?.());

  it('aborts without committing when the furniture effect ran mid-drag, even though the group was kept', () => {
    const t = setup([]);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 130, 100));
    expect(t.handlers.onItemDragStart).toHaveBeenCalledWith('a');
    const group = t.groups.get('a')!;
    const x = group.position.x;

    // The effect kept the group (still parented) but re-placed it from state.
    t.scene.userData[FURNITURE_REVISION_KEY] = ((t.scene.userData[FURNITURE_REVISION_KEY] as number | undefined) ?? 0) + 1;
    t.canvas.dispatchEvent(pointer('pointermove', 150, 100));
    expect(t.handlers.onItemDragCancel).toHaveBeenCalledWith('a', { restore: false });
    expect(group.position.x).toBe(x);
    t.canvas.dispatchEvent(pointer('pointerup', 150, 100));
    expect(t.handlers.onItemDragEnd).not.toHaveBeenCalled();
  });
});

describe('drag-handlers release after a furniture update (#404)', () => {
  let detach: (() => void) | null = null;
  afterEach(() => detach?.());

  it('a release after the furniture effect ran aborts instead of committing', () => {
    const t = setup([]);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 130, 100));
    t.scene.userData[FURNITURE_REVISION_KEY] = ((t.scene.userData[FURNITURE_REVISION_KEY] as number | undefined) ?? 0) + 1;
    t.canvas.dispatchEvent(pointer('pointerup', 130, 100));
    expect(t.handlers.onItemDragEnd).not.toHaveBeenCalled();
    expect(t.handlers.onItemDragCancel).toHaveBeenCalledWith('a', { restore: false });
    expect(t.controls.enabled).toBe(true);
  });

  it('a plain click after the furniture effect ran still selects', () => {
    const t = setup(['a', 'b']);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.scene.userData[FURNITURE_REVISION_KEY] = ((t.scene.userData[FURNITURE_REVISION_KEY] as number | undefined) ?? 0) + 1;
    t.canvas.dispatchEvent(pointer('pointerup', 100, 100));
    expect(t.handlers.onItemSelect).toHaveBeenCalledWith('a', 'replace');
    expect(t.handlers.onItemDragCancel).not.toHaveBeenCalled();
  });
});

describe('drag-handlers keep the camera still after an abort mid-press', () => {
  let detach: (() => void) | null = null;
  afterEach(() => detach?.());

  const bumpRevision = (scene: THREE.Scene): void => {
    scene.userData[FURNITURE_REVISION_KEY] = ((scene.userData[FURNITURE_REVISION_KEY] as number | undefined) ?? 0) + 1;
  };

  it('controls stay disabled until the held button is released', () => {
    const t = setup([]);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 130, 100));
    bumpRevision(t.scene);
    t.canvas.dispatchEvent(pointer('pointermove', 150, 100));
    expect(t.handlers.onItemDragCancel).toHaveBeenCalledWith('a', { restore: false });
    expect(t.controls.enabled).toBe(false);
    t.canvas.dispatchEvent(pointer('pointermove', 170, 100));
    expect(t.controls.enabled).toBe(false);
    // Released off the canvas: the document still hears it.
    document.dispatchEvent(pointer('pointerup', 300, 100));
    expect(t.controls.enabled).toBe(true);
  });

  it('leaves the controls off when walkthrough started during the hold', () => {
    const t = setup([]);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 130, 100));
    bumpRevision(t.scene);
    t.canvas.dispatchEvent(pointer('pointermove', 150, 100));
    t.handlers.walkthroughActive = true;
    document.dispatchEvent(pointer('pointerup', 150, 100));
    expect(t.controls.enabled).toBe(false);
  });

  it('a pointercancel after the abort also hands the camera back', () => {
    const t = setup([]);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 130, 100));
    bumpRevision(t.scene);
    t.canvas.dispatchEvent(pointer('pointermove', 150, 100));
    t.canvas.dispatchEvent(pointer('pointercancel', 150, 100));
    expect(t.controls.enabled).toBe(true);
  });

  it('detaching mid-hold leaves the controls usable', () => {
    const t = setup([]);
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 130, 100));
    bumpRevision(t.scene);
    t.canvas.dispatchEvent(pointer('pointermove', 150, 100));
    t.detach();
    expect(t.controls.enabled).toBe(true);
  });

  it('the rest of an aborted drag does not orbit a real OrbitControls camera', () => {
    const t = setup([], { realControls: true });
    detach = t.detach;
    const controls = t.controls as RealOrbitControls;
    controls.update();
    const start = t.camera.position.clone();
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 130, 100));
    expect(t.handlers.onItemDragStart).toHaveBeenCalledWith('a');
    bumpRevision(t.scene);
    t.canvas.dispatchEvent(pointer('pointermove', 150, 100));
    expect(t.handlers.onItemDragCancel).toHaveBeenCalled();
    for (let x = 160; x <= 260; x += 20) t.canvas.dispatchEvent(pointer('pointermove', x, 140));
    controls.update();
    expect(t.camera.position.distanceTo(start)).toBeLessThan(1e-9);
    document.dispatchEvent(pointer('pointerup', 260, 140));

    // The next plain press on empty floor orbits as usual.
    t.canvas.dispatchEvent(pointer('pointerdown', 10, 10));
    for (let x = 20; x <= 120; x += 20) t.canvas.dispatchEvent(pointer('pointermove', x, 10));
    controls.update();
    expect(t.camera.position.distanceTo(start)).toBeGreaterThan(0.1);
    document.dispatchEvent(pointer('pointerup', 120, 10));
  });
});

describe('drag-handlers keep OrbitControls off a press on an item', () => {
  let detach: (() => void) | null = null;
  afterEach(() => detach?.());

  it('the moves under the drag threshold and the drag itself never orbit, even with damping', () => {
    const t = setup([], { realControls: true });
    detach = t.detach;
    const controls = t.controls as RealOrbitControls;
    controls.enableDamping = true;
    controls.update();
    const start = t.camera.position.clone();
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100, { pointerType: 'touch' }));
    expect(controls.enabled).toBe(false);
    // Under the touch threshold: on its own this used to orbit, and the
    // damping glide then kept turning the camera through the drag.
    t.canvas.dispatchEvent(pointer('pointermove', 104, 102, { pointerType: 'touch' }));
    t.canvas.dispatchEvent(pointer('pointermove', 107, 104, { pointerType: 'touch' }));
    expect(t.handlers.onItemDragStart).not.toHaveBeenCalled();
    for (let x = 115; x <= 175; x += 15) t.canvas.dispatchEvent(pointer('pointermove', x, 110, { pointerType: 'touch' }));
    expect(t.handlers.onItemDragStart).toHaveBeenCalledWith('a');
    for (let i = 0; i < 30; i++) controls.update();
    expect(t.camera.position.distanceTo(start)).toBeLessThan(1e-9);
    t.canvas.dispatchEvent(pointer('pointerup', 175, 110, { pointerType: 'touch' }));
    expect(controls.enabled).toBe(true);
    for (let i = 0; i < 30; i++) controls.update();
    expect(t.camera.position.distanceTo(start)).toBeLessThan(1e-9);
  });

  it('a tap on an item hands the camera back on release', () => {
    const t = setup([]);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    expect(t.controls.enabled).toBe(false);
    t.canvas.dispatchEvent(pointer('pointerup', 100, 100));
    expect(t.handlers.onItemSelect).toHaveBeenCalledWith('a', 'replace');
    expect(t.controls.enabled).toBe(true);
  });

  it('an armed press that leaves the canvas hands the camera back', () => {
    const t = setup([]);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointerleave', 100, 100));
    expect(t.controls.enabled).toBe(true);
  });

  it('a press on empty floor still orbits', () => {
    const t = setup([], { realControls: true });
    detach = t.detach;
    const controls = t.controls as RealOrbitControls;
    controls.update();
    const start = t.camera.position.clone();
    t.canvas.dispatchEvent(pointer('pointerdown', 10, 10));
    expect(controls.enabled).toBe(true);
    for (let x = 20; x <= 120; x += 20) t.canvas.dispatchEvent(pointer('pointermove', x, 10));
    controls.update();
    expect(t.camera.position.distanceTo(start)).toBeGreaterThan(0.1);
    document.dispatchEvent(pointer('pointerup', 120, 10));
  });
});

describe('drag-handlers release over the HUD (#511)', () => {
  let detach: (() => void) | null = null;
  afterEach(() => {
    detach?.();
    delete (document as { elementFromPoint?: unknown }).elementFromPoint;
  });

  /** A HUD panel over the canvas's right half (x ≥ 150). */
  const hudOverRightHalf = (canvas: HTMLCanvasElement): void => {
    const hud = document.createElement('div');
    (document as { elementFromPoint?: unknown }).elementFromPoint = (x: number) => (x >= 150 ? hud : canvas);
  };

  it('pointerOnCanvas is false over a panel and off the canvas', () => {
    const t = setup([]);
    detach = t.detach;
    hudOverRightHalf(t.canvas);
    expect(pointerOnCanvas(t.canvas, 100, 100)).toBe(true);
    expect(pointerOnCanvas(t.canvas, 170, 100)).toBe(false);
    expect(pointerOnCanvas(t.canvas, 100, 260)).toBe(false);
    expect(pointerOnCanvas(t.canvas, -5, 100)).toBe(false);
  });

  it('holds the item while the pointer is over a panel, and a release there undoes the drag', () => {
    const t = setup([]);
    detach = t.detach;
    hudOverRightHalf(t.canvas);
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 130, 100));
    const group = t.groups.get('a')!;
    const held = group.position.clone();
    expect(held.x).toBeGreaterThan(0.1);
    // Onto the panel, then below the canvas: the item stays put.
    t.canvas.dispatchEvent(pointer('pointermove', 170, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 120, 400));
    expect(group.position.distanceTo(held)).toBe(0);
    expect(t.handlers.onItemDrag).toHaveBeenCalledTimes(1);
    expect(t.handlers.onItemDrag).toHaveBeenLastCalledWith('a', held.x, held.z, expect.objectContaining({ floorOnly: false }));
    t.canvas.dispatchEvent(pointer('pointerup', 170, 100));
    // Nothing is committed: the session is discarded and the group goes back.
    expect(t.handlers.onItemDragEnd).not.toHaveBeenCalled();
    expect(t.handlers.onItemDragCancel).toHaveBeenCalledWith('a', { restore: true });
    expect(t.controls.enabled).toBe(true);
  });

  it('a release off the canvas undoes the drag too', () => {
    const t = setup([]);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 130, 100));
    t.canvas.dispatchEvent(pointer('pointerup', 130, 260));
    expect(t.handlers.onItemDragEnd).not.toHaveBeenCalled();
    expect(t.handlers.onItemDragCancel).toHaveBeenCalledWith('a', { restore: true });
  });

  it('a lost window focus undoes a live drag, as a release over the HUD does (#779)', () => {
    const t = setup([]);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 130, 100));
    expect(t.handlers.onItemDragStart).toHaveBeenCalledWith('a');
    window.dispatchEvent(new Event('blur'));
    expect(t.handlers.onItemDragCancel).toHaveBeenCalledWith('a', { restore: true });
    expect(t.controls.enabled).toBe(true);
    // Coming back, the pointer no longer carries the item, and a late
    // release commits nothing.
    t.canvas.dispatchEvent(pointer('pointermove', 150, 120));
    t.canvas.dispatchEvent(pointer('pointerup', 150, 120));
    expect(t.handlers.onItemDrag).toHaveBeenCalledTimes(1);
    expect(t.handlers.onItemDragEnd).not.toHaveBeenCalled();
  });

  it('a lost window focus disarms a press that never became a drag (#779)', () => {
    const t = setup([]);
    detach = t.detach;
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    expect(t.controls.enabled).toBe(false);
    window.dispatchEvent(new Event('blur'));
    expect(t.controls.enabled).toBe(true);
    t.canvas.dispatchEvent(pointer('pointermove', 140, 100));
    expect(t.handlers.onItemDragStart).not.toHaveBeenCalled();
    expect(t.handlers.onItemDragCancel).not.toHaveBeenCalled();
  });

  it('follows the pointer again once it is back on the canvas', () => {
    const t = setup([]);
    detach = t.detach;
    hudOverRightHalf(t.canvas);
    t.canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 130, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 170, 100));
    t.canvas.dispatchEvent(pointer('pointermove', 90, 120));
    expect(t.handlers.onItemDrag).toHaveBeenCalledTimes(2);
    // Released back on the scene: an ordinary commit.
    t.canvas.dispatchEvent(pointer('pointerup', 90, 120));
    expect(t.handlers.onItemDragEnd).toHaveBeenCalledWith('a');
    expect(t.handlers.onItemDragCancel).not.toHaveBeenCalled();
  });
});

/** A touch pointer event with its own id (the helper above is always pointer 1). */
function touch(type: string, clientX: number, clientY: number, pointerId: number): PointerEvent {
  return new PointerEvent(type, {
    clientX,
    clientY,
    pointerId,
    pointerType: 'touch',
    isPrimary: pointerId === 1,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    bubbles: true,
  });
}

describe('drag-handlers hand a pinch that starts on an item to the camera', () => {
  let detach: (() => void) | null = null;
  afterEach(() => detach?.());

  const pinchOut = (t: ReturnType<typeof setup>, a: [number, number], b: [number, number]): void => {
    for (let i = 1; i <= 6; i++) {
      t.canvas.dispatchEvent(touch('pointermove', a[0] - i * 6, a[1] - i * 6, 1));
      t.canvas.dispatchEvent(touch('pointermove', b[0] + i * 6, b[1] + i * 6, 2));
    }
  };

  for (const started of [false, true]) {
    it(`${started ? 'a live' : 'an armed'} drag is cancelled and the two fingers zoom`, () => {
      const t = setup([], { realControls: true });
      detach = t.detach;
      const controls = t.controls as RealOrbitControls;
      controls.update();
      const start = t.camera.position.clone();
      const group = t.groups.get('a')!;
      t.canvas.dispatchEvent(touch('pointerdown', 100, 100, 1));
      expect(controls.enabled).toBe(false);
      if (started) {
        t.canvas.dispatchEvent(touch('pointermove', 120, 100, 1));
        expect(t.handlers.onItemDragStart).toHaveBeenCalledWith('a');
        expect(group.position.x).not.toBe(0);
      }
      t.canvas.dispatchEvent(touch('pointerdown', 140, 140, 2));
      expect(controls.enabled).toBe(true);
      if (started) {
        expect(t.handlers.onItemDragCancel).toHaveBeenCalledWith('a', { restore: true });
      } else {
        expect(t.handlers.onItemDragCancel).not.toHaveBeenCalled();
      }
      pinchOut(t, started ? [120, 100] : [100, 100], [140, 140]);
      controls.update();
      // Spreading the fingers dollied the camera in, towards the target.
      expect(t.camera.position.length()).toBeLessThan(start.length() - 0.1);
      // The drag never moved the item again and nothing was committed.
      t.canvas.dispatchEvent(touch('pointerup', 80, 80, 1));
      t.canvas.dispatchEvent(touch('pointerup', 180, 180, 2));
      expect(t.handlers.onItemDrag).toHaveBeenCalledTimes(started ? 1 : 0);
      expect(t.handlers.onItemDragEnd).not.toHaveBeenCalled();
      expect(controls.enabled).toBe(true);
    });
  }

  it('a second finger landing on an item during a pinch neither selects nor arms a drag', () => {
    const t = setup([], { realControls: true });
    detach = t.detach;
    const controls = t.controls as RealOrbitControls;
    t.canvas.dispatchEvent(touch('pointerdown', 10, 10, 1));
    t.canvas.dispatchEvent(touch('pointerdown', 100, 100, 2));
    expect(t.handlers.onItemSelect).not.toHaveBeenCalled();
    expect(controls.enabled).toBe(true);
    t.canvas.dispatchEvent(touch('pointerup', 10, 10, 1));
    t.canvas.dispatchEvent(touch('pointerup', 100, 100, 2));
  });
});

describe('readTwoFingers (#689)', () => {
  const at = (x: number, y: number) => ({ x, y });
  const around = (degrees: number, r = 40) => at(100 + r * Math.cos((degrees * Math.PI) / 180), 100 + r * Math.sin((degrees * Math.PI) / 180));

  it('a turn past 10° is a twist, clockwise on screen positive', () => {
    expect(readTwoFingers([at(100, 100), around(0)], [at(100, 100), around(5)]).kind).toBe('undecided');
    const read = readTwoFingers([at(100, 100), around(0)], [at(100, 100), around(12)]);
    expect(read.kind).toBe('twist');
    expect(read.angle).toBeCloseTo((12 * Math.PI) / 180);
    expect(readTwoFingers([at(100, 100), around(0)], [at(100, 100), around(-12)]).angle).toBeLessThan(0);
  });

  it('a spread, a pinch or a slide before any turn is the camera', () => {
    expect(readTwoFingers([at(100, 100), around(0)], [at(100, 100), around(0, 48)]).kind).toBe('camera');
    // A zoom whose fingers drift round by 12°: still the camera's.
    expect(readTwoFingers([at(100, 100), around(0)], [at(100, 100), around(12, 50)]).kind).toBe('camera');
    expect(readTwoFingers([at(100, 100), around(0)], [at(100, 100), around(12, 44)]).kind).toBe('camera');
    // A twist with a little span wobble stays a twist.
    expect(readTwoFingers([at(100, 100), around(0)], [at(100, 100), around(12, 41)]).kind).toBe('twist');
    expect(readTwoFingers([at(100, 100), around(0)], [at(100, 100), around(0, 32)]).kind).toBe('camera');
    expect(readTwoFingers([at(100, 100), around(0)], [at(100, 130), at(140, 130)]).kind).toBe('camera');
  });

  it('twistAngle wraps across the ±π seam', () => {
    expect(twistAngle([at(0, 0), at(-10, 1)], [at(0, 0), at(-10, -1)])).toBeCloseTo(2 * Math.atan2(1, 10));
  });
});

describe('drag-handlers turn an item under a two-finger twist (#689)', () => {
  let detach: (() => void) | null = null;
  afterEach(() => detach?.());

  /** Finger 2 at `degrees` around finger 1 at the item's centre (100, 100). */
  const second = (type: string, degrees: number, r = 40): PointerEvent =>
    touch(type, 100 + r * Math.cos((degrees * Math.PI) / 180), 100 + r * Math.sin((degrees * Math.PI) / 180), 2);

  const twistable = (canTwist = true) => {
    const t = setup([], { realControls: true });
    detach = t.detach;
    t.handlers.canTwistItem = vi.fn(() => canTwist);
    t.handlers.onItemTwist = vi.fn();
    t.handlers.onItemTwistStart = vi.fn();
    t.handlers.onItemTwistEnd = vi.fn();
    (t.controls as RealOrbitControls).update();
    return { ...t, start: t.camera.position.clone() };
  };
  const turned = (t: ReturnType<typeof twistable>): number =>
    vi.mocked(t.handlers.onItemTwist!).mock.calls.reduce((sum, [, radians]) => sum + radians, 0);

  it('turns in 15° steps, clockwise on screen being clockwise from above, and leaves the camera still', () => {
    const t = twistable();
    t.canvas.dispatchEvent(touch('pointerdown', 100, 100, 1));
    t.canvas.dispatchEvent(second('pointerdown', 0));
    expect(t.handlers.canTwistItem).toHaveBeenCalledWith('a');
    for (let degrees = 4; degrees <= 40; degrees += 4) t.canvas.dispatchEvent(second('pointermove', degrees));
    // 40° is nearest three steps.
    expect(turned(t)).toBeCloseTo(-3 * TWIST_STEP);
    for (const [, radians] of vi.mocked(t.handlers.onItemTwist!).mock.calls) expect(Math.abs(radians)).toBeCloseTo(TWIST_STEP);
    // One gesture: started once, before the first step, whose cue is the only one.
    expect(t.handlers.onItemTwistStart).toHaveBeenCalledTimes(1);
    expect(vi.mocked(t.handlers.onItemTwistStart!).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(t.handlers.onItemTwist!).mock.invocationCallOrder[0]!
    );
    expect(vi.mocked(t.handlers.onItemTwist!).mock.calls.map(([, , first]) => first)).toEqual([true, false, false]);
    // Back the other way past the start.
    for (let degrees = 36; degrees >= -20; degrees -= 4) t.canvas.dispatchEvent(second('pointermove', degrees));
    // -20° is nearest one step the other way.
    expect(turned(t)).toBeCloseTo(TWIST_STEP);
    (t.controls as RealOrbitControls).update();
    expect(t.camera.position.distanceTo(t.start)).toBeLessThan(1e-9);
    expect(t.handlers.onItemDragStart).not.toHaveBeenCalled();
    t.canvas.dispatchEvent(second('pointerup', -20));
    expect(t.handlers.onItemTwistEnd).toHaveBeenCalledWith('a', true);
    expect(t.controls.enabled).toBe(true);
    // The finger still down neither drags the item nor orbits.
    for (let x = 110; x <= 170; x += 15) t.canvas.dispatchEvent(touch('pointermove', x, 100, 1));
    t.canvas.dispatchEvent(touch('pointerup', 170, 100, 1));
    (t.controls as RealOrbitControls).update();
    expect(t.camera.position.distanceTo(t.start)).toBeLessThan(1e-9);
    expect(t.handlers.onItemDrag).not.toHaveBeenCalled();
    expect(t.handlers.onItemDragEnd).not.toHaveBeenCalled();
  });

  it('a spread before any turn is still the camera\'s pinch', () => {
    const t = twistable();
    t.canvas.dispatchEvent(touch('pointerdown', 100, 100, 1));
    t.canvas.dispatchEvent(touch('pointerdown', 140, 140, 2));
    for (let i = 1; i <= 6; i++) {
      t.canvas.dispatchEvent(touch('pointermove', 100 - i * 6, 100 - i * 6, 1));
      t.canvas.dispatchEvent(touch('pointermove', 140 + i * 6, 140 + i * 6, 2));
    }
    (t.controls as RealOrbitControls).update();
    expect(t.camera.position.length()).toBeLessThan(t.start.length() - 0.1);
    expect(t.handlers.onItemTwist).not.toHaveBeenCalled();
    t.canvas.dispatchEvent(touch('pointerup', 64, 64, 1));
    t.canvas.dispatchEvent(touch('pointerup', 176, 176, 2));
    expect(t.controls.enabled).toBe(true);
  });

  it('a twist back to where it began ends unturned', () => {
    const t = twistable();
    t.canvas.dispatchEvent(touch('pointerdown', 100, 100, 1));
    t.canvas.dispatchEvent(second('pointerdown', 0));
    for (const degrees of [4, 8, 12, 16, 20, 16, 12, 8, 4, 0]) t.canvas.dispatchEvent(second('pointermove', degrees));
    t.canvas.dispatchEvent(second('pointerup', 0));
    expect(turned(t)).toBeCloseTo(0);
    expect(t.handlers.onItemTwistEnd).toHaveBeenCalledWith('a', false);
    t.canvas.dispatchEvent(touch('pointerup', 100, 100, 1));
  });

  it('a zoom pinch that drifts round by 12° stays the camera\'s and turns nothing', () => {
    const t = twistable();
    t.canvas.dispatchEvent(touch('pointerdown', 100, 100, 1));
    t.canvas.dispatchEvent(second('pointerdown', 0));
    for (let i = 1; i <= 6; i++) t.canvas.dispatchEvent(second('pointermove', i * 2, 40 + i * 4));
    (t.controls as RealOrbitControls).update();
    expect(t.handlers.onItemTwist).not.toHaveBeenCalled();
    expect(t.handlers.onItemTwistStart).not.toHaveBeenCalled();
    expect(t.camera.position.distanceTo(t.start)).toBeGreaterThan(0.1);
    t.canvas.dispatchEvent(second('pointerup', 12, 64));
    t.canvas.dispatchEvent(touch('pointerup', 100, 100, 1));
    expect(t.handlers.onItemTwistEnd).not.toHaveBeenCalled();
    expect(t.controls.enabled).toBe(true);
  });

  it('an item that can\'t turn leaves both fingers to the camera at once', () => {
    const t = twistable(false);
    t.canvas.dispatchEvent(touch('pointerdown', 100, 100, 1));
    t.canvas.dispatchEvent(second('pointerdown', 0));
    expect(t.controls.enabled).toBe(true);
    for (let degrees = 4; degrees <= 40; degrees += 4) t.canvas.dispatchEvent(second('pointermove', degrees));
    expect(t.handlers.onItemTwist).not.toHaveBeenCalled();
    t.canvas.dispatchEvent(second('pointerup', 40));
    t.canvas.dispatchEvent(touch('pointerup', 100, 100, 1));
  });

  it('a drag the first finger started goes back before the twist', () => {
    const t = twistable();
    t.canvas.dispatchEvent(touch('pointerdown', 100, 100, 1));
    t.canvas.dispatchEvent(touch('pointermove', 115, 100, 1));
    expect(t.handlers.onItemDragStart).toHaveBeenCalledWith('a');
    t.canvas.dispatchEvent(touch('pointerdown', 155, 100, 2));
    expect(t.handlers.onItemDragCancel).toHaveBeenCalledWith('a', { restore: true });
    expect(t.controls.enabled).toBe(false);
    for (let degrees = 4; degrees <= 20; degrees += 4) {
      const radians = (degrees * Math.PI) / 180;
      t.canvas.dispatchEvent(touch('pointermove', 115 + 40 * Math.cos(radians), 100 + 40 * Math.sin(radians), 2));
    }
    expect(turned(t)).toBeCloseTo(-TWIST_STEP);
    t.canvas.dispatchEvent(touch('pointercancel', 150, 110, 2));
    expect(t.controls.enabled).toBe(true);
    t.canvas.dispatchEvent(touch('pointerup', 115, 100, 1));
    expect(t.handlers.onItemDragEnd).not.toHaveBeenCalled();
  });

  it('a lost window focus lets go of a twist', () => {
    const t = twistable();
    t.canvas.dispatchEvent(touch('pointerdown', 100, 100, 1));
    t.canvas.dispatchEvent(second('pointerdown', 0));
    window.dispatchEvent(new Event('blur'));
    expect(t.controls.enabled).toBe(true);
    t.canvas.dispatchEvent(second('pointermove', 40));
    expect(t.handlers.onItemTwist).not.toHaveBeenCalled();
  });
});

describe('drag-handlers hold a wall gesture (#718)', () => {
  function withWall() {
    const context = setup([]);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1, 3));
    wall.position.set(-3, 0, 0);
    wall.userData = { type: 'interior-wall', wallId: 'w' };
    context.scene.add(wall);
    context.scene.updateMatrixWorld(true);
    const gesture = { move: vi.fn(), end: vi.fn() };
    const onWallSelect = vi.fn();
    Object.assign(context.handlers, { onWallSelect, onWallGrab: vi.fn(() => gesture) });
    const onWall = context.camera.position.clone().set(-3, 0.5, 0).project(context.camera);
    const x = ((onWall.x + 1) / 2) * SIZE;
    const y = ((1 - onWall.y) / 2) * SIZE;
    return { ...context, gesture, onWallSelect, x, y };
  }

  it('asks before selecting, holds the camera, feeds floor points and commits on release', () => {
    const { canvas, controls, handlers, gesture, onWallSelect, x, y, detach } = withWall();
    canvas.dispatchEvent(pointer('pointerdown', x, y));
    expect(handlers.onWallGrab).toHaveBeenCalledWith(expect.objectContaining({ wallId: 'w', grip: 'body' }));
    expect(onWallSelect).toHaveBeenCalledTimes(1);
    expect(controls.enabled).toBe(false);
    canvas.dispatchEvent(pointer('pointermove', x + 1, y));
    expect(gesture.move).not.toHaveBeenCalled();
    canvas.dispatchEvent(pointer('pointermove', x + 20, y));
    expect(gesture.move).toHaveBeenCalledTimes(1);
    canvas.dispatchEvent(pointer('pointerup', x + 20, y));
    expect(gesture.end).toHaveBeenCalledWith(true, false);
    expect(controls.enabled).toBe(true);
    detach();
  });

  it('a right press only selects, as it always did (M7)', () => {
    const { canvas, controls, handlers, onWallSelect, scene, x, y, detach } = withWall();
    const handle = new THREE.Object3D();
    handle.position.set(-3, 0.5, 0);
    handle.userData = { type: 'interior-wall-handle', wallId: 'w', grip: 'start' };
    scene.add(handle);
    const press = new MouseEvent('pointerdown', { clientX: x, clientY: y, button: 2, bubbles: true });
    Object.defineProperty(press, 'pointerId', { value: 1 });
    Object.defineProperty(press, 'pointerType', { value: 'mouse' });
    canvas.dispatchEvent(press);
    expect(handlers.onWallGrab).not.toHaveBeenCalled();
    expect(onWallSelect).toHaveBeenCalledTimes(1);
    expect(controls.enabled).toBe(true);
    detach();
  });

  it('a lost window focus calls a held wall off (L1)', () => {
    const { canvas, gesture, controls, x, y, detach } = withWall();
    canvas.dispatchEvent(pointer('pointerdown', x, y));
    canvas.dispatchEvent(pointer('pointermove', x + 20, y));
    window.dispatchEvent(new Event('blur'));
    expect(gesture.end).toHaveBeenCalledWith(false);
    expect(controls.enabled).toBe(true);
    detach();
  });

  it('leaves the press to the camera when no gesture comes back', () => {
    const { canvas, controls, handlers, onWallSelect, x, y, detach } = withWall();
    handlers.onWallGrab = () => null;
    canvas.dispatchEvent(pointer('pointerdown', x, y));
    expect(onWallSelect).toHaveBeenCalledTimes(1);
    expect(controls.enabled).toBe(true);
    detach();
  });

  it('a click commits nothing, and a pointercancel calls it off', () => {
    const { canvas, gesture, controls, x, y, detach } = withWall();
    canvas.dispatchEvent(pointer('pointerdown', x, y));
    canvas.dispatchEvent(pointer('pointerup', x, y));
    expect(gesture.end).toHaveBeenLastCalledWith(false, true);
    canvas.dispatchEvent(pointer('pointerdown', x, y));
    canvas.dispatchEvent(pointer('pointermove', x + 20, y));
    canvas.dispatchEvent(pointer('pointercancel', x + 20, y));
    expect(gesture.end).toHaveBeenCalledTimes(2);
    expect(gesture.end).toHaveBeenLastCalledWith(false);
    expect(controls.enabled).toBe(true);
    detach();
  });

  it('an end handle takes the press within reach, wider under a finger', () => {
    const { canvas, handlers, scene, x, y, detach } = withWall();
    const handle = new THREE.Object3D();
    handle.position.set(-3, 0.5, 0);
    handle.userData = { type: 'interior-wall-handle', wallId: 'w', grip: 'start' };
    scene.add(handle);
    canvas.dispatchEvent(pointer('pointerdown', x + 18, y, { pointerType: 'touch' }));
    expect(handlers.onWallGrab).toHaveBeenCalledWith(expect.objectContaining({ grip: 'start' }));
    detach();
  });
});

describe('drag-handlers hold a floor gesture (#724)', () => {
  it('a floor press in floorPickOnly goes to a stamp in hand, and a click says so', () => {
    const { canvas, handlers, controls, detach } = setup([]);
    const gesture = { move: vi.fn(), end: vi.fn() };
    const onEmptyClick = vi.fn();
    Object.assign(handlers, { floorPickOnly: true, onEmptyClick, onFloorGrab: vi.fn(() => gesture) });
    canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    expect(controls.enabled).toBe(false);
    expect(onEmptyClick).not.toHaveBeenCalled();
    canvas.dispatchEvent(pointer('pointerup', 100, 100));
    expect(gesture.end).toHaveBeenCalledWith(false, true);
    canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    canvas.dispatchEvent(pointer('pointermove', 140, 100));
    canvas.dispatchEvent(pointer('pointerup', 140, 100));
    expect(gesture.move).toHaveBeenCalledTimes(1);
    expect(gesture.end).toHaveBeenLastCalledWith(true, false);
    detach();
  });

  it('a right press leaves the stamp in hand (M7)', () => {
    const { canvas, handlers, controls, detach } = setup([]);
    const onFloorGrab = vi.fn();
    const onEmptyClick = vi.fn();
    Object.assign(handlers, { floorPickOnly: true, onFloorGrab, onEmptyClick });
    const press = new MouseEvent('pointerdown', { clientX: 100, clientY: 100, button: 2, bubbles: true });
    Object.defineProperty(press, 'pointerId', { value: 1 });
    Object.defineProperty(press, 'pointerType', { value: 'mouse' });
    canvas.dispatchEvent(press);
    expect(onFloorGrab).not.toHaveBeenCalled();
    expect(onEmptyClick).not.toHaveBeenCalled();
    expect(controls.enabled).toBe(true);
    detach();
  });

  it('with nothing in hand the press stays the wall tool\'s point', () => {
    const { canvas, handlers, controls, detach } = setup([]);
    const onEmptyClick = vi.fn();
    Object.assign(handlers, { floorPickOnly: true, onEmptyClick, onFloorGrab: () => null });
    canvas.dispatchEvent(pointer('pointerdown', 100, 100));
    expect(onEmptyClick).toHaveBeenCalledTimes(1);
    expect(controls.enabled).toBe(true);
    detach();
  });
});

describe('pickFurniture: a hidden opening never blocks what is behind it (#659)', () => {
  const group = (id: string, visible: boolean): THREE.Object3D => ({ visible, parent: null, userData: { type: 'furniture', id } }) as unknown as THREE.Object3D;
  const leaf = (parent: THREE.Object3D): { object: THREE.Object3D } => ({ object: { parent, userData: {} } as unknown as THREE.Object3D });

  it('skips a hidden door for the sofa behind it', () => {
    const door = group('door', false);
    const sofa = group('sofa', true);
    expect(pickFurniture([leaf(door), leaf(sofa)])).toBe(sofa);
  });

  it('still selects the hidden door when nothing else is along the ray', () => {
    const door = group('door', false);
    expect(pickFurniture([leaf(door)])).toBe(door);
  });

  it('takes the nearest drawn item, and nothing from no hits', () => {
    const a = group('a', true);
    const b = group('b', true);
    expect(pickFurniture([leaf(a), leaf(b)])).toBe(a);
    expect(pickFurniture([])).toBeNull();
  });
});

describe('drag-handlers tap on a walker (#906)', () => {
  let detach: (() => void) | null = null;
  afterEach(() => detach?.());

  /** A walker standing at (x, z): a 0.4 m box 1.75 m tall, tagged as the walk tags it. */
  function addWalker(t: ReturnType<typeof setup>, x: number, z: number, id = 9): THREE.Group {
    const walker = new THREE.Group();
    walker.userData = { type: 'npc', walkerId: id };
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.75, 0.4));
    body.position.y = 0.875;
    walker.add(body);
    walker.position.set(x, 0, z);
    t.scene.add(walker);
    t.scene.updateMatrixWorld(true);
    t.handlers.onWalkerTap = vi.fn();
    return walker;
  }

  /** A slab over (x, z) at `y`, tagged `type`, in a group: a roof, a ceiling, a wall seen from above. */
  function addCover(t: ReturnType<typeof setup>, type: string, x: number, z: number, y = 3): THREE.Group {
    const group = new THREE.Group();
    group.userData = { type };
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 1));
    slab.position.set(x, y, z);
    group.add(slab);
    t.scene.add(group);
    t.scene.updateMatrixWorld(true);
    return group;
  }

  function screenOf(t: ReturnType<typeof setup>, x: number, z: number): [number, number] {
    const p = new THREE.Vector3(x, 1, z).project(t.camera);
    return [((p.x + 1) / 2) * SIZE, ((1 - p.y) / 2) * SIZE];
  }

  function tap(t: ReturnType<typeof setup>, x: number, y: number, travel = 0): void {
    t.canvas.dispatchEvent(pointer('pointerdown', x, y));
    if (travel) t.canvas.dispatchEvent(pointer('pointermove', x + travel, y));
    t.canvas.dispatchEvent(pointer('pointerup', x + travel, y));
  }

  it('a tap opens its card, beside the tap, and selects nothing', () => {
    const t = setup([]);
    detach = t.detach;
    addWalker(t, -2, 0);
    const [x, y] = screenOf(t, -2, 0);
    t.canvas.dispatchEvent(pointer('pointerdown', x, y));
    expect(t.handlers.onWalkerTap).not.toHaveBeenCalled();
    t.canvas.dispatchEvent(pointer('pointerup', x + 1, y));
    expect(t.handlers.onWalkerTap).toHaveBeenCalledWith(9, { x: x + 1, y });
    expect(t.handlers.onItemSelect).not.toHaveBeenCalled();
    expect(t.controls.enabled).toBe(true);
  });

  it('a drag from a walker is the camera’s, and opens nothing', () => {
    const t = setup([]);
    detach = t.detach;
    addWalker(t, -2, 0);
    const [x, y] = screenOf(t, -2, 0);
    tap(t, x, y, 30);
    expect(t.handlers.onWalkerTap).not.toHaveBeenCalled();
  });

  it('a walker in front of an item: the press still selects and drags the item; only a tap opens the card', () => {
    const t = setup([]);
    detach = t.detach;
    // Seen from above, the walker's head is nearer the camera than the box it stands by.
    addWalker(t, 0, 0);
    tap(t, 100, 100, 30);
    expect(t.handlers.onItemSelect).toHaveBeenCalledWith('a', 'replace');
    expect(t.handlers.onItemDragStart).toHaveBeenCalledWith('a');
    expect(t.handlers.onItemDragEnd).toHaveBeenCalledWith('a');
    expect(t.handlers.onWalkerTap).not.toHaveBeenCalled();
    tap(t, 100, 100);
    expect(t.handlers.onWalkerTap).toHaveBeenCalledWith(9, { x: 100, y: 100 });
  });

  it('a hidden walker is no target: the item under it is', () => {
    const t = setup([]);
    detach = t.detach;
    const walker = addWalker(t, 0, 0);
    walker.visible = false;
    tap(t, 100, 100);
    expect(t.handlers.onWalkerTap).not.toHaveBeenCalled();
    expect(t.handlers.onItemSelect).toHaveBeenCalledWith('a', 'replace');
  });

  it('a wall, the roof (or a dormer), a ceiling or a floor drawn in front hides the walker; a hidden roof does not', () => {
    for (const type of ['wall', 'interior-wall', 'roof', 'attic-ceiling', 'walkthrough-ceiling', 'floor']) {
      const t = setup([]);
      addWalker(t, -2, 0);
      const cover = addCover(t, type, -2, 0);
      const [x, y] = screenOf(t, -2, 0);
      tap(t, x, y);
      // No walker tapped (a cover with no select handler is a tap on the scene behind it).
      expect(t.handlers.onWalkerTap, type).not.toHaveBeenCalledWith(9, expect.anything());
      // Hidden by the cutaway at the group, its meshes still flagged visible.
      cover.visible = false;
      tap(t, x, y);
      expect(t.handlers.onWalkerTap, type).toHaveBeenCalledWith(9, { x, y });
      t.detach();
    }
  });

  it('a tap on empty floor is a null tap (it closes the card); a drag there is not; without a handler, nothing', () => {
    const t = setup([]);
    detach = t.detach;
    t.handlers.onWalkerTap = vi.fn();
    tap(t, 10, 10);
    expect(t.handlers.onWalkerTap).toHaveBeenCalledWith(null, { x: 10, y: 10 });
    tap(t, 10, 10, 30);
    expect(t.handlers.onWalkerTap).toHaveBeenCalledTimes(1);
    const handler = t.handlers.onWalkerTap;
    delete t.handlers.onWalkerTap;
    tap(t, 10, 10);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
