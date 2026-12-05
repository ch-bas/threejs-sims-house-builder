// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { createEditorViewStore } from './editor-view-store';
import { useEditorPhoto, type UseEditorPhotoOptions } from './use-editor-photo';
import type { UsePhotoModeOptions } from './use-photo-mode';

const captured = vi.hoisted(() => ({ options: null as unknown }));

vi.mock('./use-photo-mode', () => ({
  usePhotoMode: (options: unknown) => {
    captured.options = options;
    return { active: false };
  },
}));

const passed = () => captured.options as UsePhotoModeOptions;

function setup() {
  const viewStore = createEditorViewStore(makeViewSettings({ timeOfDay: 9, weather: 'rain' }));
  const options: UseEditorPhotoOptions = {
    available: true,
    houseName: 'Home',
    houseId: 'h1',
    rendererRef: { current: null },
    sceneRef: { current: null },
    cameraRef: { current: null },
    invalidate: vi.fn(),
    walking: false,
    onEnter: vi.fn(),
    viewStore,
    applyPreset: vi.fn(),
  };
  renderHook(() => useEditorPhoto(options));
  return { options, viewStore };
}

describe('useEditorPhoto', () => {
  it('passes the capture settings through', () => {
    const { options } = setup();
    expect(passed()).toEqual(expect.objectContaining({ available: true, houseName: 'Home', houseId: 'h1', sceneRef: options.sceneRef, onEnter: options.onEnter }));
  });

  it("reads the scene's hour and weather from the view store", () => {
    setup();
    expect(passed().readConditions()).toEqual({ hour: 9, weather: 'rain' });
    expect(passed().shot?.read()).toEqual({ hour: 9, weather: 'rain', autoCycle: false });
  });

  it("a shot preset writes the hour, the weather and the clock, and frames through the camera's preset", () => {
    const { viewStore, options } = setup();
    act(() => passed().shot?.write({ hour: 18, weather: 'clear', autoCycle: true }));
    expect(viewStore.getState().view).toEqual(expect.objectContaining({ timeOfDay: 18, weather: 'clear' }));
    expect(viewStore.getState().autoCycleLighting).toBe(true);
    passed().shot?.frame('front');
    expect(options.applyPreset).toHaveBeenCalledWith('front');
  });
});
