// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeShortcutsOverlay, isShortcutsOverlayOpen } from '../lib/shortcut-overlay';
import { resetTourPhaseForTests, setTourPhase } from '../lib/tour-session';
import { focusTarget, requestShowMe, useShowMeRequests } from './show-me';
import type { ShowMePlace } from '../lib/show-me';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// "Show me" (#931): a request reaches the listeners, then the marked place is focused.

let frames: FrameRequestCallback[] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
  // jsdom lays nothing out: every element has a box.
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  // Ends any landing left on screen.
  act(() => requestShowMe('shortcuts'));
  closeShortcutsOverlay();
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetTourPhaseForTests();
});

function runFrames(count: number): void {
  for (let i = 0; i < count; i += 1) {
    const due = frames;
    frames = [];
    for (const frame of due) frame(0);
  }
}

function Places({ onPlace = () => undefined, photoOff = false }: { onPlace?(place: ShowMePlace): void; photoOff?: boolean }): JSX.Element {
  useShowMeRequests(onPlace);
  return (
    <>
      <div data-show-me="drawer.roof" style={{ display: 'contents' }}>
        <section aria-label="Roof panel">
          <h3>Roof</h3>
          <select aria-label="Style" />
        </section>
      </div>
      <div data-show-me="drawer.storage" style={{ display: 'contents' }}>
        <section aria-label="Storage panel">Storage</section>
      </div>
      <div className="pc-view-menu" role="group" aria-label="View options">
        <button type="button" data-show-me="view.photo" disabled={photoOff}>
          Photo mode
        </button>
        <button type="button">Distance tool</button>
      </div>
      <button type="button" id="pc-side-tab-manage">
        Manage
      </button>
    </>
  );
}

describe('requestShowMe', () => {
  it('tells the listeners, then focuses the panel’s heading and outlines the panel', () => {
    const onPlace = vi.fn();
    const { getByLabelText, getByRole } = render(<Places onPlace={onPlace} />);
    act(() => requestShowMe('roof'));
    expect(onPlace).toHaveBeenCalledWith({ kind: 'drawer', tab: 'build', section: 'roof' });
    const heading = getByRole('heading', { name: 'Roof' });
    runFrames(1);
    // Not before the drawer's own focus-on-open has had its frames.
    expect(document.activeElement).not.toBe(heading);
    runFrames(3);
    expect(document.activeElement).toBe(heading);
    expect(getByLabelText('Roof panel').hasAttribute('data-show-me-flash')).toBe(true);
  });

  it('takes the script-only tabindex away again when focus leaves', () => {
    const { getByRole } = render(<Places />);
    act(() => requestShowMe('roof'));
    runFrames(4);
    const heading = getByRole('heading', { name: 'Roof' });
    expect(heading.getAttribute('tabindex')).toBe('-1');
    getByRole('combobox', { name: 'Style' }).focus();
    expect(heading.hasAttribute('tabindex')).toBe(false);
  });

  it('keeps one outline: a new request clears the last, and the timer ends it', () => {
    const { getByLabelText } = render(<Places />);
    act(() => requestShowMe('roof'));
    runFrames(4);
    act(() => requestShowMe('storage'));
    expect(getByLabelText('Roof panel').hasAttribute('data-show-me-flash')).toBe(false);
    runFrames(4);
    const storage = getByLabelText('Storage panel');
    expect(storage.hasAttribute('data-show-me-flash')).toBe(true);
    // No heading, no control: the box itself, by script only.
    expect(document.activeElement).toBe(storage);
    vi.advanceTimersByTime(2000);
    expect(storage.hasAttribute('data-show-me-flash')).toBe(false);
  });

  it('swallows a held key’s repeats on the new focus until the key comes up', () => {
    render(<Places />);
    act(() => requestShowMe('roof'));
    runFrames(4);
    const reached = vi.fn();
    document.addEventListener('keydown', reached);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true }));
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true }));
    expect(reached).not.toHaveBeenCalled();
    window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true }));
    expect(reached).toHaveBeenCalledTimes(1);
    document.removeEventListener('keydown', reached);
  });

  it('lands on the View menu when the control is off (Photo mode on the plan)', () => {
    const { getByRole } = render(<Places photoOff />);
    act(() => requestShowMe('photo'));
    runFrames(95);
    expect(document.activeElement).toBe(getByRole('button', { name: 'Distance tool' }));
    expect(getByRole('group', { name: 'View options' }).hasAttribute('data-show-me-flash')).toBe(true);
  });

  it('prefers the place itself when it is a control, and never a script-only tabindex', () => {
    const { getByRole } = render(<Places />);
    const photo = getByRole('button', { name: 'Photo mode' });
    expect(focusTarget(photo)).toBe(photo);
    const box = document.createElement('div');
    box.innerHTML = '<span tabindex="-1">x</span><button>Go</button>';
    expect(focusTarget(box).textContent).toBe('Go');
  });

  it('opens the shortcut sheet for the shortcuts', () => {
    act(() => requestShowMe('shortcuts'));
    expect(isShortcutsOverlayOpen()).toBe(true);
  });

  it('does nothing in a share-link tour', () => {
    const onPlace = vi.fn();
    render(<Places onPlace={onPlace} />);
    setTourPhase('touring');
    act(() => requestShowMe('roof'));
    act(() => requestShowMe('shortcuts'));
    expect(onPlace).not.toHaveBeenCalled();
    expect(isShortcutsOverlayOpen()).toBe(false);
    expect(frames).toHaveLength(0);
  });
});
