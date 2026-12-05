// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_VIEW_SETTINGS, useEditorViewSession } from './use-editor-view-session';

const mocks = vi.hoisted(() => ({ tour: false, playSound: vi.fn(), cueHaptic: vi.fn() }));

vi.mock('../lib/tour-session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/tour-session')>()),
  isTourSession: () => mocks.tour,
}));
vi.mock('../lib/sounds', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/sounds')>()),
  playSound: mocks.playSound,
}));
vi.mock('../lib/haptics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/haptics')>()),
  cueHaptic: mocks.cueHaptic,
}));

describe('useEditorViewSession', () => {
  beforeEach(() => {
    mocks.tour = false;
    mocks.playSound.mockClear();
    mocks.cueHaptic.mockClear();
  });

  it('opens in DESIGN with the initial view and one store for the editor', () => {
    const { result, rerender } = renderHook(() => useEditorViewSession());
    const store = result.current.viewStore;
    expect(result.current.designing).toBe(true);
    expect(result.current.exploring).toBe(false);
    expect(result.current.view.wallDisplay).toBe(INITIAL_VIEW_SETTINGS.wallDisplay);
    rerender();
    expect(result.current.viewStore).toBe(store);
  });

  it('a shared link opens in EXPLORE from the first render', () => {
    mocks.tour = true;
    const { result } = renderHook(() => useEditorViewSession());
    expect(result.current.exploring).toBe(true);
  });

  it('walks only in the 3D view', () => {
    const { result } = renderHook(() => useEditorViewSession());
    act(() => result.current.setView((v) => ({ ...v, walkthroughMode: true })));
    expect(result.current.walkthroughActive).toBe(true);
    act(() => result.current.toggle('view2D'));
    expect(result.current.walkthroughActive).toBe(false);
  });

  it('a cue sounds and buzzes only with its switch on', () => {
    const { result } = renderHook(() => useEditorViewSession());
    act(() => result.current.playCue('place'));
    expect(mocks.playSound).not.toHaveBeenCalled();
    expect(mocks.cueHaptic).toHaveBeenCalledWith('place');
    act(() => result.current.setView((v) => ({ ...v, soundsEnabled: true, hapticsEnabled: false })));
    mocks.cueHaptic.mockClear();
    act(() => result.current.playCue('place'));
    expect(mocks.playSound).toHaveBeenCalledWith('place');
    expect(mocks.cueHaptic).not.toHaveBeenCalled();
  });
});
