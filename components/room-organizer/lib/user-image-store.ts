/**
 * Where the player's own images are kept (#1111): the floor-plan image
 * store's IndexedDB (`lib/plan-image-store.ts`), under the same ref, the
 * SHA-256 of the image's data URL, plus a copy for this session. Loaded with
 * `import()` the first time a house names an image or one is imported.
 *
 * A house never holds the pixels: saves, restore points, library copies and
 * kept versions name the image, so localStorage never has to make room for a
 * photo. Images are shrunk on import (`MAX_USER_IMAGE_EDGE`, JPEG), a few
 * hundred KB each. Where IndexedDB can't be used or is full the image lives
 * for this session only and the import says so; anywhere the image can't
 * be had later, the item's colour and the storey's pattern show instead.
 * Nothing is ever deleted here, as with floor plans: library copies, restore
 * points and other tabs may still name an image.
 *
 * Files that must stand alone (a downloaded house, a backup) carry the
 * images beside the house (`userImagesFor`), and opening one puts them back
 * (`adoptUserImages`). No React and no Three.js.
 */

import { isPlanImageRef, within } from './plan-image-ref';
import { createIndexedDbPlanImageBackend, hashPlanImage, type PlanImageBackend } from './plan-image-store';

/** Longest edge an imported image keeps, in pixels: a sharp photo on a frame, a fine tile. */
export const MAX_USER_IMAGE_EDGE = 1280;
/** JPEG quality on import. */
const JPEG_QUALITY = 0.85;
/** Longest data URL a file may carry for one image (a 1280 px JPEG is well under 1 MB). */
export const MAX_USER_IMAGE_CHARS = 4_000_000;
/** Most images one file may carry. */
export const MAX_USER_IMAGES_PER_FILE = 64;
/** How long a read or a store waits for IndexedDB. */
export const USER_IMAGE_WAIT_MS = 5000;

/** This session's images, by ref; the oldest go first past the cap. */
const session = new Map<string, string>();
const SESSION_MAX = 32;

function remember(ref: string, image: string): void {
  session.delete(ref);
  session.set(ref, image);
  while (session.size > SESSION_MAX) session.delete(session.keys().next().value as string);
}

let backend: Promise<PlanImageBackend | null> | null = null;

function openBackend(): Promise<PlanImageBackend | null> {
  backend ??= (async () => {
    try {
      const factory = typeof indexedDB === 'undefined' ? null : indexedDB;
      return factory ? await createIndexedDbPlanImageBackend(factory) : null;
    } catch {
      return null;
    }
  })();
  return backend;
}

function isImageDataUrl(value: unknown): value is string {
  return typeof value === 'string' && /^data:image\/(?:jpeg|png|webp|gif);base64,/.test(value) && value.length <= MAX_USER_IMAGE_CHARS;
}

/** `width` × `height` scaled to fit within `max` on its longer edge (never up), in whole pixels. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= max || long <= 0) return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
  const scale = max / long;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Keep `image` (a data URL): its ref, and whether it reached IndexedDB (put,
 * read back and matched) or lives for this session only; null when it
 * isn't an image or can't be hashed here.
 */
export async function keepUserImage(image: string): Promise<{ ref: string; stored: boolean } | null> {
  if (!isImageDataUrl(image)) return null;
  const ref = await hashPlanImage(image);
  if (!ref) return null;
  remember(ref, image);
  const stored = await within(
    (async () => {
      const store = await openBackend();
      if (!store) return false;
      try {
        if ((await store.get(ref)) === image) return true;
        await store.put(ref, image);
        return (await store.get(ref)) === image;
      } catch {
        return false;
      }
    })(),
    USER_IMAGE_WAIT_MS,
    () => false
  );
  return { ref, stored };
}

/** The image `ref` names, from this session or the store; null when it isn't here (or doesn't hash to its ref). */
export async function readUserImage(ref: string): Promise<string | null> {
  if (!isPlanImageRef(ref)) return null;
  const known = session.get(ref);
  if (known) return known;
  const image = await within(
    (async () => {
      const store = await openBackend();
      try {
        return store ? await store.get(ref) : null;
      } catch {
        return null;
      }
    })(),
    USER_IMAGE_WAIT_MS,
    () => null
  );
  if (!isImageDataUrl(image) || (await hashPlanImage(image)) !== ref) return null;
  remember(ref, image);
  return image;
}

/** The images `refs` name that can be had, by ref: for a file that must stand alone. */
export async function userImagesFor(refs: readonly string[]): Promise<Record<string, string>> {
  const images: Record<string, string> = {};
  for (const ref of refs.slice(0, MAX_USER_IMAGES_PER_FILE)) {
    const image = await readUserImage(ref);
    if (image) images[ref] = image;
  }
  return images;
}

/**
 * Put back the images a file carries (`{ ref: dataUrl }`), each only if it
 * hashes to its ref; the number kept. Anything else in it is ignored.
 */
export async function adoptUserImages(value: unknown): Promise<number> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 0;
  let kept = 0;
  for (const [ref, image] of Object.entries(value).slice(0, MAX_USER_IMAGES_PER_FILE)) {
    if (!isPlanImageRef(ref) || !isImageDataUrl(image) || (await hashPlanImage(image)) !== ref) continue;
    if (await keepUserImage(image)) kept += 1;
  }
  return kept;
}

/** Why an import gave no image. */
export type UserImageRefusal = 'not-image' | 'unreadable';

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('read'));
    reader.readAsDataURL(file);
  });
}

/**
 * A picked file as a kept image: decoded, shrunk to `MAX_USER_IMAGE_EDGE`
 * on its longer edge, flattened on white and saved as JPEG. Data URLs only,
 * never `blob:` ones, which the page's CSP doesn't allow for images.
 */
export async function importUserImageFile(file: File): Promise<{ ref: string; stored: boolean; aspect: number } | UserImageRefusal> {
  if (!file.type.startsWith('image/')) return 'not-image';
  try {
    const source = new Image();
    source.decoding = 'async';
    source.src = await readAsDataUrl(file);
    await source.decode();
    const size = fitWithin(source.naturalWidth, source.naturalHeight, MAX_USER_IMAGE_EDGE);
    const canvas = document.createElement('canvas');
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext('2d');
    if (!context) return 'unreadable';
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(source, 0, 0, size.width, size.height);
    const kept = await keepUserImage(canvas.toDataURL('image/jpeg', JPEG_QUALITY));
    // Height over width, for a tile's first size.
    return kept ? { ...kept, aspect: size.height / size.width } : 'unreadable';
  } catch {
    return 'unreadable';
  }
}

/** Tests: use `next` as the store (null: none), with a fresh session. */
export function setUserImageBackendForTests(next: PlanImageBackend | null): void {
  session.clear();
  backend = Promise.resolve(next);
}
