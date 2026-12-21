// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_PLAN_ZOOM, planZoomOf, setPlanZoom, zoomPlanAbout } from '../canvas-2d/plan-zoom';
import { get2DViewTransform } from '../canvas-2d/render';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { doorSwing, type PlacedItem } from '../lib/plan-export/plan-geometry';
import { entrancePlanOutline } from '../lib/street';
import { INITIAL_LAYOUT } from './layout-reducer';
import { endPlanCalibration, getPlanCalibration, startPlanCalibration } from './plan-calibration';
import { PLAN_GESTURE_ATTR } from './scene-occluders';
import { useCanvas2DInteraction, type UseCanvas2DInteractionParams } from './use-canvas-2d-interaction';
import { layoutStore } from './use-layout-store';

const W = 800;
const H = 600;

function pointer(type: string, clientX: number, clientY: number, pointerType = 'mouse'): MouseEvent {
  const event = new MouseEvent(type, { clientX, clientY, button: 0, bubbles: true });
  Object.defineProperty(event, 'pointerId', { value: 1 });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  return event;
}

function setup(selected: string[], overrides: Partial<UseCanvas2DInteractionParams> = {}) {
  const floor = makeFloor({
    items: [
      makeItem({ id: 'a', width: 2, depth: 1, position: { x: 0, z: 0 } }),
      makeItem({ id: 'b', position: { x: 2.5, z: 0 } }),
    ],
  });
  const layout = makeLayout({ floors: [floor] });
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'clientWidth', { value: W });
  Object.defineProperty(canvas, 'clientHeight', { value: H });
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: W, height: H, right: W, bottom: H, x: 0, y: 0, toJSON: () => ({}) });
  const transform = get2DViewTransform(W, H, layout);
  const toClient = (x: number, z: number) => ({
    cx: transform.offsetX + (x + layout.width / 2) * transform.scale,
    cy: transform.offsetY + (z + layout.height / 2) * transform.scale,
  });
  const params: UseCanvas2DInteractionParams = {
    enabled: true,
    canvasRef: { current: canvas },
    layout,
    activeFloor: floor,
    view: { showMeasurements: false, showWiFiSignals: false, showHeatmap: false, showFloorBelow: false, drawZoneMode: false },
    selectedItemId: selected[0] ?? null,
    extraSelectedIds: new Set(selected.slice(1)),
    allSelectedIds: new Set(selected),
    onItemSelect: vi.fn(),
    onDeselect: vi.fn(),
    snapPosition: (_id, x, z) => ({ x, z }),
    onItemDragStart: vi.fn(),
    onItemDrag: vi.fn(),
    onItemDragEnd: vi.fn(),
    onItemDragCancel: vi.fn(),
    ...overrides,
  };
  renderHook(() => useCanvas2DInteraction(params));
  const fire = (type: string, x: number, z: number, pointerType = 'mouse') => {
    const { cx, cy } = toClient(x, z);
    canvas.dispatchEvent(pointer(type, cx, cy, pointerType));
  };
  return { params, fire, scale: transform.scale };
}

describe('useCanvas2DInteraction gestures (#291, #292)', () => {
  const raf = vi.fn(() => 1);
  beforeEach(() => {
    raf.mockClear();
    vi.stubGlobal('requestAnimationFrame', raf);
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('a press on a selected member keeps the multi-selection for a group drag', () => {
    const { params, fire } = setup(['a', 'b']);
    fire('pointerdown', 0, 0);
    expect(params.onItemSelect).not.toHaveBeenCalled();
    fire('pointermove', 1, 0);
    expect(params.onItemDragStart).toHaveBeenCalledWith('a');
    fire('pointerup', 1, 0);
    expect(params.onItemDragEnd).toHaveBeenCalledWith('a');
    expect(params.onItemSelect).not.toHaveBeenCalled();
  });

  it('a click without movement on a selected member narrows on release', () => {
    const { params, fire } = setup(['a', 'b']);
    fire('pointerdown', 0, 0);
    fire('pointerup', 0, 0);
    expect(params.onItemSelect).toHaveBeenCalledWith('a', 'replace');
    expect(params.onItemDragStart).not.toHaveBeenCalled();
  });

  it('an unselected item still selects on press', () => {
    const { params, fire } = setup(['b']);
    fire('pointerdown', 0, 0);
    expect(params.onItemSelect).toHaveBeenCalledWith('a', 'replace');
  });

  it('pointercancel aborts with restore and repaints instead of committing', () => {
    const { params, fire } = setup([]);
    fire('pointerdown', 0, 0);
    fire('pointermove', 1, 0);
    raf.mockClear();
    fire('pointercancel', 1, 0);
    expect(params.onItemDragCancel).toHaveBeenCalledWith('a', { restore: true });
    expect(params.onItemDragEnd).not.toHaveBeenCalled();
    // One repaint from committed state clears the ghost frame.
    expect(raf).toHaveBeenCalledTimes(1);
    fire('pointerup', 1, 0);
    expect(params.onItemDragEnd).not.toHaveBeenCalled();
  });

  it('keeps the grab offset: pressing near the edge moves by the pointer delta', () => {
    const { params, fire } = setup([]);
    // 0.8 m right of the 2 m sofa's centre.
    fire('pointerdown', 0.8, 0.2);
    fire('pointermove', 1.8, 0.2);
    const [, x, z] = vi.mocked(params.onItemDrag).mock.lastCall!;
    expect(x).toBeCloseTo(1, 6);
    expect(z).toBeCloseTo(0, 6);
  });

  it('a small touch wobble is a tap, the same distance with a mouse is a drag', () => {
    const { params, fire, scale } = setup([]);
    const sixPx = 6 / scale;
    fire('pointerdown', 0, 0, 'touch');
    fire('pointermove', sixPx, 0, 'touch');
    fire('pointerup', sixPx, 0, 'touch');
    expect(params.onItemDragStart).not.toHaveBeenCalled();
    fire('pointerdown', 0, 0);
    fire('pointermove', sixPx, 0);
    expect(params.onItemDragStart).toHaveBeenCalledTimes(1);
  });
});

describe('useCanvas2DInteraction in EXPLORE (#699)', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.documentElement.removeAttribute(PLAN_GESTURE_ATTR);
  });

  it('a press selects, a drag never moves the item', () => {
    const { params, fire } = setup([], { exploring: true });
    fire('pointerdown', 0, 0);
    expect(params.onItemSelect).toHaveBeenCalledWith('a', 'replace');
    fire('pointermove', 1.5, 0);
    fire('pointerup', 1.5, 0);
    expect(params.onItemDragStart).not.toHaveBeenCalled();
    expect(params.onItemDrag).not.toHaveBeenCalled();
    expect(params.onItemDragEnd).not.toHaveBeenCalled();
    expect(document.documentElement.hasAttribute(PLAN_GESTURE_ATTR)).toBe(false);
  });

  it('a press on a member of a multi-selection selects it: there is no group drag to keep it for', () => {
    const { params, fire } = setup(['a', 'b'], { exploring: true });
    fire('pointerdown', 0, 0);
    expect(params.onItemSelect).toHaveBeenCalledWith('a', 'replace');
    fire('pointermove', 1.5, 0);
    fire('pointerup', 1.5, 0);
    expect(params.onItemDragStart).not.toHaveBeenCalled();
    expect(params.onItemDragEnd).not.toHaveBeenCalled();
  });

  it('zone drawing adds no zone; the press selects instead', () => {
    const { params, fire } = setup([], {
      exploring: true,
      view: { showMeasurements: false, showWiFiSignals: false, showHeatmap: false, showFloorBelow: false, drawZoneMode: true },
    });
    fire('pointerdown', 0, 0);
    fire('pointermove', 2, 1);
    fire('pointerup', 2, 1);
    expect(params.onItemSelect).toHaveBeenCalledWith('a', 'replace');
    expect(params.onItemDragStart).not.toHaveBeenCalled();
  });

  it('empty plan still deselects', () => {
    const { params, fire } = setup(['a'], { exploring: true });
    fire('pointerdown', -3.5, -2.5);
    fire('pointerup', -3.5, -2.5);
    expect(params.onDeselect).toHaveBeenCalledTimes(1);
  });
});

