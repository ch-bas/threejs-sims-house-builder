import { useEffect } from 'react';
import { createChannel } from '../lib/editor-notices';
import { prefersReducedMotion } from '../lib/reduced-motion';
import { openShortcutsOverlay } from '../lib/shortcut-overlay';
import { SHOW_ME_PLACES, showMeSelector, type ShowMeId, type ShowMePlace } from '../lib/show-me';
import { isTourSession } from '../lib/tour-session';
import { useEvent } from './use-event';

/**
 * "Show me" (#931): a What's new line opens the place its feature lives in
 * and puts the keyboard there. Module-level, like the card's own state: the
 * drawer's opener, the drawer (its tab) and the mode panel (the View menu)
 * each listen for the part that is theirs; then the place is found by its
 * `data-show-me` mark, scrolled to, focused and outlined for a moment.
 */
const requests = createChannel<ShowMePlace>();

/** Frames to wait for the place to render (the career panel loads lazily). */
const LAND_FRAMES = 90;
/** How long the outline stays. */
const FLASH_MS = 1800;

let landing = 0;

/** Opens the place for `id` and focuses it. Nothing in a share-link tour. */
export function requestShowMe(id: ShowMeId): void {
  if (isTourSession()) return;
  const place: ShowMePlace = SHOW_ME_PLACES[id];
  requests.emit(place);
  if (place.kind === 'shortcuts') {
    openShortcutsOverlay();
    return;
  }
  land(showMeSelector(id), place.kind === 'drawer' ? `#pc-side-tab-${place.tab}` : null);
}

/** The element a mark stands for: a `display: contents` wrapper lends its first child. */
function shown(mark: Element): HTMLElement | null {
  const element = mark instanceof HTMLElement && getComputedStyle(mark).display === 'contents' ? mark.firstElementChild : mark;
  return element instanceof HTMLElement && element.getClientRects().length > 0 ? element : null;
}

function land(selector: string, fallback: string | null): void {
  const ticket = ++landing;
  let frames = 0;
  const step = (): void => {
    if (ticket !== landing) return;
    frames += 1;
    let element: HTMLElement | null = null;
    for (const mark of document.querySelectorAll(selector)) {
      element = shown(mark);
      if (element) break;
    }
    // Two frames at least, so the drawer's own focus-on-open has run first.
    if (element && frames > 2) {
      focusPlace(element);
      return;
    }
    if (frames < LAND_FRAMES) {
      window.requestAnimationFrame(step);
      return;
    }
    const tab = fallback ? document.querySelector<HTMLElement>(fallback) : null;
    tab?.focus();
  };
  window.requestAnimationFrame(step);
}

const FOCUSABLE = 'button:not(:disabled), a[href], input, select, textarea, [tabindex]';

function focusPlace(place: HTMLElement): void {
  // A box of no height (Help's row) lends its first control.
  const element = place.getBoundingClientRect().height < 1 ? place.querySelector<HTMLElement>(FOCUSABLE) ?? place : place;
  const focusable = element.matches(FOCUSABLE);
  if (!focusable) element.setAttribute('tabindex', '-1');
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  element.setAttribute('data-show-me-flash', '');
  window.setTimeout(() => {
    element.removeAttribute('data-show-me-flash');
    if (!focusable && document.activeElement !== element) element.removeAttribute('tabindex');
  }, FLASH_MS);
}

/** Calls `listener` with each place asked for while mounted. */
export function useShowMeRequests(listener: (place: ShowMePlace) => void): void {
  const handle = useEvent(listener);
  useEffect(() => requests.subscribe(handle), [handle]);
}
