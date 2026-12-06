import { useSyncExternalStore } from 'react';
import { subscribeBackupRestored } from '../lib/backup-file';
import {
  FAVOURITES_KEY,
  RECENT_PIECES_KEY,
  parseFavourites,
  parseRecentPieces,
  pushRecentPiece,
  recentKeyOf,
  toggleFavourite,
} from '../lib/catalogue-picks';
import { FURNITURE_CATALOG } from '../lib/constants';
import { isTourSession, subscribeTourPhase } from '../lib/tour-session';
import type { CatalogItem } from '../lib/types';

/**
 * The catalogue's favourites and recent pieces (#1116), one store for every
 * strip. Read from storage on first use; written only when the player stars
 * a tile or places a piece, never during a shared-link tour (#722): a change
 * made in a tour is kept on screen and written when the tour ends. A list is
 * written only after a change, so the one read at start never overwrites
 * what another tab stored since.
 */

interface Picks {
  favourites: readonly string[];
  recent: readonly string[];
}

const EMPTY: Picks = { favourites: [], recent: [] };
let state: Picks | null = null;
const dirty = { favourites: false, recent: false };
const listeners = new Set<() => void>();
let unsubscribers: Array<() => void> = [];

function read(key: string, parse: (raw: unknown) => string[]): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? parse(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

function load(): Picks {
  if (typeof window === 'undefined') return EMPTY;
  return { favourites: read(FAVOURITES_KEY, parseFavourites), recent: read(RECENT_PIECES_KEY, parseRecentPieces) };
}

function current(): Picks {
  if (state === null) {
    state = load();
    // A backup restore can replace the stored lists (#707): show those.
    unsubscribers = [
      subscribeBackupRestored(() => {
        dirty.favourites = false;
        dirty.recent = false;
        set(load());
      }),
      subscribeTourPhase(flush),
    ];
  }
  return state;
}

function set(next: Picks): void {
  state = next;
  for (const listener of listeners) listener();
}

/** Writes what changed, unless a tour is on. */
function flush(): void {
  if (typeof window === 'undefined' || state === null || isTourSession()) return;
  try {
    if (dirty.favourites) window.localStorage.setItem(FAVOURITES_KEY, JSON.stringify(state.favourites));
    dirty.favourites = false;
    if (dirty.recent) window.localStorage.setItem(RECENT_PIECES_KEY, JSON.stringify(state.recent));
    dirty.recent = false;
  } catch {
    /* A full store keeps the lists on screen; the next change tries again. */
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Star or unstar a catalogue entry (by `catalogKey`). */
export function toggleFavouritePiece(key: string): void {
  const picks = current();
  dirty.favourites = true;
  set({ ...picks, favourites: toggleFavourite(picks.favourites, key) });
  flush();
}

/** Note a piece just placed from the catalogue; a piece the catalogue doesn't have is passed over. */
export function noteRecentPiece(placed: Pick<CatalogItem, 'type' | 'name' | 'color'>): void {
  const key = recentKeyOf(FURNITURE_CATALOG, placed);
  if (key === null) return;
  const picks = current();
  if (picks.recent[0] === key) return;
  dirty.recent = true;
  set({ ...picks, recent: pushRecentPiece(picks.recent, key) });
  flush();
}

const getFavourites = (): readonly string[] => current().favourites;
const getRecent = (): readonly string[] => current().recent;
const serverEmpty = (): readonly string[] => EMPTY.favourites;

export function useFavouritePieces(): readonly string[] {
  return useSyncExternalStore(subscribe, getFavourites, serverEmpty);
}

export function useRecentPieces(): readonly string[] {
  return useSyncExternalStore(subscribe, getRecent, serverEmpty);
}

/** Tests: forget the lists and the subscriptions, so the next use reads storage again. */
export function resetCataloguePicksForTests(): void {
  for (const unsubscribe of unsubscribers) unsubscribe();
  unsubscribers = [];
  state = null;
  dirty.favourites = false;
  dirty.recent = false;
}