describe('useCanvas2DInteraction beside the HUD', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    delete (document as { elementFromPoint?: unknown }).elementFromPoint;
  });

  it('holds the item while the pointer is over a HUD panel, and a release there undoes the drag (#511)', () => {
    const { params, fire } = setup([]);
    const hud = document.createElement('div');
    const canvas = params.canvasRef.current!;
    // A panel over the plan right of x = 2 m.
    const { offsetX, scale } = get2DViewTransform(W, H, params.layout);
    const edge = offsetX + (2 + params.layout.width / 2) * scale;
    (document as { elementFromPoint?: unknown }).elementFromPoint = (x: number) => (x >= edge ? hud : canvas);
    fire('pointerdown', 0, 0);
    fire('pointermove', 1, 0);
    fire('pointermove', 3, 0);
    expect(params.onItemDrag).toHaveBeenCalledTimes(1);
    expect(params.onItemDrag).toHaveBeenLastCalledWith('a', 1, 0, { floorOnly: false });
    fire('pointerup', 3, 0);
    expect(params.onItemDragEnd).not.toHaveBeenCalled();
    expect(params.onItemDragCancel).toHaveBeenCalledWith('a', { restore: true });
  });

  it('a release back on the plan commits as usual', () => {
    const { params, fire } = setup([]);
    const canvas = params.canvasRef.current!;
    (document as { elementFromPoint?: unknown }).elementFromPoint = () => canvas;
    fire('pointerdown', 0, 0);
    fire('pointermove', 1, 0);
    fire('pointerup', 1, 0);
    expect(params.onItemDragEnd).toHaveBeenCalledWith('a');
    expect(params.onItemDragCancel).not.toHaveBeenCalled();
  });

  it('a second finger cancels the drag and restores the item', () => {
    const { params, fire } = setup([]);
    const canvas = params.canvasRef.current!;
    fire('pointerdown', 0, 0, 'touch');
    fire('pointermove', 1, 0, 'touch');
    expect(params.onItemDragStart).toHaveBeenCalledWith('a');
    const second = new PointerEvent('pointerdown', { clientX: 10, clientY: 10, pointerId: 2, pointerType: 'touch', isPrimary: false, button: 0, bubbles: true });
    canvas.dispatchEvent(second);
    expect(params.onItemDragCancel).toHaveBeenCalledWith('a', { restore: true });
    // The first finger keeps moving and lifts: nothing more happens.
    fire('pointermove', 2, 0, 'touch');
    fire('pointerup', 2, 0, 'touch');
    expect(params.onItemDrag).toHaveBeenCalledTimes(1);
    expect(params.onItemDragEnd).not.toHaveBeenCalled();
  });

  it('a later finger of a multi-touch gesture never selects', () => {
    const { params } = setup([]);
    const canvas = params.canvasRef.current!;
    const t = get2DViewTransform(W, H, params.layout);
    const later = new PointerEvent('pointerdown', { clientX: t.offsetX + (params.layout.width / 2) * t.scale, clientY: t.offsetY + (params.layout.height / 2) * t.scale, pointerId: 3, pointerType: 'touch', isPrimary: false, button: 0, bubbles: true });
    canvas.dispatchEvent(later);
    expect(params.onItemSelect).not.toHaveBeenCalled();
    expect(params.onDeselect).not.toHaveBeenCalled();
  });

  it('maps the pointer through the same inset transform the plan is painted with', () => {
    // jsdom's 1024×768 window is a compact viewport; a dock covers the
    // canvas's bottom 200 px.
    const dock = document.createElement('div');
    dock.setAttribute('data-scene-occluder', '');
    dock.getBoundingClientRect = () => ({ left: 0, top: H - 200, width: W, height: 200, right: W, bottom: H, x: 0, y: H - 200, toJSON: () => ({}) });
    document.body.appendChild(dock);
    const { params } = setup([]);
    const canvas = params.canvasRef.current!;
    const inset = get2DViewTransform(W, H, params.layout, undefined, { top: 0, right: 0, bottom: 200, left: 0 });
    // Item 'a' sits at the room centre, now the centre of the free 800×400.
    const cx = inset.offsetX + (params.layout.width / 2) * inset.scale;
    const cy = inset.offsetY + (params.layout.height / 2) * inset.scale;
    expect(cy).toBeCloseTo(200, 6);
    canvas.dispatchEvent(pointer('pointerdown', cx, cy));
    expect(params.onItemSelect).toHaveBeenCalledWith('a', 'replace');
    canvas.dispatchEvent(pointer('pointerup', cx, cy));
  });
});

