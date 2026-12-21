import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isConfirmPending, newestConfirmId, subscribeConfirm } from '../lib/confirm-dialog';
import { NAV_KEYS } from '../lib/keymap';
import { withdrawRecentPieceNoted } from './catalogue-picks-store';
import { disarmEyedropper } from './eyedropper';
import { holdFocusReturn } from './use-dialog-focus';
import type { UseHistoryResult } from './use-history';
import type { LayoutActions } from './use-layout-state';
import type { CatalogItem, RoomLayout } from '../lib/types';
import type { KeyboardEvent as ReactKeyboardEvent, RefObject } from 'react';

/**
 * Keyboard-driven placement (#168): Enter on a focused catalog tile drops the
 * item at the room centre through the ordinary `placeCatalogItem` path, then
 * keeps it UNLOCKED and selected as a "placing" session so the existing arrow
 * nudge / R rotate shortcuts can position it. Enter locks it (the same
 * lock-on-release a drag performs); Escape takes it back out, leaving no trace
 * in history.
 *
 * The tiles can't tell the orchestrator "this add came from the keyboard" —
 * their `onAdd` is owned by the HUD panels and stays a plain
 * `(item) => void`. Instead the tile arms a one-shot flag right before it
 * calls `onAdd`, and the wrapped `placeCatalogItem` below consumes it in the
 * same synchronous call chain. A microtask disarms it again so an add that
 * never reaches the wrapper (declined budget confirm, a refused outdoor
 * placement on an upper floor) can't leak into the next mouse click.
 */
let keyboardArmed = false;

/** Called by a catalog tile on Enter/Space, immediately before its `onAdd`. */
export function armKeyboardPlacement(): void {
  keyboardArmed = true;
  queueMicrotask(() => {
    keyboardArmed = false;
  });
}

function consumeKeyboardPlacement(): boolean {
  const armed = keyboardArmed;
  keyboardArmed = false;
  return armed;
}

/**
 * The pointer's twin of the flag above (#463 d): a click or tap on a tile
 * arms it, and the wrapped `placeCatalogItem` then picks the entry up as a
 * placement ghost instead of dropping it at the room centre.
 */
let ghostArmed = false;

/** Called by a catalog tile on click or tap, immediately before its `onAdd`. */
export function armGhostPlacement(): void {
  ghostArmed = true;
  queueMicrotask(() => {
    ghostArmed = false;
  });
}

function consumeGhostPlacement(): boolean {
  const armed = ghostArmed;
  ghostArmed = false;
  return armed;
}

/** Where an arrow/Home/End press moves the focus in a `columns`-wide tile grid. */
export function nextTileIndex(key: string, index: number, count: number, columns: number): number | null {
  const last = Math.max(0, count - 1);
  switch (key) {
    case NAV_KEYS.right:
      return Math.min(last, index + 1);
    case NAV_KEYS.left:
      return Math.max(0, index - 1);
    case NAV_KEYS.down:
      return Math.min(last, index + columns);
    case NAV_KEYS.up:
      return Math.max(0, index - columns);
    case NAV_KEYS.home:
      return 0;
    case NAV_KEYS.end:
      return last;
    default:
      return null;
  }
}

export interface RovingTileProps {
  tabIndex: 0 | -1;
  'data-catalog-tile': true;
  onFocus(): void;
  onKeyDown(event: ReactKeyboardEvent<HTMLElement>): void;
}

export interface UseRovingTilesResult {
  /** Attach to the element that directly wraps the tiles. */
  gridRef: RefObject<HTMLDivElement>;
  /** Spread onto tile `index`; `activate` runs on Enter/Space with placement armed. */
  tileProps(index: number, activate: () => void): RovingTileProps;
}

/**
 * Roving tabindex for a catalog tile grid (#168): one tile is in the Tab
 * order, arrows/Home/End move the focus between tiles, and Enter/Space arm a
 * keyboard placement and activate the tile. Arrows are swallowed even at the
 * grid's edge so they never fall through to the window-level nudge shortcut.
 */
