// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFloor, makeItem, makeLayout } from '../lib/__testfixtures__/fixtures';
import { useEditorCamera, type UseEditorCameraOptions } from './use-editor-camera';
import type { UseCameraPresetsOptions } from './use-camera-presets';

const presets = vi.hoisted(() => ({
  options: null as unknown,
  focusOn: vi.fn(),
}));

vi.mock('./use-camera-presets', () => ({
  useCameraPresets: (options: unknown) => {
    presets.options = options;
    return { applyPreset: vi.fn(), focusOn: presets.focusOn, fitToRoom: vi.fn() };
  },
}));

function setup(overrides: Partial<UseEditorCameraOptions> = {}) {
  const floor = makeFloor();
  const options: UseEditorCameraOptions = {
    layout: makeLayout({ width: 8, height: 8, floors: [floor] }),
    activeFloor: floor,
    activeFloorIndex: 0,
    activeFloorY: 0,
    activeStoreyHeight: 3,
    view: { wallDisplay: 'up', showAllFloors: false, view2D: false },
    walkthroughActive: false,
    isReady: true,
    invalidate: vi.fn(),
    groundAt: vi.fn(() => -0.4),
    cameraRef: { current: null },
    controlsRef: { current: null },
    canvasRef: { current: null },
    addFrameJob: vi.fn(() => () => {}),
    ...overrides,
  };
  const hook = renderHook((props: UseEditorCameraOptions) => useEditorCamera(props), { initialProps: options });
  return { ...hook, options };
}

const passed = () => presets.options as UseCameraPresetsOptions;

describe('useEditorCamera', () => {
  beforeEach(() => {
    presets.focusOn.mockClear();
  });

  it('frames the roof only while the walls are up', () => {
    const { rerender, options } = setup();
    expect(passed().roof).toEqual(expect.objectContaining({ peak: expect.any(Number) }));
    rerender({ ...options, view: { ...options.view, wallDisplay: 'cutaway' } });
    expect(passed().roof).toBeNull();
    rerender({ ...options, layout: { ...options.layout, roof: { style: 'none', color: '#000' } } });
    expect(passed().roof).toBeNull();
  });

  it('is live only with the scene up in 3D', () => {
    const { rerender, options } = setup();
    expect(passed().active).toBe(true);
    rerender({ ...options, view: { ...options.view, view2D: true } });
    expect(passed().active).toBe(false);
  });

  it('focuses an item on the storey floor inside the house, on the ground outside it', () => {
    const { result } = setup();
    result.current.focusOnItem(makeItem({ position: { x: 1, z: 1 }, width: 2, depth: 1, height: 0.5 }));
    expect(presets.focusOn).toHaveBeenLastCalledWith({ x: 1, z: 1 }, expect.objectContaining({ floorY: 0, size: 2 }));
    result.current.focusOnItem(makeItem({ position: { x: 0, z: 7 } }));
    expect(presets.focusOn).toHaveBeenLastCalledWith({ x: 0, z: 7 }, expect.objectContaining({ floorY: -0.4 }));
  });

  it('does nothing for no item or an unplaced one', () => {
    const { result } = setup();
    result.current.focusOnItem(null);
    const { position: _none, ...unplaced } = makeItem();
    result.current.focusOnItem(unplaced);
    expect(presets.focusOn).not.toHaveBeenCalled();
  });

  it('keeps the focus callback while nothing it reads changes', () => {
    const { result, rerender, options } = setup();
    const first = result.current.focusOnItem;
    rerender({ ...options });
    expect(result.current.focusOnItem).toBe(first);
  });
});
