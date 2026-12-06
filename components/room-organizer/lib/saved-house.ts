/**
 * The light part of persistence that the error screens need as they render
 * (#584): the saved house's storage key, a raw read and a raw download, the
 * crash flag and the reload marker. It imports no schema and no catalogue,
 * so the error boundaries, which every page loads before hydration, don't
 * pull those into first-load JS. persistence.ts re-exports all of it; the
 * rest of the app keeps importing from there.
 */
import { downloadTextFile } from './plan-export/download';

/** The localStorage key of the saved house. */
export const STORAGE_KEY = 'standalone-room-organizer-layout';

/**
 * `window.localStorage`, or null where storage is unavailable: the getter
 * throws where storage is blocked, and Firefox with `dom.storage.enabled=false`
 * returns null instead (#472).
 */
export function localStorageOrNull(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The raw stored house (for a download), or null when absent or unreadable. */
export function readStoredLayoutRaw(storage?: Pick<Storage, 'getItem'>): string | null {
  try {
    return (storage ?? localStorageOrNull())?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

/**
 * Download a stored house exactly as stored — it may not parse, so it can't
 * go through `downloadLayoutAsJson`.
 */
export function downloadRawLayout(raw: string, fileName: string): void {
  downloadTextFile(fileName, 'application/json', raw);
}

// --- #936 plan image store ---
/** Said when a downloaded house still names its floor-plan image (#936). */
export const DOWNLOAD_WITHOUT_PLAN_IMAGE =
  'The file names its floor-plan image without holding it: the image couldn’t be read from this browser’s storage. The house itself is all there.';

/**
 * `downloadRawLayout` for a file that must stand alone: a floor-plan image
 * the stored house names by ref is put back in it. The image store loads
 * only for a house that names one, and the raw text goes out whenever it
 * can't be had. Resolves whether the file holds every image it names.
 */
export function downloadStoredHouse(raw: string, fileName: string): Promise<boolean> {
  if (!raw.includes('"floorPlanImageRef"') && !raw.includes('sha256-')) {
    downloadRawLayout(raw, fileName);
    return Promise.resolve(true);
  }
  const planned = raw.includes('"floorPlanImageRef"')
    ? import('./plan-image-store').then(({ inlineRawPlanImages }) => inlineRawPlanImages(raw)).catch(() => raw)
    : Promise.resolve(raw);
  return planned
    .then((text) => withRawUserImages(text))
    .then(({ text, whole }) => {
      downloadRawLayout(text, fileName);
      return whole && !text.includes('"floorPlanImageRef"');
    });
}

/**
 * The stored house's text with the player's own images it names (#1111)
 * beside it, as the house download carries them, and whether every one
 * could be had. Text that isn't a JSON object goes out as it is.
 */
async function withRawUserImages(text: string): Promise<{ text: string; whole: boolean }> {
  try {
    const { MAX_FILE_USER_IMAGE_CHARS, USER_IMAGES_KEY, userImageRefsInJson } = await import('./user-images');
    const refs = userImageRefsInJson(text);
    if (refs.length === 0) return { text, whole: true };
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { text, whole: false };
    const { userImagesFor } = await import('./user-image-store');
    const { images, missing } = await userImagesFor(refs, MAX_FILE_USER_IMAGE_CHARS);
    const house = Object.keys(images).length > 0 ? JSON.stringify({ ...parsed, [USER_IMAGES_KEY]: images }) : text;
    return { text: house, whole: missing.length === 0 };
  } catch {
    return { text, whole: false };
  }
}
// --- end #936 ---

/*
 * Whether the editor went down with an error (#568). The error screen notes it
 * while it renders, which is before the crashed editor's cleanup runs, so the
 * editor's unmount flush can tell a crash from an ordinary unmount and keep a
 * layout that crashed it out of the save. Module state, not storage: it only
 * has to outlive one commit, and a reload starts over.
 */
let editorCrashed = false;

/** Called by the error screens as they render. */
export function noteEditorCrashed(): void {
  editorCrashed = true;
}

/** Whether an error screen has replaced the editor since it last mounted. */
export function editorHasCrashed(): boolean {
  return editorCrashed;
}

/** Called as the editor mounts: a fresh editor has not crashed. */
export function clearEditorCrashed(): void {
  editorCrashed = false;
}

const RELOAD_ATTEMPT_KEY = 'pc-error-reload';
/** A crash this soon after the error screen's reload means reloading didn't help. */
export const RELOAD_RETRY_WINDOW_MS = 2 * 60_000;
/** How long the editor must stay up after mounting before its reload counts as having worked. */
export const EDITOR_SETTLED_MS = 10_000;

/** Called by the error screen's "Reload" so the next crash knows it came back. */
export function noteReloadAttempt(now: number = Date.now(), session?: Pick<Storage, 'setItem'>): void {
  try {
    (session ?? window.sessionStorage).setItem(RELOAD_ATTEMPT_KEY, String(now));
  } catch {
    /* without the marker the reset is offered straight away */
  }
}

/**
 * Called once the editor has come up with the saved house: the reload
 * worked, so a later, unrelated crash must not read as a recurrence.
 */
export function clearReloadAttempt(session?: Pick<Storage, 'removeItem'>): void {
  try {
    (session ?? window.sessionStorage).removeItem(RELOAD_ATTEMPT_KEY);
  } catch {
    /* nothing to clear where session storage is unavailable */
  }
}

/**
 * Whether the error screen should suspect the saved house (#336): the crash
 * came back within moments of a reload. Without session storage there's no
 * way to tell, so the answer is yes rather than no way out.
 */
export function crashRecurredAfterReload(now: number = Date.now(), session?: Pick<Storage, 'getItem'>): boolean {
  try {
    const stamp = Number((session ?? window.sessionStorage).getItem(RELOAD_ATTEMPT_KEY));
    return stamp > 0 && now >= stamp && now - stamp < RELOAD_RETRY_WINDOW_MS;
  } catch {
    return true;
  }
}

/** What a share link's hash starts with; `share.ts` reads it from here. */
export const SHARE_HASH_PREFIX = '#layout=';
const TOUR_CRASHED_KEY = 'pc-tour-crashed';

/**
 * Called by the error screens as they render (#722). A share link still in
 * the address means the crash came in a tour (Keep a copy and every way out
 * drop it): the toured house is the suspect, never the visitor's own. The
 * link is dropped, so a reload opens their house instead of crashing again,
 * with a note for the editor to say why. True when it was a tour.
 */
let tourLeftAfterCrash = false;

export function leaveCrashedTour(session?: Pick<Storage, 'setItem'>): boolean {
  // Asked again by a second render of the screen once the link is gone.
  if (tourLeftAfterCrash) return true;
  if (typeof window === 'undefined' || !window.location.hash.startsWith(SHARE_HASH_PREFIX)) return false;
  tourLeftAfterCrash = true;
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch {
    /* the reload below opens the tour again, and crashes back here */
  }
  try {
    (session ?? window.sessionStorage).setItem(TOUR_CRASHED_KEY, '1');
  } catch {
    /* without the note the visitor's house opens without a word */
  }
  return true;
}

/** Called as the editor hydrates: whether a tour crashed just before, read once. */
export function takeTourCrashNote(session?: Pick<Storage, 'getItem' | 'removeItem'>): boolean {
  try {
    const store = session ?? window.sessionStorage;
    if (store.getItem(TOUR_CRASHED_KEY) === null) return false;
    store.removeItem(TOUR_CRASHED_KEY);
    return true;
  } catch {
    return false;
  }
}
