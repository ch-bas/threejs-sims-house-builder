// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHUNK_RELOAD_KEY } from '@/components/room-organizer/lib/chunk-reload';
import { OPTIONAL_CHUNK_ATTRIBUTE } from '@/components/room-organizer/lib/language-boot';
import { CHUNK_RECOVERY_SCRIPT, NO_WATCHDOG_ATTRIBUTE } from './chunk-recovery';
import NotFound from './not-found';

// The head script's watchdog (#499): only a page that starts the editor reloads.

/** Runs the head script with a stand-in for `location`, whose reload jsdom can't spy on. */
function runScript(): { reload: ReturnType<typeof vi.fn> } {
  const location = { reload: vi.fn() };
  new Function('location', CHUNK_RECOVERY_SCRIPT)(location);
  return location;
}

beforeEach(() => {
  vi.useFakeTimers();
  window.sessionStorage.clear();
  delete (window as { __pcReady?: boolean }).__pcReady;
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('the head watchdog', () => {
  it('reloads the editor page once when it never signals ready', () => {
    const { reload } = runScript();
    vi.advanceTimersByTime(20_000);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('leaves the 404 page alone, and keeps the reload guard unspent', () => {
    document.body.innerHTML = renderToStaticMarkup(createElement(NotFound));
    expect(document.querySelector(`[${NO_WATCHDOG_ATTRIBUTE}]`)).not.toBeNull();
    const { reload } = runScript();
    vi.advanceTimersByTime(120_000);
    expect(reload).not.toHaveBeenCalled();
    expect(window.sessionStorage.length).toBe(0);
  });
});

describe('a failed chunk script', () => {
  function failScript(optional: boolean): void {
    const script = document.createElement('script');
    script.src = '/_next/static/chunks/4832.abc.js';
    if (optional) script.setAttribute(OPTIONAL_CHUNK_ATTRIBUTE, '');
    document.head.appendChild(script);
    script.dispatchEvent(new Event('error'));
    script.remove();
  }

  // Every earlier test's script still listens, and the first to hear spends
  // the one-reload guard: the guard, not this test's spy, tells.
  it('reloads for an app chunk', () => {
    runScript();
    failScript(false);
    expect(window.sessionStorage.getItem(CHUNK_RELOAD_KEY)).not.toBeNull();
  });

  it('leaves a language dictionary’s chunk to the language (#1038)', () => {
    (window as { __pcReady?: boolean }).__pcReady = true;
    const { reload } = runScript();
    failScript(true);
    vi.advanceTimersByTime(120_000);
    expect(reload).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeNull();
  });
});