describe('useCanvas2DInteraction text selection (#442)', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.documentElement.removeAttribute(PLAN_GESTURE_ATTR);
  });

  it('flags the page for no text selection from an item press until the release', () => {
    const { fire } = setup([]);
    fire('pointerdown', 0, 0);
    expect(document.documentElement.hasAttribute(PLAN_GESTURE_ATTR)).toBe(true);
    fire('pointermove', 1, 0);
    expect(document.documentElement.hasAttribute(PLAN_GESTURE_ATTR)).toBe(true);
    fire('pointerup', 1, 0);
    expect(document.documentElement.hasAttribute(PLAN_GESTURE_ATTR)).toBe(false);
  });

  it('flags a zone drag too, and a press on empty floor not at all', () => {
    const { params, fire } = setup([]);
    fire('pointerdown', -3, -3);
    expect(document.documentElement.hasAttribute(PLAN_GESTURE_ATTR)).toBe(false);
    fire('pointerup', -3, -3);
    params.view = { ...params.view, drawZoneMode: true };
    fire('pointerdown', -3, -3);
    expect(document.documentElement.hasAttribute(PLAN_GESTURE_ATTR)).toBe(true);
    fire('pointercancel', -3, -3);
    expect(document.documentElement.hasAttribute(PLAN_GESTURE_ATTR)).toBe(false);
  });

  it('clears the flag when the view unmounts mid-press', () => {
    const { fire } = setup([]);
    fire('pointerdown', 0, 0);
    cleanup();
    expect(document.documentElement.hasAttribute(PLAN_GESTURE_ATTR)).toBe(false);
  });
});

describe('useCanvas2DInteraction outdoor items (#381)', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('selects a tree outside the walls through the content-fitted transform', () => {
    const tree = makeItem({ id: 'tree', width: 1.4, depth: 1.4, position: { x: 7.5, z: 3 } });
    const floor = makeFloor({ items: [tree] });
    const layout = makeLayout({ floors: [floor] });
    const canvas = document.createElement('canvas');
    Object.defineProperty(canvas, 'clientWidth', { value: W });
    Object.defineProperty(canvas, 'clientHeight', { value: H });
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: W, height: H, right: W, bottom: H, x: 0, y: 0, toJSON: () => ({}) });
    const onItemSelect = vi.fn();
    const params: UseCanvas2DInteractionParams = {
      enabled: true,
      canvasRef: { current: canvas },
      layout,
      activeFloor: floor,
      view: { showMeasurements: false, showWiFiSignals: false, showHeatmap: false, showFloorBelow: false, drawZoneMode: false },
      selectedItemId: null,
      extraSelectedIds: new Set(),
      allSelectedIds: new Set(),
      onItemSelect,
      onDeselect: vi.fn(),
      snapPosition: (_id, x, z) => ({ x, z }),
      onItemDragStart: vi.fn(),
      onItemDrag: vi.fn(),
      onItemDragEnd: vi.fn(),
      onItemDragCancel: vi.fn(),
    };
    renderHook(() => useCanvas2DInteraction(params));
    // The room-only fit would put the tree past the canvas's right edge.
    const roomOnly = get2DViewTransform(W, H, layout);
    expect(roomOnly.offsetX + (7.5 + 4) * roomOnly.scale).toBeGreaterThan(W);
    const t = get2DViewTransform(W, H, layout, undefined, undefined, { minX: -4, minZ: -4, maxX: 8.2, maxZ: 4 });
    const cx = t.offsetX + (7.5 + 4) * t.scale;
    const cy = t.offsetY + (3 + 4) * t.scale;
    canvas.dispatchEvent(pointer('pointerdown', cx, cy));
    expect(onItemSelect).toHaveBeenCalledWith('tree', 'replace');
    canvas.dispatchEvent(pointer('pointerup', cx, cy));
  });
});

describe('useCanvas2DInteraction off-plan markers and lost pointers (#381 review)', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    document.documentElement.removeAttribute(PLAN_GESTURE_ATTR);
  });

  it('a press on a far item\'s marker selects that item', () => {
    const far = makeItem({ id: 'far', position: { x: 40, z: 0 } });
    const floor = makeFloor({ items: [far] });
    const layout = makeLayout({ floors: [floor] });
    const canvas = document.createElement('canvas');
    Object.defineProperty(canvas, 'clientWidth', { value: W });
    Object.defineProperty(canvas, 'clientHeight', { value: H });
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: W, height: H, right: W, bottom: H, x: 0, y: 0, toJSON: () => ({}) });
    const onItemSelect = vi.fn();
    const onDeselect = vi.fn();
    const params: UseCanvas2DInteractionParams = {
      enabled: true,
      canvasRef: { current: canvas },
      layout,
      activeFloor: floor,
      view: { showMeasurements: false, showWiFiSignals: false, showHeatmap: false, showFloorBelow: false, drawZoneMode: false },
      selectedItemId: null,
      extraSelectedIds: new Set(),
      allSelectedIds: new Set(),
      onItemSelect,
      onDeselect,
      snapPosition: (_id, x, z) => ({ x, z }),
      onItemDragStart: vi.fn(),
      onItemDrag: vi.fn(),
      onItemDragEnd: vi.fn(),
      onItemDragCancel: vi.fn(),
    };
    renderHook(() => useCanvas2DInteraction(params));
    // The tree is left off the fit: the plan is the room, the marker on its east edge.
    const t = get2DViewTransform(W, H, layout);
    const x = t.offsetX + 8 * t.scale - 14;
    const y = t.offsetY + 4 * t.scale;
    canvas.dispatchEvent(pointer('pointerdown', x, y));
    expect(onItemSelect).toHaveBeenCalledWith('far', 'replace');
    expect(onDeselect).not.toHaveBeenCalled();
  });

  it('losing the window mid-drag undoes it and clears the gesture flag', () => {
    const { params, fire } = setup([]);
    fire('pointerdown', 0, 0);
    fire('pointermove', 1, 0);
    expect(document.documentElement.hasAttribute(PLAN_GESTURE_ATTR)).toBe(true);
    window.dispatchEvent(new Event('blur'));
    expect(document.documentElement.hasAttribute(PLAN_GESTURE_ATTR)).toBe(false);
    expect(params.onItemDragCancel).toHaveBeenCalledWith('a', { restore: true });
  });
});

