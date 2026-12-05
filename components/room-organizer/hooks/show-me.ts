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
/** How long the outline (and the held-key guard) stays. */
const FLASH_MS = 1800;

let landing = 0;

/** Opens the place for `id` and focuses it. Nothing in a share-link tour. */
export function requestShowMe(id: ShowMeId): void {
  if (isTourSession()) return;
  endLanding();
  const place: ShowMePlace = SHOW_ME_PLACES[id];
  requests.emit(place);
  if (place.kind === 'shortcuts') {
    landing += 1;
    openShortcutsOverlay();
    return;
  }
  land(showMeSelector(id), fallbackFor(place));
}

/** Where focus goes when the place doesn't show or is off: its tab, or the View menu. */
function fallbackFor(place: ShowMePlace): string | null {
  if (place.kind === 'drawer') return `#pc-side-tab-${place.tab}`;
  if (place.kind === 'view') return '.pc-view-menu';
  return null;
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
    // A control that is off (Photo mode on the plan) is no place to land.
    if (element?.matches(':disabled')) element = null;
    // Two frames at least, so the drawer's own focus-on-open has run first.
    if (element && frames > 2) {
      focusPlace(element);
      return;
    }
    if (frames < LAND_FRAMES) {
      window.requestAnimationFrame(step);
      return;
    }
    const other = fallback ? document.querySelector<HTMLElement>(fallback) : null;
    if (other && other.getClientRects().length > 0) focusPlace(other);
  };
  window.requestAnimationFrame(step);
}

/** Reachable with Tab: an element focusable only by script (`tabindex="-1"`) is not. */
const FOCUSABLE =
  'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
const HEADING = 'h1, h2, h3, h4, h5, h6, [role="heading"]';

/**
 * What takes the keyboard in a place: the place itself when it is a control,
 * else its heading (named by its text, so a reader hears where focus is),
 * else its first control, else the place.
 */
export function focusTarget(place: HTMLElement): HTMLElement {
  if (place.matches(FOCUSABLE)) return place;
  return place.querySelector<HTMLElement>(HEADING) ?? place.querySelector<HTMLElement>(FOCUSABLE) ?? place;
}

/** The landing on screen: its outline, timer and key guard. */
let current: { end(): void } | null = null;

/** Ends the last landing at once: outline off, timer cleared, key guard gone. */
function endLanding(): void {
  current?.end();
  current = null;
}

function focusPlace(place: HTMLElement): void {
  endLanding();
  const target = focusTarget(place);
  // A heading or a bare box is focusable for this one landing: off again on blur.
  if (!target.matches(FOCUSABLE) && !target.hasAttribute('tabindex')) {
    target.setAttribute('tabindex', '-1');
    target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
  }
  target.focus({ preventScroll: true });
  place.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  place.setAttribute('data-show-me-flash', '');
  // Enter held on the link repeats on whatever has focus now: the repeats
  // are swallowed until the key comes up.
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!event.repeat) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  const removeGuard = (): void => {
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', removeGuard, true);
  };
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('keyup', removeGuard, true);
  const timer = window.setTimeout(endLanding, FLASH_MS);
  current = {
    end() {
      window.clearTimeout(timer);
      place.removeAttribute('data-show-me-flash');
      removeGuard();
    },
  };
}

/** Calls `listener` with each place asked for while mounted. */
export function useShowMeRequests(listener: (place: ShowMePlace) => void): void {
  const handle = useEvent(listener);
  useEffect(() => requests.subscribe(handle), [handle]);
}
