import { subscribeBackupRestored } from './backup-file';
import { COZY_PROMPT_LIST, isCozyPromptId } from './cozy-prompts';
import { isPhotoMode, subscribePhotoMode } from './photo-mode';
import { safeGetItem, safeSetItem } from './safe-storage';
import { isTourSession, subscribeTourPhase } from './tour-session';

/*
 * Which cosy prompts were finished (#1124): one validated key, a JSON list
 * of prompt ids. Anything else in it is ignored, never trusted. A shared-link
 * tour reads and writes nothing here (lib/tour-session.ts): a prompt finished
 * in a tour counts for the page only.
 */

export const COZY_FINISHED_KEY = 'standalone-room-organizer-cozy-finished';

/** Bigger than any honest list: anything longer is not one. */
const MAX_CHARS = 2048;

/** The stored list as a set of known ids; empty when absent or not a list. */
export function parseCozyFinished(raw: string | null): ReadonlySet<string> {
  if (raw === null || raw.length > MAX_CHARS) return new Set();
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return new Set();
  }
  if (!Array.isArray(value)) return new Set();
  return new Set(value.filter(isCozyPromptId));
}

/** The list as stored: known ids only, in the prompts' order. */
export function serializeCozyFinished(done: ReadonlySet<string>): string {
  return JSON.stringify(COZY_PROMPT_LIST.map((prompt) => prompt.id).filter((id) => done.has(id)));
}

const listeners = new Set<() => void>();
let cached: ReadonlySet<string> | null = null;
let following = false;

/**
 * The cache is only good while nothing else writes the key or changes what
 * may be read: a tour ending (Keep a copy) and any backup restore, Add or
 * Replace, drop it. Subscribed on first use, never at module load.
 */
function followChanges(): void {
  if (following) return;
  following = true;
  subscribeTourPhase(resetCozyFinishedCache);
  subscribeBackupRestored(resetCozyFinishedCache);
}

function readStored(): ReadonlySet<string> {
  return isTourSession() ? new Set() : parseCozyFinished(safeGetItem(COZY_FINISHED_KEY));
}

/** The prompts finished in this browser (or, in a tour, on this page). */
export function getCozyFinished(): ReadonlySet<string> {
  followChanges();
  cached ??= readStored();
  return cached;
}

/**
 * Note a prompt finished: stored outside a tour; returns the new set (the
 * same one when nothing changed). The key is read again and merged before
 * the write, so another tab's finishes, a restore or a set cached in a tour
 * never overwrite what is stored.
 */
export function markCozyFinished(id: string): ReadonlySet<string> {
  followChanges();
  if (!isCozyPromptId(id)) return getCozyFinished();
  const shown = getCozyFinished();
  const stored = readStored();
  if (shown.has(id) && stored.has(id) && [...stored].every((done) => shown.has(done))) return shown;
  const next = new Set([...shown, ...stored]).add(id);
  cached = next;
  if (!isTourSession()) safeSetItem(COZY_FINISHED_KEY, serializeCozyFinished(next));
  for (const listener of listeners) listener();
  return next;
}

/** Follow the finished set; returns the unsubscribe. */
export function subscribeCozyFinished(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Forget the cached set: a backup restore wrote the key, the tour phase changed, or a test starts over. */
export function resetCozyFinishedCache(): void {
  cached = null;
  for (const listener of listeners) listener();
}

// --- The photo moment --------------------------------------------------------

let photoMoment = false;
let stopFollowing: (() => void) | null = null;

/**
 * A prompt was just finished: the shutter offers the album first, for as
 * long as this stay in photo mode lasts (a remount of the shutter keeps it).
 * Set before photo mode starts; it ends with photo mode.
 */
export function setCozyPhotoMoment(): void {
  photoMoment = true;
  stopFollowing?.();
  let started = isPhotoMode();
  stopFollowing = subscribePhotoMode((active) => {
    if (active) {
      started = true;
      return;
    }
    if (started) clearCozyPhotoMoment();
  });
}

/** Whether the shutter opens on a finished prompt. */
export function isCozyPhotoMoment(): boolean {
  return photoMoment;
}

/** The moment is over: a photo was taken or kept, or photo mode ended. */
export function clearCozyPhotoMoment(): void {
  photoMoment = false;
  stopFollowing?.();
  stopFollowing = null;
}