describe('useCanvas2DInteraction wall tool (#564)', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const walls = { showMeasurements: false, showWiFiSignals: false, showHeatmap: false, showFloorBelow: false, drawZoneMode: false, drawWallMode: true };

  it('a release on the plan places a wall point, even over an item, and selects nothing', () => {
    const onWallPoint = vi.fn();
    const { params, fire } = setup([], { view: walls, onWallPoint });
    fire('pointerdown', 0, 0);
    fire('pointerup', 0, 0);
    expect(onWallPoint).toHaveBeenCalledTimes(1);
    expect(onWallPoint.mock.lastCall![0]).toBeCloseTo(0, 5);
    expect(params.onItemSelect).not.toHaveBeenCalled();
    expect(params.onDeselect).not.toHaveBeenCalled();
    expect(params.onItemDragStart).not.toHaveBeenCalled();
  });

  it('reports hover between presses and the finger during one, and places where it lifts', () => {
    const onWallPoint = vi.fn();
    const onWallPointerMove = vi.fn();
    const { fire } = setup([], { view: walls, onWallPoint, onWallPointerMove });
    fire('pointermove', 1, 1);
    expect(onWallPointerMove).toHaveBeenCalledTimes(1);
    fire('pointerdown', 1, 1, 'touch');
    fire('pointermove', 2, 1, 'touch');
    fire('pointerup', 2, 1, 'touch');
    expect(onWallPointerMove).toHaveBeenCalledTimes(3);
    expect(onWallPoint.mock.lastCall![0]).toBeCloseTo(2, 5);
  });

  it('places no point when the pointer is cancelled', () => {
    const onWallPoint = vi.fn();
    const { fire } = setup([], { view: walls, onWallPoint });
    fire('pointerdown', 1, 1);
    fire('pointercancel', 1, 1);
    fire('pointerup', 1, 1);
    expect(onWallPoint).not.toHaveBeenCalled();
  });

  it('places nothing in EXPLORE, where the press selects', () => {
    const onWallPoint = vi.fn();
    const { params, fire } = setup([], { view: walls, onWallPoint, exploring: true });
    fire('pointerdown', 0, 0);
    fire('pointerup', 0, 0);
    expect(onWallPoint).not.toHaveBeenCalled();
    expect(params.onItemSelect).toHaveBeenCalledWith('a', 'replace');
  });

  it('reports the press of a point, and a press that came to nothing (#724)', () => {
    const onWallPress = vi.fn();
    const onWallPressCancel = vi.fn();
    const { fire } = setup([], { view: walls, onWallPress, onWallPressCancel });
    fire('pointerdown', 1, 1);
    expect(onWallPress).toHaveBeenCalledTimes(1);
    fire('pointercancel', 1, 1);
    expect(onWallPressCancel).toHaveBeenCalledTimes(1);
  });

  describe('selecting a wall', () => {
    const select = (overrides: Partial<UseCanvas2DInteractionParams> = {}) => {
      const onInteriorWallSelect = vi.fn();
      const floor = makeFloor({
        items: [makeItem({ id: 'a', position: { x: 2, z: 2 } })],
        interiorWalls: [{ id: 'w1', x1: -3, z1: 0, x2: 3, z2: 0 }],
      });
      return { onInteriorWallSelect, ...setup([], { activeFloor: floor, onInteriorWallSelect, ...overrides }) };
    };

    it('a press on an interior wall selects it, and one on empty floor clears it', () => {
      const { onInteriorWallSelect, fire, params } = select();
      fire('pointerdown', 1, 0.05);
      fire('pointerup', 1, 0.05);
      expect(onInteriorWallSelect).toHaveBeenLastCalledWith('w1', expect.any(String));
      fire('pointerdown', 1, 1.5);
      fire('pointerup', 1, 1.5);
      expect(onInteriorWallSelect).toHaveBeenLastCalledWith(null);
      expect(params.onDeselect).toHaveBeenCalledTimes(2);
    });

    it('reports the side of the line the press landed on (#720)', () => {
      const { onInteriorWallSelect, fire } = select();
      fire('pointerdown', 1, 0.02);
      fire('pointerup', 1, 0.02);
      const first = onInteriorWallSelect.mock.calls.at(-1)![1];
      fire('pointerdown', 1, -0.02);
      fire('pointerup', 1, -0.02);
      expect(onInteriorWallSelect.mock.calls.at(-1)![1]).not.toBe(first);
    });

    it('a finger gets a wider target than a mouse', () => {
      const { onInteriorWallSelect, fire, scale } = select();
      const off = 0.08 + 10 / scale;
      fire('pointerdown', 1, off);
      fire('pointerup', 1, off);
      expect(onInteriorWallSelect).toHaveBeenLastCalledWith(null);
      fire('pointerdown', 1, off, 'touch');
      expect(onInteriorWallSelect).toHaveBeenLastCalledWith('w1', expect.any(String));
    });

    it('an item over the wall wins, and picking it clears the wall', () => {
      const { onInteriorWallSelect, fire, params } = select();
      fire('pointerdown', 2, 2);
      expect(params.onItemSelect).toHaveBeenCalledWith('a', 'replace');
      expect(onInteriorWallSelect).toHaveBeenLastCalledWith(null);
    });

    it('a door leaf drawn over the wall takes the press, not the wall (#576)', () => {
      const onInteriorWallSelect = vi.fn();
      const door = makeItem({ id: 'd', type: 'door', width: 1, depth: 0.12, position: { x: 1, z: -1 }, rotation: 0 });
      const { leafTip } = doorSwing(door as PlacedItem);
      const floor = makeFloor({
        items: [door],
        interiorWalls: [{ id: 'w1', x1: leafTip.x, z1: -3, x2: leafTip.x, z2: 3 }],
      });
      const { params, fire } = setup([], { activeFloor: floor, onInteriorWallSelect });
      fire('pointerdown', leafTip.x, leafTip.z);
      expect(params.onItemSelect).toHaveBeenCalledWith('d', 'replace');
      expect(onInteriorWallSelect).toHaveBeenLastCalledWith(null);
      expect(onInteriorWallSelect).not.toHaveBeenCalledWith('w1', expect.any(String));
    });

    it('a press on the selected wall holds it; the moves feed the gesture and the release commits once (#718)', () => {
      const gesture = { move: vi.fn(), end: vi.fn() };
      const onWallGrab = vi.fn(() => gesture);
      const { fire } = select({ selectedWallId: 'w1', onWallGrab });
      fire('pointerdown', 1, 0.05);
      expect(onWallGrab).toHaveBeenCalledWith(expect.objectContaining({ wallId: 'w1', grip: 'body' }));
      fire('pointermove', 1, 1);
      fire('pointermove', 1, 1.5);
      expect(gesture.move).toHaveBeenCalledTimes(2);
      fire('pointerup', 1, 1.5);
      expect(gesture.end).toHaveBeenCalledTimes(1);
      expect(gesture.end).toHaveBeenCalledWith(true);
    });

    it('a press selecting a wall says so, so the wall can come along (#718)', () => {
      const gesture = { move: vi.fn(), end: vi.fn() };
      const onWallGrab = vi.fn(() => gesture);
      const { fire, onInteriorWallSelect } = select({ selectedWallId: null, onWallGrab });
      fire('pointerdown', 1, 0.05);
      expect(onWallGrab).toHaveBeenCalledWith(expect.objectContaining({ fresh: true }));
      fire('pointerup', 1, 0.05);
      expect(onInteriorWallSelect).toHaveBeenLastCalledWith('w1', 'a');
    });

    it('a drag on a wall not yet selected moves it, and selects it only at the release (#786)', () => {
      // Selecting opens the paint sheet, which on a phone covers the finger:
      // selected at the press, the drag went on over the HUD and was called off.
      const gesture = { move: vi.fn(), end: vi.fn() };
      const { fire, onInteriorWallSelect } = select({ selectedWallId: null, onWallGrab: () => gesture });
      fire('pointerdown', 1, 0.05, 'touch');
      expect(onInteriorWallSelect).not.toHaveBeenCalledWith('w1', expect.any(String));
      fire('pointermove', 1, 1, 'touch');
      fire('pointermove', 1, 1.5, 'touch');
      expect(gesture.move).toHaveBeenCalledTimes(2);
      fire('pointerup', 1, 1.5, 'touch');
      expect(onInteriorWallSelect).toHaveBeenLastCalledWith('w1', 'a');
      expect(gesture.end).toHaveBeenCalledWith(true);
    });

    it('another pointer leaving the plan leaves a held wall alone (#786)', () => {
      const gesture = { move: vi.fn(), end: vi.fn() };
      const { fire, params } = select({ selectedWallId: null, onWallGrab: () => gesture });
      fire('pointerdown', 1, 0.05, 'touch');
      const leave = new MouseEvent('pointerleave', { clientX: 0, clientY: 0 });
      Object.defineProperty(leave, 'pointerId', { value: 2 });
      Object.defineProperty(leave, 'pointerType', { value: 'mouse' });
      params.canvasRef.current!.dispatchEvent(leave);
      fire('pointermove', 1, 1, 'touch');
      fire('pointerup', 1, 1, 'touch');
      expect(gesture.move).toHaveBeenCalledTimes(1);
      expect(gesture.end).toHaveBeenCalledTimes(1);
      expect(gesture.end).toHaveBeenCalledWith(true);
    });

    it('a cancelled press on a wall not yet selected selects nothing (#786)', () => {
      const gesture = { move: vi.fn(), end: vi.fn() };
      const { fire, onInteriorWallSelect } = select({ selectedWallId: null, onWallGrab: () => gesture });
      fire('pointerdown', 1, 0.05, 'touch');
      fire('pointermove', 1, 1, 'touch');
      fire('pointercancel', 1, 1, 'touch');
      expect(onInteriorWallSelect).not.toHaveBeenCalledWith('w1', expect.any(String));
      expect(gesture.end).toHaveBeenLastCalledWith(false);
    });

    it('a press on a selected end grabs that end, ahead of the item under it (#718)', () => {
      const gesture = { move: vi.fn(), end: vi.fn() };
      const onWallGrab = vi.fn(() => gesture);
      const floor = makeFloor({
        items: [makeItem({ id: 'a', position: { x: 3, z: 0 } })],
        interiorWalls: [{ id: 'w1', x1: -3, z1: 0, x2: 3, z2: 0 }],
      });
      const { fire, params } = setup([], { activeFloor: floor, selectedWallId: 'w1', onWallGrab });
      fire('pointerdown', 3, 0);
      expect(onWallGrab).toHaveBeenCalledWith(expect.objectContaining({ grip: 'end' }));
      expect(params.onItemSelect).not.toHaveBeenCalled();
    });

    it('a release without a drag commits nothing, and neither does a cancel (#718)', () => {
      const gesture = { move: vi.fn(), end: vi.fn() };
      const { fire } = select({ selectedWallId: 'w1', onWallGrab: () => gesture });
      fire('pointerdown', 1, 0.05);
      fire('pointerup', 1, 0.05);
      expect(gesture.end).toHaveBeenLastCalledWith(false);
      fire('pointerdown', 1, 0.05);
      fire('pointermove', 1, 1);
      fire('pointercancel', 1, 1);
      expect(gesture.end).toHaveBeenLastCalledWith(false);
      expect(gesture.end).toHaveBeenCalledTimes(2);
    });

    it('EXPLORE selects no wall', () => {
      const { onInteriorWallSelect, fire } = select({ exploring: true });
      fire('pointerdown', 1, 0.05);
      fire('pointerup', 1, 0.05);
      expect(onInteriorWallSelect).toHaveBeenLastCalledWith(null);
    });
  });
});