export function useRovingTiles(count: number, columns: number): UseRovingTilesResult {
  const gridRef = useRef<HTMLDivElement>(null);
  const [focusIndex, setFocusIndex] = useState(0);
  const current = Math.min(focusIndex, Math.max(0, count - 1));

  const tileProps = useCallback(
    (index: number, activate: () => void): RovingTileProps => ({
      tabIndex: index === current ? 0 : -1,
      'data-catalog-tile': true,
      onFocus: () => setFocusIndex(index),
      onKeyDown: (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          armKeyboardPlacement();
          activate();
          // Hand the keyboard to the pending item: with the tile still focused
          // the arrows would keep roving the grid instead of nudging it. The
          // tile gets focus back when the item's popover closes (#638).
          holdFocusReturn(event.currentTarget);
          event.currentTarget.blur();
          return;
        }
        const next = nextTileIndex(event.key, index, count, columns);
        if (next === null) return;
        event.preventDefault();
        event.stopPropagation();
        setFocusIndex(next);
        gridRef.current?.querySelectorAll<HTMLElement>('[data-catalog-tile]')[next]?.focus();
      },
    }),
    [current, count, columns]
  );

  return useMemo(() => ({ gridRef, tileProps }), [tileProps]);
}

export interface UseKeyboardPlacementParams {
  layout: RoomLayout;
  selectedItemId: string | null;
  actions: Pick<LayoutActions, 'setLocked' | 'applyLayout'>;
  history: Pick<UseHistoryResult<RoomLayout>, 'commitNow' | 'truncateTo'>;
  selectOnly(id: string | null): void;
  placeCatalogItem(catalogItem: CatalogItem, position?: { x: number; z: number }): string;
  /** A tile picked up a ghost: clear the way to the view (the drawer folds away). */
  onGhostPickUp?(): void;
}

export interface UseKeyboardPlacementResult {
  /** Id of the item being positioned from the keyboard, or null. */
  placingId: string | null;
  /**
   * Drop-in replacement for `placeCatalogItem`: same signature, but an add the
   * tile armed as keyboard-driven starts a placing session on the new item.
   */
  placeCatalogItem(catalogItem: CatalogItem, position?: { x: number; z: number }): string;
  /** Enter: lock the item in place (matching drag release) and end the session. */
  confirmPlacement(): void;
  /** Escape: take the item back out and end the session. */
  cancelPlacement(): void;
  /**
   * The catalogue entry a click or tap picked up as a placement ghost
   * (#463 d), or null. Nothing is in the layout until it is placed.
   */
  ghost: CatalogItem | null;
  /** Put the ghost down without placing it (placed, cancelled or abandoned). */
  endGhost(): void;
  /**
   * A keyboard add that asked first (the soft budget, #649) returned '' and
   * placed `id` on a yes: start its session as if it had been placed at
   * once. False (nothing done) when this add was not the keyboard's.
   */
  adoptDeferredPlacement(id: string, catalogItem: CatalogItem): boolean;
}

function withoutItem(layout: RoomLayout, id: string): RoomLayout {
  return {
    ...layout,
    floors: layout.floors.map((floor) =>
      floor.items.some((item) => item.id === id)
        ? { ...floor, items: floor.items.filter((item) => item.id !== id) }
        : floor
    ),
  };
}

function hasItem(layout: RoomLayout, id: string): boolean {
  return layout.floors.some((floor) => floor.items.some((item) => item.id === id));
}

