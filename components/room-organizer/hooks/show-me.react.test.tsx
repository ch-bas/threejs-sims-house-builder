// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeShortcutsOverlay, isShortcutsOverlayOpen } from '../lib/shortcut-overlay';
import { resetTourPhaseForTests, setTourPhase } from '../lib/tour-session';
import { requestShowMe, useShowMeRequests } from './show-me';
import type { ShowMePlace } from '../lib/show-me';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// "Show me" (#931): a request reaches the listeners, then the marked place is focused.

let frames: FrameRequestCallback[] = [];

beforeEach(() => {
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
  // jsdom lays nothing out: every element has a box.
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ height: 20 } as DOMRect);
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetTourPhaseForTests();
  closeShortcutsOverlay();
});

function runFrames(count: number): void {
  for (let i = 0; i < count; i += 1) {
    const due = frames;
    frames = [];
    for (const frame of due) frame(0);
  }
}

function Listener({ onPlace }: { onPlace(place: ShowMePlace): void }): JSX.Element {
  useShowMeRequests(onPlace);
  return (
    <div data-show-me="drawer.roof" style={{ display: 'contents' }}>
      <section aria-label="Roof">Roof</section>
    </div>
  );
}

describe('requestShowMe', () => {
  it('tells the listeners, then focuses and outlines the marked panel', () => {
    const onPlace = vi.fn();
    const { getByLabelText } = render(<Listener onPlace={onPlace} />);
    act(() => requestShowMe('roof'));
    expect(onPlace).toHaveBeenCalledWith({ kind: 'drawer', tab: 'build', section: 'roof' });
    const roof = getByLabelText('Roof');
    runFrames(1);
    // Not before the drawer's own focus-on-open has had its frames.
    expect(document.activeElement).not.toBe(roof);
    runFrames(3);
    expect(document.activeElement).toBe(roof);
    expect(roof.hasAttribute('data-show-me-flash')).toBe(true);
    expect(roof.getAttribute('tabindex')).toBe('-1');
  });

  it('opens the shortcut sheet for the shortcuts', () => {
    act(() => requestShowMe('shortcuts'));
    expect(isShortcutsOverlayOpen()).toBe(true);
  });

  it('does nothing in a share-link tour', () => {
    const onPlace = vi.fn();
    render(<Listener onPlace={onPlace} />);
    setTourPhase('touring');
    act(() => requestShowMe('roof'));
    act(() => requestShowMe('shortcuts'));
    expect(onPlace).not.toHaveBeenCalled();
    expect(isShortcutsOverlayOpen()).toBe(false);
    expect(frames).toHaveLength(0);
  });
});
