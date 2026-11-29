/**
 * The compact phone HUD (#395, #307): which viewports dock the HUD as a
 * slim bottom bar, and the small decisions the panels make about it. The
 * media queries must match the `@media` blocks in `app/globals.css`.
 */

import { GRID_SIZE_METERS } from './constants';
import { formatMetres, getDisplayUnit, type LengthUnit } from './format';
import { t } from './i18n';
import { walkKeysName } from './keymap';

/** Portrait phones and small tablets: the HUD docks as a bottom bar. */
const PHONE_DOCK_QUERY = '(max-width: 768px)';

/** Landscape phones: short and not wide enough for the desktop HUD. */
const SHORT_DOCK_QUERY = '(max-width: 1100px) and (max-height: 500px)';

/** Either compact dock: the catalog becomes one scrolling row of tiles. */
export const COMPACT_DOCK_QUERY = `${PHONE_DOCK_QUERY}, ${SHORT_DOCK_QUERY}`;

/** Touch-first devices get touch wording (#429). */
export const COARSE_POINTER_QUERY = '(pointer: coarse)';

/** On touch, a category that fits one page drops the empty slots and the dead pager (#684). */
export function catalogFitsItsTiles(pages: number, touch: boolean): boolean {
  return touch && pages === 1;
}

/** The catalog strip's tiles per page: every item on one scrolling row when docked. */
export function catalogPageSize(itemCount: number, compact: boolean, desktopPageSize: number): number {
  return compact ? Math.max(1, itemCount) : desktopPageSize;
}

export interface ScrollCue {
  /** The content overflows the scroller. */
  scrollable: boolean;
  /** Some of it is hidden past the start (top / left) edge. */
  before: boolean;
  /** Some of it is hidden past the end (bottom / right) edge. */
  after: boolean;
}

/**
 * Where a scroller hides content — the cue that it scrolls (#426). Takes
 * one axis: (scrollTop, clientHeight, scrollHeight) or the Left/Width trio.
 * A pixel of slack absorbs sub-pixel layout.
 */
export function scrollCue(offset: number, client: number, content: number): ScrollCue {
  return {
    scrollable: content > client + 1,
    before: offset > 1,
    after: offset + client < content - 1,
  };
}

export interface WelcomeTip {
  title: string;
  body: string;
}

/** The welcome tips, by id: First steps picks the ones a step makes relevant (#721). */
export type WelcomeTipId = 'drag' | 'move' | 'grid' | 'themes' | 'walk' | 'multi' | 'tap' | 'dragMove' | 'look';

// Lengths in the unit shown (#725): the steps are metric, written in feet if asked.
const pointerTips = (unit: LengthUnit): ReadonlyArray<readonly [WelcomeTipId, WelcomeTip]> => [
  ['drag', { title: t('game.tipDragTitle'), body: t('game.tipDragBody') }],
  ['move', { title: t('game.tipMoveTitle'), body: t('game.tipMoveBody', { step: formatMetres(1, undefined, unit) }) }],
  ['grid', { title: t('game.tipGridTitle'), body: t('game.tipGridPointer', { grid: formatMetres(GRID_SIZE_METERS, undefined, unit) }) }],
  ['themes', { title: t('game.tipThemesTitle'), body: t('game.tipThemesPointer') }],
  ['walk', { title: t('game.tipWalkTitle'), body: t('game.tipWalkBody', { keys: walkKeysName() }) }],
  ['multi', { title: t('game.tipMultiTitle'), body: t('game.tipMultiBody') }],
];

// No keyboard, no modifier keys and no pointer lock on a phone (#429): only
// what a finger can do.
const touchTips = (unit: LengthUnit): ReadonlyArray<readonly [WelcomeTipId, WelcomeTip]> => [
  ['tap', { title: t('game.tipTapTitle'), body: t('game.tipTapBody') }],
  ['dragMove', { title: t('game.tipDragMoveTitle'), body: t('game.tipDragMoveBody') }],
  ['look', { title: t('game.tipLookTitle'), body: t('game.tipLookBody') }],
  ['grid', { title: t('game.tipGridTitle'), body: t('game.tipGridTouch', { grid: formatMetres(GRID_SIZE_METERS, undefined, unit) }) }],
  ['themes', { title: t('game.tipThemesTitle'), body: t('game.tipThemesTouch') }],
];

/** The welcome tips with their ids, in the language shown. */
export function welcomeTipsById(touch: boolean, unit: LengthUnit = getDisplayUnit()): ReadonlyArray<readonly [WelcomeTipId, WelcomeTip]> {
  return touch ? touchTips(unit) : pointerTips(unit);
}

export function welcomeTips(touch: boolean, unit: LengthUnit = getDisplayUnit()): readonly WelcomeTip[] {
  return welcomeTipsById(touch, unit).map(([, tip]) => tip);
}

/**
 * The scroll offset that shows a panel whole between the top of a scroller
 * and the footer pinned at its foot (#751), its top first when it is too
 * tall for that. Rects in viewport pixels; the same offset when it shows.
 */
export function revealAboveFooter(
  scrollTop: number,
  panel: { top: number; bottom: number },
  view: { top: number; bottom: number }
): number {
  if (panel.bottom > view.bottom) return scrollTop + Math.max(0, Math.min(panel.bottom - view.bottom, panel.top - view.top));
  if (panel.top < view.top) return scrollTop - (view.top - panel.top);
  return scrollTop;
}
