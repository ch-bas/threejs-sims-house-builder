// @vitest-environment jsdom
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetArProbeForTests, useImmersiveArSupported, WebXrArEntry } from './webxr-ar-entry';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const loaded = vi.hoisted(() => ({ buttons: 0 }));
vi.mock('./webxr-ar-buttons', () => {
  loaded.buttons += 1;
  return { WebXrArButtons: () => <button type="button">AR buttons</button> };
});

const navigatorXr = Object.getOwnPropertyDescriptor(navigator, 'xr');

function setXr(xr: Partial<XRSystem> | undefined): void {
  Object.defineProperty(navigator, 'xr', { value: xr, configurable: true });
}

afterEach(() => {
  cleanup();
  resetArProbeForTests();
  if (navigatorXr) Object.defineProperty(navigator, 'xr', navigatorXr);
  else delete (navigator as { xr?: unknown }).xr;
});

/** Let the probe's module load and its answer land. */
async function settle(): Promise<void> {
  await act(async () => {
    await import('../lib/webxr-ar');
  });
  for (let i = 0; i < 4; i++) await act(async () => {});
}

describe('WebXrArEntry', () => {
  it('shows nothing and loads nothing without WebXR', async () => {
    setXr(undefined);
    const view = render(<WebXrArEntry />);
    await settle();
    expect(view.container.innerHTML).toBe('');
    expect(loaded.buttons).toBe(0);
  });

  it('shows nothing where immersive-ar is not supported (a desktop with WebXR)', async () => {
    const isSessionSupported = vi.fn(async (mode: XRSessionMode) => mode === 'immersive-vr');
    setXr({ isSessionSupported });
    const view = render(<WebXrArEntry />);
    await settle();
    expect(isSessionSupported).toHaveBeenCalledWith('immersive-ar');
    expect(view.container.innerHTML).toBe('');
    expect(loaded.buttons).toBe(0);
  });

  it('loads and shows the buttons where immersive-ar is supported', async () => {
    setXr({ isSessionSupported: async () => true });
    const view = render(<WebXrArEntry />);
    await settle();
    expect(view.getByRole('button', { name: 'AR buttons' })).toBeTruthy();
    expect(loaded.buttons).toBe(1);
  });

  it('ignores an answer that lands after unmount', async () => {
    let answer: (yes: boolean) => void = () => {};
    setXr({ isSessionSupported: () => new Promise<boolean>((resolve) => (answer = resolve)) });
    const { result, unmount } = renderHook(() => useImmersiveArSupported());
    await settle();
    expect(result.current).toBe(false);
    unmount();
    await act(async () => answer(true));
    expect(result.current).toBe(false);
  });

  it('asks once per page: a second opening shows the buttons at once', async () => {
    const isSessionSupported = vi.fn(async () => true);
    setXr({ isSessionSupported });
    const first = render(<WebXrArEntry />);
    await settle();
    first.unmount();
    const { result } = renderHook(() => useImmersiveArSupported());
    // Already true on the first render: no pop-in.
    expect(result.current).toBe(true);
    await settle();
    expect(isSessionSupported).toHaveBeenCalledTimes(1);
  });
});
