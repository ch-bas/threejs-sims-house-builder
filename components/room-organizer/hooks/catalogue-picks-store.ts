import { useSyncExternalStore } from 'react';
import { subscribeBackupRestored } from '../lib/backup-file';
import {
  FAVOURITES_KEY,
  RECENT_PIECES_KEY,
  parseFavourites,
  parseRecentPieces,
  pushRecentPiece,
  recentKeyOf,
  setFavourite,
  withdrawRecentPiece,
} from '../lib/catalogue-picks';
import { FURNITURE_CATALOG } from '../lib/constants';
import { isTourSession, subscribeTourPhase } from '../lib/tour-session';
import type { CatalogItem } from '../lib/types';

/**
 * The catalogue's favourites and recent pieces (#1116), one store for every
 * strip. Read from storage on first use; written only when the player stars
 * a tile or places a piece, never during a shared-link tour (#722): a change
 * made in a tour shows at once and is written when the tour ends.
 *
 * A write never puts back a list read earlier: the changes made here are
 * kept as steps and replayed over the list read from storage just before
 * writing, so another tab's stars and pieces survive.
 */

interface Picks {
  favourites: readonly string[];
  recent: readonly string[];
}

type Step =
  | { list: 'favourites'; key: string; on: boolean }
  | { list: 'recent'; key: string; push: true }
  | { list: 'recent'; key: string; push: false; index: number };

const EMPTY: Picks = { favourites: [], recent: [] };
let state: Picks | null = null;
let pending: Step[] = [];
/** The last piece noted and where it stood before (-1: not listed): what a cancelled placement takes back. */
let lastNoted: { key: string; index: number } | null = null;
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

function apply(picks: Picks, steps: readonly Step[]): Picks {
  let { favourites, recent } = picks;
  for (const step of steps) {
    if (step.list === 'favourites') favourites = setFavourite(favourites, step.key, step.on);
    else recent = step.push ? pushRecentPiece(recent, step.key) : withdrawRecentPiece(recent, step.key, step.index);
  }
  return { favourites, recent };
}

function current(): Picks {
  if (state === null) {
    state = load();
    unsubscribers = [
      // A backup restore can replace the stored lists (#707): show those.
      subscribeBackupRestored(() => {
        pending = [];
        lastNoted = null;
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

/** Replays what changed over what storage holds now and writes it, unless a tour is on. */
function flush(): void {
  if (typeof window === 'undefined' || state === null || pending.length === 0 || isTourSession()) return;
  const steps = pending;
  const merged = apply(load(), steps);
  try {
    if (steps.some((step) => step.list === 'favourites')) window.localStorage.setItem(FAVOURITES_KEY, JSON.stringify(merged.favourites));
    if (steps.some((step) => step.list === 'recent')) window.localStorage.setItem(RECENT_PIECES_KEY, JSON.stringify(merged.recent));
  } catch {
    /* A full store keeps the lists on screen; the next change tries again. */
    return;
  }
  pending = [];
  set(merged);
}

function change(step: Step): void {
  const picks = current();
  pending.push(step);
  set(apply(picks, [step]));
  flush();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Star or unstar a catalogue entry (by `catalogKey`). */
export function toggleFavouritePiece(key: string): void {
  change({ list: 'favourites', key, on: !current().favourites.includes(key) });
}

/** Note a piece just placed from the catalogue; a piece the catalogue doesn't have is passed over. */
export function noteRecentPiece(placed: Pick<CatalogItem, 'type' | 'name' | 'color'>): void {
  const key = recentKeyOf(FURNITURE_CATALOG, placed);
  if (key === null) return;
  const picks = current();
  lastNoted = { key, index: picks.recent.indexOf(key) };
  if (picks.recent[0] === key) return;
  change({ list: 'recent', key, push: true });
}

/**
 * A placement taken back before it was kept (Escape in a keyboard session,
 * #356): the piece goes back where it stood in the list, or out of it.
 */
export function withdrawRecentPieceNoted(placed: Pick<CatalogItem, 'type' | 'name' | 'color'>): void {
  const key = recentKeyOf(FURNITURE_CATALOG, placed);
  const noted = lastNoted;
  lastNoted = null;
  if (key === null || noted?.key !== key) return;
  change({ list: 'recent', key, push: false, index: noted.index });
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
  pending = [];
  lastNoted = null;
}
