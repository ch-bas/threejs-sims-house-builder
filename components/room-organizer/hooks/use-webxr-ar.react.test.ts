// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeLayout } from '../lib/__testfixtures__/fixtures';
import { t } from '../lib/i18n';
import { arStartFailureMessage, useWebXrAr } from './use-webxr-ar';
import type { ArSessionOptions } from '../three/webxr-session';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sessions = vi.hoisted(() => ({
  started: [] as Array<{ xr: unknown; options: ArSessionOptions; resolve: (handle: { end(): void }) => void; reject: (error: unknown) => void }>,
}));
const notices = vi.hoisted(() => [] as string[]);

vi.mock('../three/three-runtime', () => ({}));
vi.mock('../three/webxr-session', () => ({
  startArSession: (_three: unknown, xr: unknown, options: ArSessionOptions) =>
    new Promise((resolve, reject) => {
      sessions.started.push({ xr, options, resolve, reject });
    }),
}));
vi.mock('../lib/editor-notices', () => ({ notify: (message: string) => notices.push(message) }));

const navigatorXr = Object.getOwnPropertyDescriptor(navigator, 'xr');

function setXr(xr: Partial<XRSystem> | undefined): void {
  Object.defineProperty(navigator, 'xr', { value: xr, configurable: true });
}

beforeEach(() => {
  sessions.started.length = 0;
  notices.length = 0;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  if (navigatorXr) Object.defineProperty(navigator, 'xr', navigatorXr);
  else delete (navigator as { xr?: unknown }).xr;
});

async function setup() {
  const hook = renderHook(() => useWebXrAr());
  await act(async () => {});
  return hook;
}

const house = makeLayout({ name: 'Villa' });

describe('useWebXrAr', () => {
  it('starts nothing without WebXR', async () => {
    setXr(undefined);
    const { result } = await setup();
    act(() => result.current.start(house, 'house', null));
    await act(async () => {});
    expect(sessions.started).toHaveLength(0);
    expect(result.current.running).toBe(false);
  });

  it('starts one session at a time, on the XR system the browser has', async () => {
    const xr = { isSessionSupported: async () => true };
    setXr(xr);
    const { result } = await setup();
    act(() => result.current.start(house, 'house', null));
    act(() => result.current.start(house, 'house', null));
    await act(async () => {});
    expect(sessions.started).toHaveLength(1);
    expect(sessions.started[0]!.xr).toBe(xr);
    expect(sessions.started[0]!.options).toMatchObject({ layout: house, mode: 'house', pick: null });
    expect(result.current.running).toBe(true);
    const end = vi.fn();
    await act(async () => sessions.started[0]!.resolve({ end }));
    // The session ends (Close or back): a new one may start.
    act(() => sessions.started[0]!.options.onEnded());
    expect(result.current.running).toBe(false);
    act(() => result.current.start(house, 'house', null));
    await act(async () => {});
    expect(sessions.started).toHaveLength(2);
  });

  it('tells the player when the session does not start, and lets them try again', async () => {
    setXr({ isSessionSupported: async () => true });
    const { result } = await setup();
    act(() => result.current.start(house, 'house', null));
    await act(async () => {});
    await act(async () => sessions.started[0]!.reject(new DOMException('No activation', 'SecurityError')));
    expect(notices).toEqual([t('webxr.startFailed')]);
    expect(result.current.running).toBe(false);
  });

  it('names the item when its model fails', async () => {
    setXr({ isSessionSupported: async () => true });
    const { result } = await setup();
    act(() => result.current.start(house, 'item', null));
    await act(async () => {});
    act(() => sessions.started[0]!.options.onModelFailed(new Error('boom')));
    expect(notices).toEqual([t('webxr.itemFailed')]);
  });

  it('ends a running session with the editor', async () => {
    setXr({ isSessionSupported: async () => true });
    const { result, unmount } = await setup();
    act(() => result.current.start(house, 'house', null));
    await act(async () => {});
    const end = vi.fn();
    await act(async () => sessions.started[0]!.resolve({ end }));
    unmount();
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('blames the connection only for a chunk that did not load', () => {
    const chunk = Object.assign(new Error('Loading chunk 12 failed.'), { name: 'ChunkLoadError' });
    expect(arStartFailureMessage(chunk)).toBe(t('notices.arMakerNotLoaded'));
    expect(arStartFailureMessage(new Error('NotSupportedError'))).toBe(t('webxr.startFailed'));
  });

  it('gives the focus back to the button pressed when the session ends', async () => {
    setXr({ isSessionSupported: async () => true });
    const button = document.createElement('button');
    document.body.append(button);
    const { result } = await setup();
    act(() => result.current.start(house, 'house', null, button));
    await act(async () => {});
    await act(async () => sessions.started[0]!.resolve({ end: () => {} }));
    // The overlay had the focus while the session ran.
    button.blur();
    act(() => sessions.started[0]!.options.onEnded());
    expect(document.activeElement).toBe(button);
    button.remove();
  });
});