describe('useCanvas2DInteraction zone editing (#628)', () => {
  const raf = vi.fn(() => 1);
  beforeEach(() => {
    raf.mockClear();
    vi.stubGlobal('requestAnimationFrame', raf);
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    layoutStore.setState({ layout: INITIAL_LAYOUT, activeFloorIndex: 0 });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const zoneMode = { showMeasurements: false, showWiFiSignals: false, showHeatmap: false, showFloorBelow: false, drawZoneMode: true };
  const zone = { id: 'z1', name: 'Hall', color: '#3b82f6', x: -2, z: -2, w: 2, d: 2 };

  const edit = (overrides: Partial<UseCanvas2DInteractionParams> = {}) => {
    const updateZone = vi.spyOn(layoutStore.getState().actions, 'updateZone').mockImplementation(() => {});
    const addZone = vi.spyOn(layoutStore.getState().actions, 'addZone').mockImplementation(() => 'new');
    const onZoneSelect = vi.fn();
    const floor = makeFloor({ zones: [zone], items: [makeItem({ id: 'a', position: { x: 3, z: 3 } })] });
    return {
      updateZone,
      addZone,
      onZoneSelect,
      ...setup([], { activeFloor: floor, view: zoneMode, selectedZoneId: 'z1', onZoneSelect, ...overrides }),
    };
  };
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('a drag on the body moves the selected zone with one dispatch, on release', () => {
    const { updateZone, fire } = edit();
    fire('pointerdown', -1, -1);
    fire('pointermove', 0, -1);
    fire('pointermove', 1, 0);
    expect(updateZone).not.toHaveBeenCalled();
    fire('pointerup', 1, 0);
    expect(updateZone).toHaveBeenCalledTimes(1);
    const [id, rect] = updateZone.mock.lastCall!;
    expect(id).toBe('z1');
    expect(rect).toMatchObject({ x: 0, z: -1, w: 2, d: 2 });
  });

  it('a drag on an edge resizes it', () => {
    const { updateZone, fire } = edit();
    fire('pointerdown', 0, -1);
    fire('pointermove', 1, -1);
    fire('pointerup', 1, -1);
    expect(updateZone.mock.lastCall![1]).toMatchObject({ x: -2, z: -2, w: 3, d: 2 });
  });

  it('a finger reaches a handle a mouse would miss', () => {
    const { updateZone, fire, scale } = edit();
    const off = 15 / scale;
    fire('pointerdown', off, -1, 'touch');
    fire('pointermove', 1 + off, -1, 'touch');
    fire('pointerup', 1 + off, -1, 'touch');
    expect(updateZone.mock.lastCall![1]).toMatchObject({ w: 3 });
  });

  it('a press without a drag changes no zone', () => {
    const { updateZone, addZone, fire } = edit();
    fire('pointerdown', -1, -1);
    fire('pointerup', -1, -1);
    expect(updateZone).not.toHaveBeenCalled();
    expect(addZone).not.toHaveBeenCalled();
  });

  it('a tap on a room with no zone names it; a drag there still draws (#719)', () => {
    const room = {
      outline: [{ x: -2, z: -2 }, { x: 2, z: -2 }, { x: 2, z: 2 }, { x: -2, z: 2 }],
      area: 16,
      anchor: { x: 0, z: 0 },
    };
    const { fire, addZone } = edit({ selectedZoneId: null, activeFloor: makeFloor(), roomsToName: [room] });
    fire('pointerdown', 0, 0);
    fire('pointerup', 0, 0);
    expect(addZone).toHaveBeenCalledTimes(1);
    expect(addZone.mock.calls[0]![0]).toMatchObject({ outline: room.outline, x: -2, w: 4 });
    fire('pointerdown', -1, -1);
    fire('pointermove', 1, 1);
    fire('pointerup', 1, 1);
    expect(addZone).toHaveBeenCalledTimes(2);
    expect(addZone.mock.calls[1]![0].outline).toBeUndefined();
  });

  it('a polygon zone has no grips: a drag on it draws, and changes nothing of it (#719)', () => {
    const polygon = { ...zone, outline: [{ x: -2, z: -2 }, { x: 0, z: -2 }, { x: 0, z: 0 }, { x: -2, z: 0 }] };
    const { fire, updateZone } = edit({ activeFloor: makeFloor({ zones: [polygon] }) });
    fire('pointerdown', -1, -1);
    fire('pointermove', 1, 1);
    fire('pointerup', 1, 1);
    expect(updateZone).not.toHaveBeenCalled();
  });

  it('a tap on the selected zone deselects it, or steps to the zone under it', () => {
    const over = { ...zone, id: 'z2', x: -1.5, z: -1.5, w: 1, d: 1 };
    const floor = makeFloor({ zones: [zone, over] });
    const { onZoneSelect, fire } = edit({ activeFloor: floor, selectedZoneId: 'z2' });
    fire('pointerdown', -1, -1);
    fire('pointerup', -1, -1);
    expect(onZoneSelect).toHaveBeenLastCalledWith('z1');
  });

  it('a tap on the only zone there deselects it', () => {
    const { onZoneSelect, fire } = edit();
    fire('pointerdown', -1, -1);
    fire('pointerup', -1, -1);
    expect(onZoneSelect).toHaveBeenLastCalledWith(null);
  });

  it('selecting a zone clears the item selection, so Delete cannot sell an item', () => {
    const { params, fire } = edit({ selectedZoneId: null });
    fire('pointerdown', -1, -1);
    fire('pointerup', -1, -1);
    expect(params.onDeselect).toHaveBeenCalled();
  });

  it('a finger beside an edge, away from its handles, draws a new zone', () => {
    const { updateZone, addZone, fire, scale } = edit();
    const off = 15 / scale;
    fire('pointerdown', off, -0.5, 'touch');
    fire('pointermove', 2, 1, 'touch');
    fire('pointerup', 2, 1, 'touch');
    expect(updateZone).not.toHaveBeenCalled();
    expect(addZone).toHaveBeenCalledTimes(1);
  });

  describe('and the porch (#582)', () => {
    const porched = (onZoneRefused: (message: string) => void) => {
      const entrance = { width: 2, depth: 1.5, offset: 0 };
      const probe = makeLayout({ entrance });
      const recess = entrancePlanOutline(probe, 0)!;
      const room = { ...zone, x: recess.x0, z: recess.backZ, w: recess.x1 - recess.x0, d: recess.backZ - recess.frontZ };
      const floor = makeFloor({ zones: [room] });
      const layout = makeLayout({ entrance, floors: [floor] });
      return { recess, ...edit({ layout, activeFloor: floor, onZoneRefused }) };
    };

    it('refuses a drag that ends on the porch, and says why', () => {
      const onZoneRefused = vi.fn();
      const { updateZone, fire, recess } = porched(onZoneRefused);
      const x = (recess.x0 + recess.x1) / 2;
      const grab = recess.backZ + (recess.backZ - recess.frontZ) / 2;
      fire('pointerdown', x, grab);
      fire('pointermove', x, grab - (recess.backZ - recess.frontZ));
      fire('pointerup', x, grab - (recess.backZ - recess.frontZ));
      expect(updateZone).not.toHaveBeenCalled();
      expect(onZoneRefused).toHaveBeenCalledTimes(1);
    });

    it('commits a drag that came back off the porch', () => {
      const onZoneRefused = vi.fn();
      const { updateZone, fire, recess } = porched(onZoneRefused);
      const x = (recess.x0 + recess.x1) / 2;
      const grab = recess.backZ + (recess.backZ - recess.frontZ) / 2;
      fire('pointerdown', x, grab);
      fire('pointermove', x, grab - (recess.backZ - recess.frontZ));
      fire('pointermove', x, grab + 1);
      fire('pointerup', x, grab + 1);
      expect(updateZone).toHaveBeenCalledTimes(1);
      expect(onZoneRefused).not.toHaveBeenCalled();
    });
  });

  it('a pointercancel calls the edit off', () => {
    const { updateZone, fire } = edit();
    fire('pointerdown', -1, -1);
    fire('pointermove', 1, 0);
    fire('pointercancel', 1, 0);
    fire('pointerup', 1, 0);
    expect(updateZone).not.toHaveBeenCalled();
  });

  it('a tap on another zone selects it, and a tap on empty floor clears it', () => {
    const { onZoneSelect, fire } = edit({ selectedZoneId: null });
    fire('pointerdown', -1, -1);
    fire('pointerup', -1, -1);
    expect(onZoneSelect).toHaveBeenLastCalledWith('z1');
    fire('pointerdown', 3, 0);
    fire('pointerup', 3, 0);
    expect(onZoneSelect).toHaveBeenLastCalledWith(null);
  });

  it('a drag inside an unselected zone still draws, and leaves it unselected for the next', () => {
    const { addZone, onZoneSelect, updateZone, fire } = edit({ selectedZoneId: null });
    fire('pointerdown', -1.5, -1.5);
    fire('pointermove', -0.5, -0.5);
    fire('pointerup', -0.5, -0.5);
    expect(addZone).toHaveBeenCalledTimes(1);
    expect(updateZone).not.toHaveBeenCalled();
    expect(onZoneSelect).not.toHaveBeenCalled();
  });

  it('EXPLORE edits nothing', () => {
    const { updateZone, addZone, onZoneSelect, fire } = edit({ exploring: true });
    fire('pointerdown', -1, -1);
    fire('pointermove', 1, 0);
    fire('pointerup', 1, 0);
    expect(updateZone).not.toHaveBeenCalled();
    expect(addZone).not.toHaveBeenCalled();
    expect(onZoneSelect).not.toHaveBeenCalled();
  });

  it('a release after zone mode ended (Esc) commits nothing', () => {
    const view = { ...zoneMode };
    const { updateZone, fire } = edit({ view });
    fire('pointerdown', -1, -1);
    fire('pointermove', 1, 0);
    view.drawZoneMode = false;
    fire('pointerup', 1, 0);
    expect(updateZone).not.toHaveBeenCalled();
  });

  it('marks the gesture so the plan keeps its fit under it', () => {
    const { fire } = edit();
    fire('pointerdown', -1, -1);
    expect(document.documentElement.hasAttribute(PLAN_GESTURE_ATTR)).toBe(true);
    fire('pointerup', -1, -1);
    expect(document.documentElement.hasAttribute(PLAN_GESTURE_ATTR)).toBe(false);
  });
});

describe('useCanvas2DInteraction view zoom (#678)', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  const finger = (canvas: HTMLCanvasElement, type: string, x: number, y: number, id: number, isPrimary = id === 1) =>
    canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: id, pointerType: 'touch', isPrimary, button: 0, bubbles: true }));
  /** The transform the plan paints with now. */
  const painted = (params: UseCanvas2DInteractionParams) =>
    get2DViewTransform(W, H, params.layout, undefined, undefined, undefined, planZoomOf(params.canvasRef.current!));
  const toWorld = (params: UseCanvas2DInteractionParams, x: number, y: number) => {
    const t = painted(params);
    return { x: (x - t.offsetX) / t.scale - params.layout.width / 2, z: (y - t.offsetY) / t.scale - params.layout.height / 2 };
  };
  /** Zoomed 2× about the canvas centre. */
  const zoomIn = (canvas: HTMLCanvasElement, layout: UseCanvas2DInteractionParams['layout']) =>
    setPlanZoom(canvas, zoomPlanAbout(get2DViewTransform(W, H, layout), NO_PLAN_ZOOM, 2, { x: W / 2, y: H / 2 }, { width: W, height: H }));

  it('a pinch zooms the plan about the fingers, and a press then hits through the zoom', () => {
    const { params } = setup([]);
    const canvas = params.canvasRef.current!;
    finger(canvas, 'pointerdown', 350, 300, 1);
    finger(canvas, 'pointerdown', 450, 300, 2);
    finger(canvas, 'pointermove', 300, 300, 1);
    finger(canvas, 'pointermove', 500, 300, 2);
    expect(planZoomOf(canvas).zoom).toBeCloseTo(2, 9);
    finger(canvas, 'pointerup', 300, 300, 1);
    finger(canvas, 'pointerup', 500, 300, 2);
    expect(params.onItemDragStart).not.toHaveBeenCalled();
    // A pinch is no tap: the selection stays.
    expect(params.onDeselect).not.toHaveBeenCalled();
    // Item b (0.5 m at x = 2.5) is now where the zoomed plan draws it.
    const t = painted(params);
    const bx = t.offsetX + (2.5 + params.layout.width / 2) * t.scale;
    const by = t.offsetY + (0 + params.layout.height / 2) * t.scale;
    canvas.dispatchEvent(pointer('pointerdown', bx, by));
    expect(params.onItemSelect).toHaveBeenCalledWith('b', 'replace');
  });

  it('a second finger on a held item calls the drag off and zooms instead', () => {
    const { params, fire } = setup([]);
    const canvas = params.canvasRef.current!;
    fire('pointerdown', 0, 0, 'touch');
    fire('pointermove', 1, 0, 'touch');
    finger(canvas, 'pointerdown', 600, 300, 2);
    expect(params.onItemDragCancel).toHaveBeenCalledWith('a', { restore: true });
    finger(canvas, 'pointermove', 700, 300, 2);
    expect(planZoomOf(canvas).zoom).toBeGreaterThan(1);
    expect(params.onItemDrag).toHaveBeenCalledTimes(1);
  });

  it('empty floor clears the selection on a tap, at the release, not on the press', () => {
    const { params } = setup(['a']);
    const canvas = params.canvasRef.current!;
    finger(canvas, 'pointerdown', 20, 20, 1);
    expect(params.onDeselect).not.toHaveBeenCalled();
    finger(canvas, 'pointerup', 20, 20, 1);
    expect(params.onDeselect).toHaveBeenCalledTimes(1);
  });

  it('one finger on empty floor pans the zoomed plan and keeps the selection; at the fit it is a tap', () => {
    const { params } = setup(['a']);
    const canvas = params.canvasRef.current!;
    finger(canvas, 'pointerdown', 20, 20, 1);
    finger(canvas, 'pointermove', 80, 60, 1);
    finger(canvas, 'pointerup', 80, 60, 1);
    expect(planZoomOf(canvas)).toBe(NO_PLAN_ZOOM);
    expect(params.onDeselect).toHaveBeenCalledTimes(1);
    zoomIn(canvas, params.layout);
    const before = painted(params);
    finger(canvas, 'pointerdown', 20, 20, 1);
    finger(canvas, 'pointermove', 80, 60, 1);
    finger(canvas, 'pointerup', 80, 60, 1);
    const after = painted(params);
    expect(after.offsetX - before.offsetX).toBeCloseTo(60, 6);
    expect(after.offsetY - before.offsetY).toBeCloseTo(40, 6);
    expect(params.onDeselect).toHaveBeenCalledTimes(1);
    expect(params.onItemDragStart).not.toHaveBeenCalled();
  });

  it('a double tap on empty floor goes back to the fit', () => {
    const { params } = setup([]);
    const canvas = params.canvasRef.current!;
    zoomIn(canvas, params.layout);
    finger(canvas, 'pointerdown', 20, 20, 1);
    finger(canvas, 'pointerup', 20, 20, 1);
    expect(planZoomOf(canvas).zoom).toBe(2);
    finger(canvas, 'pointerdown', 22, 21, 1);
    finger(canvas, 'pointerup', 22, 21, 1);
    expect(planZoomOf(canvas)).toBe(NO_PLAN_ZOOM);
  });

  it.each(['mouse', 'pen'])('a double click with a %s on empty floor goes back to the fit', (pointerType) => {
    const { params } = setup(['a']);
    const canvas = params.canvasRef.current!;
    const click = (type: string, x: number, y: number) =>
      canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, pointerType, isPrimary: true, button: 0, bubbles: true }));
    zoomIn(canvas, params.layout);
    click('pointerdown', 20, 20);
    click('pointerup', 20, 20);
    expect(planZoomOf(canvas).zoom).toBe(2);
    expect(params.onDeselect).toHaveBeenCalledTimes(1);
    click('pointerdown', 22, 21);
    click('pointerup', 22, 21);
    expect(planZoomOf(canvas)).toBe(NO_PLAN_ZOOM);
  });

  it('a double tap on an item, or an item tap then an empty one, keeps the zoom', () => {
    const { params } = setup([]);
    const canvas = params.canvasRef.current!;
    zoomIn(canvas, params.layout);
    const t = painted(params);
    const ax = t.offsetX + (params.layout.width / 2) * t.scale;
    const ay = t.offsetY + (params.layout.height / 2) * t.scale;
    finger(canvas, 'pointerdown', ax, ay, 1);
    finger(canvas, 'pointerup', ax, ay, 1);
    finger(canvas, 'pointerdown', ax, ay, 1);
    finger(canvas, 'pointerup', ax, ay, 1);
    expect(planZoomOf(canvas).zoom).toBe(2);
    finger(canvas, 'pointerdown', ax, ay, 1);
    finger(canvas, 'pointerup', ax, ay, 1);
    finger(canvas, 'pointerdown', 20, 20, 1);
    finger(canvas, 'pointerup', 20, 20, 1);
    expect(planZoomOf(canvas).zoom).toBe(2);
  });

  it('with the Walls tool, a double tap places two points where they land and keeps the zoom', () => {
    const onWallPoint = vi.fn();
    const { params } = setup([], {
      view: { showMeasurements: false, showWiFiSignals: false, showHeatmap: false, showFloorBelow: false, drawZoneMode: false, drawWallMode: true },
      onWallPoint,
    });
    const canvas = params.canvasRef.current!;
    zoomIn(canvas, params.layout);
    const spot = toWorld(params, 300, 250);
    finger(canvas, 'pointerdown', 300, 250, 1);
    finger(canvas, 'pointerup', 300, 250, 1);
    finger(canvas, 'pointerdown', 301, 250, 1);
    finger(canvas, 'pointerup', 301, 250, 1);
    expect(planZoomOf(canvas).zoom).toBe(2);
    expect(onWallPoint).toHaveBeenCalledTimes(2);
    const [x, z] = onWallPoint.mock.calls[1]!;
    expect(x).toBeCloseTo(spot.x, 1);
    expect(z).toBeCloseTo(spot.z, 1);
  });

  it('the wheel zooms about the pointer', () => {
    const { params } = setup([]);
    const canvas = params.canvasRef.current!;
    const under = toWorld(params, 400, 300);
    const wheel = new WheelEvent('wheel', { clientX: 400, clientY: 300, deltaY: -200, bubbles: true, cancelable: true });
    canvas.dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(true);
    expect(planZoomOf(canvas).zoom).toBeGreaterThan(1);
    const after = toWorld(params, 400, 300);
    expect(after.x).toBeCloseTo(under.x, 9);
    expect(after.z).toBeCloseTo(under.z, 9);
  });

  it('leaving the plan drops the zoom', () => {
    const { params } = setup([]);
    const canvas = params.canvasRef.current!;
    zoomIn(canvas, params.layout);
    cleanup();
    expect(planZoomOf(canvas)).toBe(NO_PLAN_ZOOM);
  });
});