export function useKeyboardPlacement({
  layout,
  selectedItemId,
  actions,
  history,
  selectOnly,
  placeCatalogItem,
  onGhostPickUp,
}: UseKeyboardPlacementParams): UseKeyboardPlacementResult {
  const [placingId, setPlacingId] = useState<string | null>(null);
  const { commitNow, truncateTo } = history;
  // The layout the session started from, i.e. the history entry the add was
  // committed on top of. Cancel truncates history back to it (#356).
  const sessionStartRef = useRef<RoomLayout | null>(null);

  const [ghost, setGhost] = useState<CatalogItem | null>(null);
  const endGhost = useCallback(() => setGhost(null), []);

  // A keyboard add waiting on its question: what it was for and where its
  // session would start. Dropped once the question is gone and no yes took it.
  const deferredRef = useRef<{ catalogItem: CatalogItem; start: RoomLayout } | null>(null);

  const placeTracked = useCallback(
    (catalogItem: CatalogItem, position?: { x: number; z: number }): string => {
      // A piece picked up or placed from a tile ends the colour pipette (#1116):
      // the ghost and the session own the next press and keys.
      disarmEyedropper();
      // A click on a tile picks the entry up instead of placing it: the
      // ghost session places it where the next click or tap lands. ''
      // tells the tile nothing was added (no chime, no selection).
      if (consumeGhostPlacement() && position === undefined) {
        // The selection's popover and shortcuts would compete with it.
        selectOnly(null);
        onGhostPickUp?.();
        setGhost(catalogItem);
        return '';
      }
      const armed = consumeKeyboardPlacement();
      // The add must be an entry of its own, so the session has a clean start
      // to truncate back to.
      if (armed) commitNow();
      const id = placeCatalogItem(catalogItem, position);
      const asked = !id && armed ? newestConfirmId() : null;
      if (asked !== null) {
        // It asked first: the session starts if a yes places it.
        const pending = { catalogItem, start: layout };
        deferredRef.current = pending;
        const stop = subscribeConfirm(() => {
          if (isConfirmPending(asked)) return;
          stop();
          // After the yes's own continuation (a microtask) had its chance.
          window.setTimeout(() => {
            if (deferredRef.current === pending) deferredRef.current = null;
          }, 0);
        });
      }
      if (!id || !armed) return id;
      // Catalog items are born locked (#11); a locked item ignores the arrow
      // nudges and R, so the pending item has to be unlocked for the session.
      actions.setLocked(id, false);
      sessionStartRef.current = layout;
      setPlacingId(id);
      return id;
    },
    [placeCatalogItem, actions, commitNow, layout, selectOnly, onGhostPickUp]
  );

  // The session is tied to the pending item staying the sole selection:
  // clicking elsewhere, switching floors, deleting it or undoing past its
  // creation all end the session without touching the layout further.
  useEffect(() => {
    if (placingId === null) return;
    if (selectedItemId !== placingId || !hasItem(layout, placingId)) setPlacingId(null);
  }, [placingId, selectedItemId, layout]);

  const adoptDeferredPlacement = useCallback(
    (id: string, catalogItem: CatalogItem): boolean => {
      const pending = deferredRef.current;
      if (!pending || pending.catalogItem !== catalogItem) return false;
      deferredRef.current = null;
      actions.setLocked(id, false);
      sessionStartRef.current = pending.start;
      setPlacingId(id);
      return true;
    },
    [actions]
  );

  const confirmPlacement = useCallback(() => {
    if (placingId === null) return;
    actions.setLocked(placingId, true);
    setPlacingId(null);
  }, [placingId, actions]);

  // Escape takes the item out and erases the session from history: the add
  // and every nudge since are dropped, so neither undo nor redo can bring the
  // cancelled item back (#356). applyLayout rather than removeItem: the
  // replacement must always change the value, which truncateTo relies on.
  const cancelPlacement = useCallback(() => {
    if (placingId === null) return;
    setPlacingId(null);
    const start = sessionStartRef.current;
    sessionStartRef.current = null;
    if (!hasItem(layout, placingId)) return;
    // Taken back, it was never placed: out of the catalogue's Recent strip too (#1116).
    const cancelled = layout.floors.flatMap((floor) => floor.items).find((item) => item.id === placingId);
    if (cancelled) withdrawRecentPieceNoted(cancelled);
    selectOnly(null);
    if (start) truncateTo(start);
    actions.applyLayout(withoutItem(layout, placingId));
  }, [placingId, layout, truncateTo, actions, selectOnly]);

  return useMemo(
    () => ({
      placingId,
      placeCatalogItem: placeTracked,
      confirmPlacement,
      cancelPlacement,
      ghost,
      endGhost,
      adoptDeferredPlacement,
    }),
    [placingId, placeTracked, confirmPlacement, cancelPlacement, ghost, endGhost, adoptDeferredPlacement]
  );
}
