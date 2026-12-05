// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { createEditorViewStore } from './editor-view-store';
import { useDeviceViewChoices } from './use-device-view-choices';

const choices = vi.hoisted(() => ({ quality: 'auto' as string, haptics: true }));

vi.mock('../lib/render-quality', () => ({ loadQualityChoice: () => choices.quality }));
vi.mock('../lib/haptics', () => ({ loadHapticsChoice: () => choices.haptics }));

describe('useDeviceViewChoices', () => {
  it('leaves the view alone on a device with no choices', () => {
    const store = createEditorViewStore(makeViewSettings({ hapticsEnabled: true }));
    const before = store.getState().view;
    renderHook(() => useDeviceViewChoices(store.getState().actions.setView));
    expect(store.getState().view).toBe(before);
  });

  it("reads this device's quality and haptics switch into the view", () => {
    choices.quality = 'low';
    choices.haptics = false;
    const store = createEditorViewStore(makeViewSettings({ hapticsEnabled: true }));
    renderHook(() => useDeviceViewChoices(store.getState().actions.setView));
    expect(store.getState().view).toEqual(expect.objectContaining({ renderQuality: 'low', hapticsEnabled: false }));
  });
});