describe('useCanvas2DInteraction calibrating the traced plan (#726)', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    startPlanCalibration({ width: 1000, height: 500 });
  });
  afterEach(() => {
    endPlanCalibration();
    cleanup();
    vi.unstubAllGlobals();
  });

  const finger = (canvas: HTMLCanvasElement, type: string, x: number, y: number, id: number, isPrimary = id === 1) =>
    canvas.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: id, pointerType: 'touch', isPrimary, button: 0, bubbles: true }));
  const points = () => getPlanCalibration()?.points ?? [];

  it('a pinch places no point, and the tap after it does', () => {
    const { params } = setup([]);
    const canvas = params.canvasRef.current!;
    finger(canvas, 'pointerdown', 350, 300, 1);
    finger(canvas, 'pointerdown', 450, 300, 2);
    finger(canvas, 'pointermove', 300, 300, 1);
    finger(canvas, 'pointermove', 500, 300, 2);
    finger(canvas, 'pointerup', 300, 300, 1);
    finger(canvas, 'pointerup', 500, 300, 2);
    expect(planZoomOf(canvas).zoom).toBeGreaterThan(1);
    expect(points()).toHaveLength(0);
    finger(canvas, 'pointerdown', 400, 300, 3, true);
    finger(canvas, 'pointerup', 402, 301, 3, true);
    expect(points()).toHaveLength(1);
    setPlanZoom(canvas, NO_PLAN_ZOOM);
  });

  it('a press-drag places no point, and the click after it does, where it lifts', () => {
    const { params, fire, scale } = setup(['a']);
    fire('pointerdown', -2, 1);
    fire('pointermove', -1, 1);
    fire('pointerup', -1, 1);
    expect(points()).toHaveLength(0);
    fire('pointerdown', -2, 1);
    fire('pointerup', -2 + 3 / scale, 1);
    expect(points()).toHaveLength(1);
    expect(points()[0]!.x).toBeCloseTo(-2 + 3 / scale, 6);
    // Calibrating claims the press: no selection changes, nothing is dragged.
    expect(params.onDeselect).not.toHaveBeenCalled();
    expect(params.onItemSelect).not.toHaveBeenCalled();
    expect(params.onItemDragStart).not.toHaveBeenCalled();
  });

  it('the second tap moves on to the length', () => {
    const { fire } = setup([]);
    fire('pointerdown', -2, 1);
    fire('pointerup', -2, 1);
    fire('pointerdown', 2, 1);
    fire('pointerup', 2, 1);
    expect(getPlanCalibration()?.phase).toBe('distance');
    expect(points()).toHaveLength(2);
  });
});
