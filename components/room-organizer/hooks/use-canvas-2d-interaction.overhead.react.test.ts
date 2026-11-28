// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get2DViewTransform } from '../canvas-2d/render';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { useCanvas2DInteraction, type UseCanvas2DInteractionParams } from './use-canvas-2d-interaction';

// Overhead units on the plan (#1033): a wall cupboard wholly over a counter
// is reached by tapping the selected counter again, and dragged once selected.

const W = 800;
const H = 600;

function pointer(type: string, clientX: number, clientY: number, pointerType = 'mouse'): MouseEvent {
  const event = new MouseEvent(type, { clientX, clientY, button: 0, bubbles: true });
  Object.defineProperty(event, 'pointerId', { value: 1 });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  return event;
}

const COUNTER = makeItem({ id: 'counter', type: 'counter', width: 1.2, depth: 0.6, height: 0.9, position: { x: -2, z: -3.7 } });
const CUPBOARD = makeItem({ id: 'cupboard', type: 'wall-cupboard', width: 0.8, depth: 0.35, height: 0.7, position: { x: -2, z: -3.825 } });
const SOFA = makeItem({ id: 'sofa', type: 'sofa', width: 2, depth: 0.9, height: 0.8, position: { x: 2, z: -3.55 } });
const PAINTING = makeItem({ id: 'painting', type: 'painting', width: 0.8, depth: 0.05, height: 0.6, position: { x: 2, z: -3.975 } });
/** A point inside the cupboard, and so inside the counter too. */
const ON_CUPBOARD = { x: -2, z: -3.85 } as const;

function setup(selected: string[], locked = false) {
  const counter = locked ? { ...COUNTER, locked: true } : COUNTER;
  const floor = makeFloor({ items: [counter, CUPBOARD, SOFA, PAINTING] });
  const layout = makeLayout({ floors: [floor] });
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'clientWidth', { value: W });
  Object.defineProperty(canvas, 'clientHeight', { value: H });
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: W, height: H, right: W, bottom: H, x: 0, y: 0, toJSON: () => ({}) });
  const transform = get2DViewTransform(W, H, layout);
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
  };
  const hook = renderHook((props: UseCanvas2DInteractionParams) => useCanvas2DInteraction(props), { initialProps: params });
  const select = (id: string) => hook.rerender({ ...params, selectedItemId: id, extraSelectedIds: new Set(), allSelectedIds: new Set([id]) });
  const fire = (type: string, x: number, z: number, pointerType = 'mouse') => {
    canvas.dispatchEvent(
      pointer(type, transform.offsetX + (x + layout.width / 2) * transform.scale, transform.offsetY + (z + layout.height / 2) * transform.scale, pointerType)
    );
  };
  const tap = (at: { x: number; z: number }, pointerType = 'mouse') => {
    fire('pointerdown', at.x, at.z, pointerType);
    fire('pointerup', at.x, at.z, pointerType);
  };
  const lastSelected = () => vi.mocked(params.onItemSelect).mock.lastCall?.[0];
  return { params, fire, tap, select, lastSelected };
}

describe('overhead units on the 2D plan (#1033)', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', vi.fn(() => 1));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('a first tap selects the counter under the cupboard', () => {
    const { tap, lastSelected } = setup([]);
    tap(ON_CUPBOARD);
    expect(lastSelected()).toBe('counter');
  });

  it('a tap on the selected counter selects the cupboard, a drag then moves the cupboard, a tap goes back to the counter', () => {
    const { params, fire, tap, select, lastSelected } = setup(['counter']);
    tap(ON_CUPBOARD);
    expect(lastSelected()).toBe('cupboard');

    select('cupboard');
    fire('pointerdown', ON_CUPBOARD.x, ON_CUPBOARD.z);
    fire('pointermove', ON_CUPBOARD.x + 1, ON_CUPBOARD.z);
    expect(params.onItemDragStart).toHaveBeenCalledWith('cupboard');
    expect(vi.mocked(params.onItemDrag).mock.lastCall?.[0]).toBe('cupboard');
    fire('pointerup', ON_CUPBOARD.x + 1, ON_CUPBOARD.z);
    expect(params.onItemDragEnd).toHaveBeenCalledWith('cupboard');
    expect(lastSelected()).toBe('cupboard');

    tap(ON_CUPBOARD);
    expect(lastSelected()).toBe('counter');
  });

  it('a drag of the selected counter still moves the counter, and selects nothing else', () => {
    const { params, fire, lastSelected } = setup(['counter']);
    fire('pointerdown', ON_CUPBOARD.x, ON_CUPBOARD.z);
    fire('pointermove', ON_CUPBOARD.x + 1, ON_CUPBOARD.z);
    fire('pointerup', ON_CUPBOARD.x + 1, ON_CUPBOARD.z);
    expect(params.onItemDragStart).toHaveBeenCalledWith('counter');
    expect(params.onItemDragEnd).toHaveBeenCalledWith('counter');
    expect(lastSelected()).toBe('counter');
  });

  it('a finger taps through the same way', () => {
    const { tap, select, lastSelected } = setup(['counter']);
    tap(ON_CUPBOARD, 'touch');
    expect(lastSelected()).toBe('cupboard');
    select('cupboard');
    tap(ON_CUPBOARD, 'touch');
    expect(lastSelected()).toBe('counter');
  });

  it('reaches the cupboard over a locked counter too', () => {
    const { tap, lastSelected } = setup(['counter'], true);
    tap(ON_CUPBOARD);
    expect(lastSelected()).toBe('cupboard');
  });

  it('a tap on the counter beside the cupboard keeps the counter', () => {
    const { params, tap } = setup(['counter']);
    tap({ x: -2.5, z: -3.5 });
    expect(vi.mocked(params.onItemSelect).mock.calls.every(([id]) => id === 'counter')).toBe(true);
  });

  it('leaves a painting over a sofa as it was: the painting takes the click, and tapping it again keeps it', () => {
    const { params, tap, select, lastSelected } = setup([]);
    tap({ x: 2, z: -3.975 });
    expect(lastSelected()).toBe('painting');
    select('painting');
    vi.mocked(params.onItemSelect).mockClear();
    tap({ x: 2, z: -3.975 });
    expect(vi.mocked(params.onItemSelect).mock.calls.every(([id]) => id === 'painting')).toBe(true);
    select('sofa');
    vi.mocked(params.onItemSelect).mockClear();
    tap({ x: 2, z: -3.975 });
    expect(lastSelected()).toBe('painting');
  });
});
